import {
    disableAuraPushNotifications,
    enableAuraPushNotifications,
    getAuraPushOptIn,
} from "./auraPushNotifications";
import {
    createNotificationChannel,
    getAuraReminderStatus,
    requestNotificationPermission,
    startAuraReminderNotification,
    stopAuraReminderNotification,
} from "./auraReminderNotification";

/**
 * Single on/off for every notification the app sends: the scheduled daily
 * progress reminder and the push product updates. They used to be two separate
 * switches, which meant a user could grant permission yet still receive
 * nothing, or wonder why one worked and the other did not.
 *
 * Shared by the settings screen and onboarding so both paths enable exactly
 * the same things.
 */

export type NotificationEnableResult =
    | "enabled"
    // Permission prompt denied, or previously denied at the OS level.
    | "permission-denied"
    // Permission granted, but the push token could not be registered (for
    // example on a simulator). The daily reminder is still scheduled.
    | "partial";

export async function enableAllNotifications(): Promise<NotificationEnableResult> {
    const hasPermission = await requestNotificationPermission();
    if (!hasPermission) {
        return "permission-denied";
    }

    await createNotificationChannel();
    await startAuraReminderNotification();

    // Push registration needs a real device and network; a failure here must
    // not undo the reminder that was just scheduled successfully.
    let pushEnabled = false;
    try {
        pushEnabled = await enableAuraPushNotifications();
    } catch {
        pushEnabled = false;
    }

    return pushEnabled ? "enabled" : "partial";
}

export async function disableAllNotifications(): Promise<void> {
    await stopAuraReminderNotification();

    try {
        await disableAuraPushNotifications();
    } catch {
        // The local reminder is already stopped, which is the part the user
        // sees; a failed token de-registration should not surface as an error.
    }
}

/**
 * True when notifications are on. Either flag counts: accounts created before
 * the two switches were merged can have only one of them set.
 */
export async function getNotificationsEnabled(): Promise<boolean> {
    const [reminderEnabled, pushOptIn] = await Promise.all([
        getAuraReminderStatus(),
        getAuraPushOptIn(),
    ]);

    return reminderEnabled || pushOptIn;
}
