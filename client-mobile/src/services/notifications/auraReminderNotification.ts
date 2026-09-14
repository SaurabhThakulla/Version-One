// Imported from their own modules rather than from "expo-notifications".
// The package index re-exports DevicePushTokenAutoRegistration.fx, which calls
// addPushTokenListener at module scope -- and in Expo Go that throws outright,
// taking the whole app down at load with "[runtime not ready]". Reaching past
// the index keeps the push-registration side effect out of the graph entirely.
// Named, not default: these modules export named functions from SDK 57 on.
import { cancelScheduledNotificationAsync } from "expo-notifications/build/cancelScheduledNotificationAsync";
import { deleteNotificationChannelAsync } from "expo-notifications/build/deleteNotificationChannelAsync";
import { getAllScheduledNotificationsAsync } from "expo-notifications/build/getAllScheduledNotificationsAsync";
import { scheduleNotificationAsync } from "expo-notifications/build/scheduleNotificationAsync";
import { setNotificationCategoryAsync } from "expo-notifications/build/setNotificationCategoryAsync";
import { setNotificationChannelAsync } from "expo-notifications/build/setNotificationChannelAsync";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
    getPermissionsAsync,
    requestPermissionsAsync,
} from "expo-notifications/build/NotificationPermissions";
import {
    IosAuthorizationStatus,
    type NotificationPermissionsStatus,
} from "expo-notifications/build/NotificationPermissions.types";
import {
    AndroidImportance,
} from "expo-notifications/build/NotificationChannelManager.types";
import {
    AndroidNotificationPriority,
    SchedulableTriggerInputTypes,
    type NotificationContentInput,
    type NotificationResponse,
} from "expo-notifications/build/Notifications.types";
import {
    setNotificationHandler,
} from "expo-notifications/build/NotificationsHandler";
import {
    addNotificationResponseReceivedListener,
    clearLastNotificationResponse,
    DEFAULT_ACTION_IDENTIFIER,
    getLastNotificationResponse,
} from "expo-notifications/build/NotificationsEmitter";
import { Platform } from "react-native";
import { colors } from "../../styling/theme";
import {
    AURA_DAILY_RANDOM_NOTIFICATION_PREFIX,
    AURA_REMINDER_ALERT,
    AURA_REMINDER_CHANNEL_ID,
    DAILY_AURA_REMINDERS,
    RETIRED_AURA_CHANNEL_IDS,
    RETIRED_AURA_NOTIFICATION_IDS,
} from "./auraReminderSchedule";

export const AURA_REMINDER_STORAGE_KEY = "aura_reminder_enabled";

const AURA_REMINDER_TEST_NOTIFICATION_ID = "aura-reminder-test-notification";
const AURA_WEEKLY_INACTIVE_NOTIFICATION_ID = "aura-weekly-inactive-reminder";

const AURA_REMINDER_CATEGORY_ID = "auraReminderActions";
const VIEW_STEPS_ACTION_ID = "AURA_VIEW_STEPS";
const ENABLED_STORAGE_VALUE = "true";
const DISABLED_STORAGE_VALUE = "false";
const WEEKLY_INACTIVE_REMINDER_SECONDS = 7 * 24 * 60 * 60;

export type AuraReminderAction = "view-steps";

function isNotificationPermissionGranted(
    permissions: NotificationPermissionsStatus
) {
    return (
        permissions.granted ||
        permissions.ios?.status === IosAuthorizationStatus.PROVISIONAL ||
        permissions.ios?.status === IosAuthorizationStatus.EPHEMERAL
    );
}

/**
 * Which of the daily reminders are missing from the OS queue.
 *
 * Presence by id, rather than matching one reminder's trigger shape: the old
 * check only looked at the evening reminder, so if the OS dropped any of the
 * others nothing ever noticed or repaired them. Times do not need checking
 * here -- refreshAuraEngagementNotifications cancels and re-schedules the whole
 * set on every foreground, so a changed hour corrects itself.
 */
async function getMissingDailyAuraReminders(): Promise<string[]> {
    const scheduledNotifications = await getAllScheduledNotificationsAsync();
    const scheduledIds = new Set(
        scheduledNotifications.map(({ identifier }) => identifier)
    );

    return DAILY_AURA_REMINDERS.map(({ identifier }) => identifier).filter(
        (identifier) => !scheduledIds.has(identifier)
    );
}

