// Imported from their own modules rather than from "expo-notifications".
// The package index re-exports DevicePushTokenAutoRegistration.fx, which calls
// addPushTokenListener at module scope -- and in Expo Go that throws outright,
// taking the whole app down at load with "[runtime not ready]". Reaching past
// the index keeps the push-registration side effect out of the graph entirely.
// Named, not default: these modules export named functions from SDK 57 on.
import { setNotificationChannelAsync } from "expo-notifications/build/setNotificationChannelAsync";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Device from "expo-device";
import { isRunningInExpoGo } from "expo";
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
import { Platform } from "react-native";

import {
    registerPushNotificationDevice,
    unregisterPushNotificationDevice,
} from "../../api/notifications";
import { useAuthStore } from "../../store/authStore";
import { AURA_REMINDER_STORAGE_KEY } from "./auraReminderNotification";
import {
    needsPushOptInBackfill,
    shouldRegisterPushDevice,
    type NotificationOptInFlags,
} from "./notificationOptIn";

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
        name: "Aurax Fit Updates",
        description: "Updates and announcements from Aurax Fit.",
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

type ExpoPushTokenModule = typeof import("expo-notifications/build/getExpoPushTokenAsync");

/**
 * Loads the push-token module only when a token is actually being fetched.
 *
 * It cannot be imported at the top of this file. `getExpoPushTokenAsync` pulls
 * in `DevicePushTokenAutoRegistration.fx`, which registers a push-token
 * listener at module scope -- and in Expo Go that listener throws, because
 * remote notifications were taken out of Expo Go in SDK 53. A module-level
 * import therefore brings the whole app down at load with "[runtime not
 * ready]", on a code path that never runs in Expo Go anyway: the only caller
 * returns early there.
 *
 * Deferring the require is what keeps that side effect out of the launch. Same
 * pattern as `lib/googleMobileAds.ts` and `services/analytics.ts`, for the same
 * reason -- a native dependency Expo Go cannot satisfy.
 */
function loadExpoPushTokenModule(): ExpoPushTokenModule {
    return require("expo-notifications/build/getExpoPushTokenAsync") as ExpoPushTokenModule;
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

        // Recorded before anything that can fail. The opt-in is a statement of
        // what the user chose, not a report of what the server accepted -- and
        // it is the only thing `syncAuraPushNotifications` consults later.
        //
        // It used to be written last, after the server call. Onboarding runs
        // before an account exists, so that call answered 401, the silent catch
        // below swallowed it, and the flag was never set. Every user who turned
        // notifications on during onboarding therefore ended up permanently
        // unregistered: the post-login sync read the missing flag and returned
        // immediately, for good.
        if (options?.requestPermission) {
            await AsyncStorage.setItem(AURA_PUSH_OPT_IN_STORAGE_KEY, "true");
        }

        const { getExpoPushTokenAsync } = loadExpoPushTokenModule();
        const expoPushToken = (
            await getExpoPushTokenAsync({ projectId })
        ).data;

        await AsyncStorage.setItem(
            AURA_PUSH_TOKEN_STORAGE_KEY,
            expoPushToken
        );

        // The device is known, but only an account can own it. Without a
        // session there is nothing to attach the token to, so the server half
        // is left to the sync that runs once the user is signed in.
        if (!useAuthStore.getState().accessToken) {
            return expoPushToken;
        }

        await registerPushNotificationDevice(
            expoPushToken,
            Platform.OS === "ios" ? "ios" : "android"
        );

        return expoPushToken;
    } catch (error) {
        // Not silent any more. This swallowed every cause -- no project id, no
        // network, a rejected token -- and left no trace of why a device was
        // never registered, which is what made the outage above invisible.
        console.warn("Aura push registration failed:", error);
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

/**
 * Whether this device is supposed to receive push notifications.
 *
 * Either flag counts, and the reminder one is the reason this is not just
 * `getAuraPushOptIn`. Both switches are set by the same single toggle, but the
 * push half used to be written only after a server call that could not succeed
 * during onboarding -- so devices that opted in are sitting with the reminder
 * flag set and the push flag missing. Reading both is what brings them back
 * without asking every one of those users to toggle the switch again.
 *
 * The raw key is read rather than `getAuraReminderStatus`, which cancels
 * scheduled notifications as a side effect of being asked.
 */
async function readOptInFlags(): Promise<NotificationOptInFlags> {
    const [pushOptIn, reminderEnabled] = await AsyncStorage.multiGet([
        AURA_PUSH_OPT_IN_STORAGE_KEY,
        AURA_REMINDER_STORAGE_KEY,
    ]);

    return {
        pushOptIn: pushOptIn?.[1] ?? null,
        reminderEnabled: reminderEnabled?.[1] ?? null,
    };
}

export async function enableAuraPushNotifications(): Promise<boolean> {
    const token = await registerAuraPushNotifications({ requestPermission: true });
    return Boolean(token);
}

export async function syncAuraPushNotifications(): Promise<string | null> {
    const flags = await readOptInFlags();
    if (!shouldRegisterPushDevice(flags)) {
        return null;
    }

    const token = await registerAuraPushNotifications({ requestPermission: false });

    // A device recovered through the reminder flag has no push flag of its own.
    // Written only once a token is actually in hand, so this cannot record an
    // opt-in the server never accepted.
    if (token && needsPushOptInBackfill(flags)) {
        await AsyncStorage.setItem(AURA_PUSH_OPT_IN_STORAGE_KEY, "true");
    }

    return token;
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
