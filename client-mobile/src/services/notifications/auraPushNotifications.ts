import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Device from "expo-device";
import { isRunningInExpoGo } from "expo";
import getExpoPushTokenAsync from "expo-notifications/build/getExpoPushTokenAsync";
import {
    AndroidImportance,
} from "expo-notifications/build/NotificationChannelManager.types";
import {
    getPermissionsAsync,
    requestPermissionsAsync,
} from "expo-notifications/build/NotificationPermissions";
import {
    IosAuthorizationStatus,
    type NotificationPermissionsStatus,
} from "expo-notifications/build/NotificationPermissions.types";
import setNotificationChannelAsync from "expo-notifications/build/setNotificationChannelAsync";
import { Platform } from "react-native";

import {
    registerPushNotificationDevice,
    unregisterPushNotificationDevice,
} from "../../api/notifications";

export const AURA_PUSH_TOKEN_STORAGE_KEY = "aura_expo_push_token";
export const AURA_PUSH_OPT_IN_STORAGE_KEY = "aura_push_updates_opt_in";
export const AURA_UPDATES_CHANNEL_ID = "aura-updates";

function isPushPermissionGranted(
    permissions: NotificationPermissionsStatus
) {
    return (
        permissions.granted ||
        permissions.ios?.status === IosAuthorizationStatus.PROVISIONAL ||
        permissions.ios?.status === IosAuthorizationStatus.EPHEMERAL
    );
}

async function createAuraUpdatesChannel(): Promise<void> {
    if (Platform.OS !== "android") {
        return;
    }

    await setNotificationChannelAsync(AURA_UPDATES_CHANNEL_ID, {
        name: "Aurax.Fit Updates",
        description: "Updates and announcements from Aurax.Fit.",
        importance: AndroidImportance.HIGH,
        sound: "default",
        enableVibrate: true,
        showBadge: true,
    });
}

async function requestPushNotificationPermission(): Promise<boolean> {
    const currentPermissions = await getPermissionsAsync();
    if (isPushPermissionGranted(currentPermissions)) {
        return true;
    }

    const requestedPermissions = await requestPermissionsAsync({
        ios: {
            allowAlert: true,
            allowBadge: true,
            allowSound: true,
        },
    });

    return isPushPermissionGranted(requestedPermissions);
}

function getExpoProjectId(): string | null {
    return (
        Constants.easConfig?.projectId ??
        Constants.expoConfig?.extra?.eas?.projectId ??
        null
    );
}

export async function registerAuraPushNotifications(options?: {
    requestPermission?: boolean;
}): Promise<string | null> {
    if (
        Platform.OS === "web" ||
        isRunningInExpoGo() ||
        !Device.isDevice
    ) {
        return null;
    }

    try {
        await createAuraUpdatesChannel();
        const currentPermissions = await getPermissionsAsync();
        const permissionGranted = isPushPermissionGranted(currentPermissions)
            ? true
            : options?.requestPermission
                ? await requestPushNotificationPermission()
                : false;
        if (!permissionGranted) {
            return null;
        }

        const projectId = getExpoProjectId();
        if (!projectId) {
            throw new Error("Expo project ID is not configured.");
        }

        const expoPushToken = (
            await getExpoPushTokenAsync({ projectId })
        ).data;

        await registerPushNotificationDevice(
            expoPushToken,
            Platform.OS === "ios" ? "ios" : "android"
        );
        await AsyncStorage.setItem(
            AURA_PUSH_TOKEN_STORAGE_KEY,
            expoPushToken
        );
        if (options?.requestPermission) {
            await AsyncStorage.setItem(AURA_PUSH_OPT_IN_STORAGE_KEY, "true");
        }

        return expoPushToken;
    } catch (error) {
        return null;
    }
}

export async function unregisterAuraPushNotifications(): Promise<void> {
    const storedToken = await AsyncStorage.getItem(
        AURA_PUSH_TOKEN_STORAGE_KEY
    );
    if (!storedToken) {
        return;
    }

    try {
        await unregisterPushNotificationDevice(storedToken);
    } finally {
        await AsyncStorage.removeItem(AURA_PUSH_TOKEN_STORAGE_KEY);
    }
}

export async function getAuraPushOptIn(): Promise<boolean> {
    return (await AsyncStorage.getItem(AURA_PUSH_OPT_IN_STORAGE_KEY)) === "true";
}

export async function enableAuraPushNotifications(): Promise<boolean> {
    const token = await registerAuraPushNotifications({ requestPermission: true });
    return Boolean(token);
}

export async function syncAuraPushNotifications(): Promise<string | null> {
    if (!(await getAuraPushOptIn())) {
        return null;
    }

    return registerAuraPushNotifications({ requestPermission: false });
}

export async function disableAuraPushNotifications(): Promise<void> {
    try {
        await unregisterAuraPushNotifications();
    } catch {
        // The local opt-out is authoritative even if the server is temporarily unreachable.
    } finally {
        await AsyncStorage.setItem(AURA_PUSH_OPT_IN_STORAGE_KEY, "false");
    }
}