async function cancelScheduledNotificationsByPrefix(prefix: string): Promise<void> {
    const scheduledNotifications = await getAllScheduledNotificationsAsync();
    await Promise.all(
        scheduledNotifications
            .filter(({ identifier }) => identifier.startsWith(prefix))
            .map(({ identifier }) => cancelScheduledNotificationAsync(identifier))
    );
}

// Diagnostic helper: dumps everything currently in the OS notification queue so
// we can confirm on-device exactly which AURA notifications are scheduled.
export async function logScheduledAuraNotifications(): Promise<void> {
    try {
        const scheduled = await getAllScheduledNotificationsAsync();
        console.log(
            `[AURA] ${scheduled.length} scheduled notification(s):`,
            scheduled.map((item) => ({
                id: item.identifier,
                title: item.content.title,
                trigger: item.trigger,
            }))
        );
    } catch (error) {
        console.warn("Failed to read scheduled AURA notifications:", error);
    }
}

function getAuraReminderContent(isTest = false, copy?: { title: string; body: string }): NotificationContentInput {
    return {
        title: copy?.title ?? "Aurax Fit Check-in",
        body: copy?.body ?? "Log your meals, steps, or workout progress.",
        data: {
            type: "aura-reminder",
            isTest,
        },
        categoryIdentifier: AURA_REMINDER_CATEGORY_ID,
        // Was `false`, which muted iOS regardless of the Android channel.
        sound: AURA_REMINDER_ALERT.contentSound,
        priority: AndroidNotificationPriority.HIGH,
        color: colors.accent,
        autoDismiss: true,
        sticky: false,
    };
}

async function scheduleWeeklyInactiveAuraReminder(): Promise<void> {
    await cancelScheduledNotificationAsync(AURA_WEEKLY_INACTIVE_NOTIFICATION_ID);
    await scheduleNotificationAsync({
        identifier: AURA_WEEKLY_INACTIVE_NOTIFICATION_ID,
        content: getAuraReminderContent(false, {
            title: "Aurax Fit misses your progress",
            body: "It has been a week. Open Aurax Fit and restart with one simple check-in.",
        }),
        trigger: {
            type: SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds: WEEKLY_INACTIVE_REMINDER_SECONDS,
            repeats: false,
            channelId: AURA_REMINDER_CHANNEL_ID,
        },
    });
}

async function scheduleDailyAuraReminders(): Promise<void> {
    // Every reminder in the set, not one of them. A filter here pinned the app
    // to a single evening notification a day while the other entries sat in the
    // list looking scheduled.
    await Promise.allSettled(
        DAILY_AURA_REMINDERS.map(async (reminder) => {
            try {
                await cancelScheduledNotificationAsync(reminder.identifier);
                await scheduleNotificationAsync({
                    identifier: reminder.identifier,
                    content: getAuraReminderContent(false, {
                        title: reminder.title,
                        body: reminder.body,
                    }),
                    trigger: {
                        type: SchedulableTriggerInputTypes.DAILY,
                        hour: reminder.hour,
                        minute: reminder.minute,
                        channelId: AURA_REMINDER_CHANNEL_ID,
                    },
                });
            } catch (error) {
                console.warn(
                    `Failed to schedule daily AURA reminder "${reminder.identifier}":`,
                    error
                );
            }
        })
    );
}

async function scheduleAuraEngagementNotifications(): Promise<void> {
    await createNotificationChannel();
    await createAuraReminderCategory();

    // allSettled so one failing group can never block the others.
    const results = await Promise.allSettled([
        scheduleDailyAuraReminders(),
        scheduleWeeklyInactiveAuraReminder(),
    ]);

    results.forEach((result) => {
        if (result.status === "rejected") {
            console.warn(
                "AURA engagement notification group failed:",
                result.reason
            );
        }
    });

    if (__DEV__) {
        await logScheduledAuraNotifications();
    }
}

