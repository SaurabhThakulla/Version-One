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
        name: "AURA Updates",
        description: "Updates and announcements from AURA.",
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

export async function registerAuraPushNotifications(): Promise<string | null> {
    if (
        Platform.OS === "web" ||
        isRunningInExpoGo() ||
        !Device.isDevice
    ) {
        return null;
    }

    try {
        await createAuraUpdatesChannel();
        const permissionGranted = await requestPushNotificationPermission();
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

        return expoPushToken;
    } catch (error) {
        console.warn("Unable to register for AURA push notifications:", error);
        return null;
    }
}

export async function unregisterAuraPushNotifications(): Promise<void> {
    try {
        const storedToken = await AsyncStorage.getItem(
            AURA_PUSH_TOKEN_STORAGE_KEY
        );
        if (!storedToken) {
            return;
        }

        await unregisterPushNotificationDevice(storedToken);
        await AsyncStorage.removeItem(AURA_PUSH_TOKEN_STORAGE_KEY);
    } catch (error) {
        console.warn("Unable to unregister AURA push notifications:", error);
        throw error;
    }
}