async function cancelAuraEngagementNotifications(): Promise<void> {
    await Promise.allSettled([
        ...DAILY_AURA_REMINDERS.map(({ identifier }) =>
            cancelScheduledNotificationAsync(identifier)
        ),
        cancelScheduledNotificationsByPrefix(AURA_DAILY_RANDOM_NOTIFICATION_PREFIX),
        cancelScheduledNotificationAsync(AURA_WEEKLY_INACTIVE_NOTIFICATION_ID),
    ]);
}

/**
 * Clears reminders this app no longer sends but existing installs may still
 * have queued (see RETIRED_AURA_NOTIFICATION_IDS).
 *
 * Deliberately does NOT list the morning or move reminders any more. Those are
 * live entries in DAILY_AURA_REMINDERS, and cancelling them here only ever
 * worked because every caller happens to re-schedule immediately afterwards --
 * one reordering away from silently deleting half the day's notifications.
 */
async function cancelLegacyAuraNotifications(): Promise<void> {
    await Promise.allSettled([
        ...RETIRED_AURA_NOTIFICATION_IDS.map((identifier) =>
            cancelScheduledNotificationAsync(identifier)
        ),
        cancelScheduledNotificationsByPrefix(AURA_DAILY_RANDOM_NOTIFICATION_PREFIX),
    ]);
}

setNotificationHandler({
    handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        // Both platforms: a reminder arriving while the app is open should be as
        // noticeable as one that arrives while it is closed.
        shouldPlaySound: true,
        shouldSetBadge: false,
        priority: AndroidNotificationPriority.HIGH,
    }),
});

async function createAuraReminderCategory(): Promise<void> {
    await setNotificationCategoryAsync(AURA_REMINDER_CATEGORY_ID, [
        {
            identifier: VIEW_STEPS_ACTION_ID,
            buttonTitle: "View steps",
            options: { opensAppToForeground: true },
        },
    ]);
}

function getAuraReminderAction(
    response: NotificationResponse
): AuraReminderAction | null {
    if (response.notification.request.content.data?.type !== "aura-reminder") {
        return null;
    }

    if (response.actionIdentifier === VIEW_STEPS_ACTION_ID) {
        return "view-steps";
    }

    if (response.actionIdentifier === DEFAULT_ACTION_IDENTIFIER) {
        return "view-steps";
    }

    return null;
}

export function addAuraReminderActionListener(
    listener: (action: AuraReminderAction) => void
) {
    const handleResponse = (response: NotificationResponse) => {
        const action = getAuraReminderAction(response);
        if (action) {
            listener(action);
        }
    };

    try {
        const lastResponse = getLastNotificationResponse();
        if (lastResponse) {
            handleResponse(lastResponse);
            clearLastNotificationResponse();
        }
    } catch (error) {
    }

    const subscription = addNotificationResponseReceivedListener((response) => {
        handleResponse(response);
        clearLastNotificationResponse();
    });

    return () => subscription.remove();
}

export async function requestNotificationPermission(): Promise<boolean> {
    try {
        // Android 13+ shows the permission prompt only after a channel exists.
        await createNotificationChannel();

        const currentPermissions = await getPermissionsAsync();
        if (isNotificationPermissionGranted(currentPermissions)) {
            return true;
        }

        const requestedPermissions = await requestPermissionsAsync({
            ios: {
                allowAlert: true,
                allowBadge: false,
                allowSound: false,
            },
        });

        return isNotificationPermissionGranted(requestedPermissions);
    } catch (error) {
        throw error;
    }
}

export async function createNotificationChannel(): Promise<void> {
    if (Platform.OS !== "android") {
        return;
    }

    try {
        await setNotificationChannelAsync(AURA_REMINDER_CHANNEL_ID, {
            name: "Aurax Fit Reminders",
            description: "Periodic Aurax Fit progress check-in reminders.",
            importance: AndroidImportance.HIGH,
            // A reminder nobody hears is a reminder that did not happen. These
            // three were previously null/false/false, which left the whole set
            // firing silently with no vibration and no badge -- indistinguishable
            // from notifications being broken. The push channel has always been
            // configured this way; only the reminders were muted.
            sound: AURA_REMINDER_ALERT.channelSound,
            enableVibrate: AURA_REMINDER_ALERT.enableVibrate,
            showBadge: AURA_REMINDER_ALERT.showBadge,
        });

        // Best effort: the muted channels are superseded, and leaving them
        // behind shows the user two "Aurax Fit Reminders" entries in Android
        // settings, one of which does nothing.
        await Promise.allSettled(
            RETIRED_AURA_CHANNEL_IDS.map((channelId) =>
                deleteNotificationChannelAsync(channelId)
            )
        );
    } catch (error) {
        throw error;
    }
}

export async function startAuraReminderNotification(): Promise<void> {
    const permissions = await getPermissionsAsync();
    if (!isNotificationPermissionGranted(permissions)) {
        throw new Error("Notification permission has not been granted.");
    }

    await createNotificationChannel();
    await createAuraReminderCategory();
    // Remove the legacy repeating three-hour schedule during upgrade.
    await cancelLegacyAuraNotifications();

    // Persist the enabled flag before anything else. Previously a strict trigger
    // round-trip check ran here and threw on a shape mismatch (common on
    // Android), which skipped engagement scheduling and left only the 3-hour
    // reminder alive — the exact "only the 3h works" symptom.
    try {
        await AsyncStorage.setItem(
            AURA_REMINDER_STORAGE_KEY,
            ENABLED_STORAGE_VALUE
        );
    } catch (storageError) {
        await cancelAuraEngagementNotifications();
        throw storageError;
    }

    // Schedule the daily check-ins and the inactivity recovery notification.
    await scheduleAuraEngagementNotifications();

    // Best-effort sanity check: log, but never throw, if anything is missing
    // from the queue afterwards.
    const missing = await getMissingDailyAuraReminders();
    if (missing.length) {
        console.warn(
            "AURA daily reminders missing from the notification queue:",
            missing
        );
    }
}

export async function sendAuraReminderTestNotification(): Promise<void> {
    try {
        const permissions = await getPermissionsAsync();
        if (!isNotificationPermissionGranted(permissions)) {
            throw new Error("Notification permission has not been granted.");
        }

        await createNotificationChannel();
        await createAuraReminderCategory();
        await scheduleNotificationAsync({
            identifier: AURA_REMINDER_TEST_NOTIFICATION_ID,
            content: getAuraReminderContent(true),
            trigger:
                Platform.OS === "android"
                    ? { channelId: AURA_REMINDER_CHANNEL_ID }
                    : null,
        });
    } catch (error) {
        throw error;
    }
}

export async function stopAuraReminderNotification(): Promise<void> {
    try {
        // Retired ids too: turning reminders off has to clear whatever an older
        // install left in the queue, not just what this version schedules.
        await cancelLegacyAuraNotifications();
        await cancelAuraEngagementNotifications();
        await AsyncStorage.setItem(
            AURA_REMINDER_STORAGE_KEY,
            DISABLED_STORAGE_VALUE
        );
    } catch (error) {
        throw error;
    }
}

export async function getAuraReminderStatus(): Promise<boolean> {
    try {
        const storedValue = await AsyncStorage.getItem(
            AURA_REMINDER_STORAGE_KEY
        );

        if (storedValue !== ENABLED_STORAGE_VALUE) {
            await cancelAuraEngagementNotifications();
            return false;
        }

        const permissions = await getPermissionsAsync();
        if (!isNotificationPermissionGranted(permissions)) {
            await AsyncStorage.setItem(
                AURA_REMINDER_STORAGE_KEY,
                DISABLED_STORAGE_VALUE
            );
            return false;
        }

        // Repairs a partially lost schedule rather than only the evening one:
        // any missing reminder re-arms the whole set.
        const missing = await getMissingDailyAuraReminders();
        if (missing.length) {
            await startAuraReminderNotification();
        }

        return true;
    } catch (error) {
        return false;
    }
}

export async function refreshAuraEngagementNotifications(): Promise<void> {
    try {
        const storedValue = await AsyncStorage.getItem(
            AURA_REMINDER_STORAGE_KEY
        );

        if (storedValue !== ENABLED_STORAGE_VALUE) {
            return;
        }

        const permissions = await getPermissionsAsync();
        if (!isNotificationPermissionGranted(permissions)) {
            return;
        }

        await cancelLegacyAuraNotifications();
        await scheduleAuraEngagementNotifications();
    } catch (error) {
        console.warn("Failed to refresh AURA engagement notifications:", error);
    }
}
