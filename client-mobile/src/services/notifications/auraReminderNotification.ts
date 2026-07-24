import AsyncStorage from "@react-native-async-storage/async-storage";
import cancelScheduledNotificationAsync from "expo-notifications/build/cancelScheduledNotificationAsync";
import getAllScheduledNotificationsAsync from "expo-notifications/build/getAllScheduledNotificationsAsync";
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
    type NotificationRequest,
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
import scheduleNotificationAsync from "expo-notifications/build/scheduleNotificationAsync";
import setNotificationCategoryAsync from "expo-notifications/build/setNotificationCategoryAsync";
import setNotificationChannelAsync from "expo-notifications/build/setNotificationChannelAsync";
import { Platform } from "react-native";
import { colors } from "../../styling/theme";

export const AURA_REMINDER_STORAGE_KEY = "aura_reminder_enabled";
export const REMINDER_INTERVAL_SECONDS = 3 * 60 * 60;

const AURA_REMINDER_NOTIFICATION_ID = "aura-reminder-notification";
const AURA_REMINDER_TEST_NOTIFICATION_ID = "aura-reminder-test-notification";
const AURA_DAILY_RESET_NOTIFICATION_ID = "aura-daily-reset-reminder";
const AURA_MORNING_NOTIFICATION_ID = "aura-morning-reminder";
const AURA_HYDRATION_NOTIFICATION_ID = "aura-hydration-reminder";
const AURA_MOVE_NOTIFICATION_ID = "aura-move-reminder";
const AURA_DAILY_RANDOM_NOTIFICATION_PREFIX = "aura-daily-random-reminder-";
const AURA_WEEKLY_INACTIVE_NOTIFICATION_ID = "aura-weekly-inactive-reminder";
const AURA_REMINDER_CHANNEL_ID = "aura-reminders-v2";
const AURA_REMINDER_CATEGORY_ID = "auraReminderActions";
const ADD_WATER_ACTION_ID = "AURA_ADD_WATER";
const VIEW_STEPS_ACTION_ID = "AURA_VIEW_STEPS";
const ENABLED_STORAGE_VALUE = "true";
const DISABLED_STORAGE_VALUE = "false";
const DAILY_RANDOM_REMINDER_DAYS = 7;
const WEEKLY_INACTIVE_REMINDER_SECONDS = 7 * 24 * 60 * 60;
const MORNING_REMINDER_HOUR = 8;
const HYDRATION_REMINDER_HOUR = 14;
const MOVE_REMINDER_HOUR = 17;
const MOVE_REMINDER_MINUTE = 30;
// Evening "day wrap-up" check-in at 7 PM in the device's local time.
const DAILY_RESET_REMINDER_HOUR = 19;
const DAILY_RANDOM_REMINDER_WINDOW_START_HOUR = 9;
const DAILY_RANDOM_REMINDER_WINDOW_END_HOUR = 21;

const DAILY_RANDOM_REMINDER_COPY = [
    {
        title: "Tiny Aurax.Fit Check-in",
        body: "Log one meal, one glass of water, or today's steps. Small wins count.",
    },
    {
        title: "Keep the streak warm",
        body: "A quick update now keeps your progress easier to track tonight.",
    },
    {
        title: "Progress ping",
        body: "Add today's movement, water, or nutrition before the day gets away.",
    },
    {
        title: "Your daily reset",
        body: "Open Aurax.Fit and lock in one healthy action for today.",
    },
    {
        title: "Momentum check",
        body: "A 20-second log can keep your week looking clean.",
    },
];

type DailyAuraReminder = {
    identifier: string;
    hour: number;
    minute: number;
    title: string;
    body: string;
};

// Fixed-time daily reminders. Each uses a DAILY trigger so it fires once a day
// at the given local time without the drift a repeating TIME_INTERVAL causes.
const DAILY_AURA_REMINDERS: DailyAuraReminder[] = [
    {
        identifier: AURA_MORNING_NOTIFICATION_ID,
        hour: MORNING_REMINDER_HOUR,
        minute: 0,
        title: "Good morning ☀️",
        body: "Kick off your day — log breakfast and your first glass of water.",
    },
    {
        identifier: AURA_HYDRATION_NOTIFICATION_ID,
        hour: HYDRATION_REMINDER_HOUR,
        minute: 0,
        title: "Hydration check 💧",
        body: "Add a glass of water to keep your streak flowing.",
    },
    {
        identifier: AURA_MOVE_NOTIFICATION_ID,
        hour: MOVE_REMINDER_HOUR,
        minute: MOVE_REMINDER_MINUTE,
        title: "Time to move 🏃",
        body: "A short walk gets you closer to today's step goal.",
    },
    {
        identifier: AURA_DAILY_RESET_NOTIFICATION_ID,
        hour: DAILY_RESET_REMINDER_HOUR,
        minute: 0,
        title: "Evening check-in 🌙",
        body: "Wrap up your day — log your meals, water, steps, or workout.",
    },
];

export type AuraReminderAction =
    | "add-water"
    | "open-hydration"
    | "view-steps";

function isNotificationPermissionGranted(
    permissions: NotificationPermissionsStatus
) {
    return (
        permissions.granted ||
        permissions.ios?.status === IosAuthorizationStatus.PROVISIONAL ||
        permissions.ios?.status === IosAuthorizationStatus.EPHEMERAL
    );
}

async function getScheduledAuraReminder() {
    const scheduledNotifications = await getAllScheduledNotificationsAsync();

    return scheduledNotifications.find(
        ({ identifier }) => identifier === AURA_DAILY_RESET_NOTIFICATION_ID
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

function isCurrentAuraReminderSchedule(
    notification: NotificationRequest | undefined
) {
    if (!notification || !notification.trigger) {
        return false;
    }

    const { trigger } = notification;
    if (
        !("type" in trigger) ||
        trigger.type !== SchedulableTriggerInputTypes.DAILY
    ) {
        return false;
    }

    // Match only on fields that survive the round trip through
    // getAllScheduledNotificationsAsync. Android does not reliably echo
    // channelId / categoryIdentifier back, so checking them here produced false
    // negatives that made scheduling throw and skipped every other reminder.
    return (
        trigger.hour === DAILY_RESET_REMINDER_HOUR &&
        trigger.minute === 0
    );
}

function getAuraReminderContent(isTest = false, copy?: { title: string; body: string }): NotificationContentInput {
    return {
        title: copy?.title ?? "Aurax.Fit Check-in",
        body: copy?.body ?? "Log your water, steps, workout, or nutrition progress.",
        data: {
            type: "aura-reminder",
            isTest,
        },
        categoryIdentifier: AURA_REMINDER_CATEGORY_ID,
        sound: false,
        priority: AndroidNotificationPriority.HIGH,
        color: colors.accent,
        autoDismiss: true,
        sticky: false,
    };
}

function getRandomDailyReminderDate(dayOffset: number): Date {
    const nextDate = new Date();
    nextDate.setDate(nextDate.getDate() + dayOffset);
    nextDate.setHours(DAILY_RANDOM_REMINDER_WINDOW_START_HOUR, 0, 0, 0);

    const windowMinutes =
        (DAILY_RANDOM_REMINDER_WINDOW_END_HOUR - DAILY_RANDOM_REMINDER_WINDOW_START_HOUR) * 60;
    nextDate.setMinutes(Math.floor(Math.random() * windowMinutes));

    const minimumDate = new Date(Date.now() + 60 * 1000);
    if (nextDate <= minimumDate) {
        nextDate.setDate(nextDate.getDate() + 1);
    }

    return nextDate;
}

function getSecondsUntil(date: Date): number {
    return Math.max(60, Math.ceil((date.getTime() - Date.now()) / 1000));
}

async function scheduleRandomDailyAuraReminders(): Promise<void> {
    await cancelScheduledNotificationsByPrefix(AURA_DAILY_RANDOM_NOTIFICATION_PREFIX);

    await Promise.allSettled(
        Array.from({ length: DAILY_RANDOM_REMINDER_DAYS }, async (_item, index) => {
            const copy = DAILY_RANDOM_REMINDER_COPY[
                Math.floor(Math.random() * DAILY_RANDOM_REMINDER_COPY.length)
            ];

            try {
                await scheduleNotificationAsync({
                    identifier: `${AURA_DAILY_RANDOM_NOTIFICATION_PREFIX}${index}`,
                    content: getAuraReminderContent(false, copy),
                    trigger: {
                        type: SchedulableTriggerInputTypes.TIME_INTERVAL,
                        seconds: getSecondsUntil(getRandomDailyReminderDate(index)),
                        repeats: false,
                        channelId: AURA_REMINDER_CHANNEL_ID,
                    },
                });
            } catch (error) {
                console.warn(
                    `Failed to schedule random daily AURA reminder ${index}:`,
                    error
                );
            }
        })
    );
}

async function scheduleWeeklyInactiveAuraReminder(): Promise<void> {
    await cancelScheduledNotificationAsync(AURA_WEEKLY_INACTIVE_NOTIFICATION_ID);
    await scheduleNotificationAsync({
        identifier: AURA_WEEKLY_INACTIVE_NOTIFICATION_ID,
        content: getAuraReminderContent(false, {
            title: "Aurax.Fit misses your progress",
            body: "It has been a week. Open Aurax.Fit and restart with one simple check-in.",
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
    await Promise.allSettled(
        DAILY_AURA_REMINDERS
            .filter((reminder) => reminder.identifier === AURA_DAILY_RESET_NOTIFICATION_ID)
            .map(async (reminder) => {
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

async function cancelLegacyAuraNotifications(): Promise<void> {
    await Promise.allSettled([
        cancelScheduledNotificationAsync(AURA_REMINDER_NOTIFICATION_ID),
        cancelScheduledNotificationAsync(AURA_MORNING_NOTIFICATION_ID),
        cancelScheduledNotificationAsync(AURA_HYDRATION_NOTIFICATION_ID),
        cancelScheduledNotificationAsync(AURA_MOVE_NOTIFICATION_ID),
        cancelScheduledNotificationsByPrefix(AURA_DAILY_RANDOM_NOTIFICATION_PREFIX),
    ]);
}

setNotificationHandler({
    handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        // Android needs this to present a heads-up notification in foreground.
        // The notification channel remains silent.
        shouldPlaySound: Platform.OS === "android",
        shouldSetBadge: false,
        priority: AndroidNotificationPriority.HIGH,
    }),
});

async function createAuraReminderCategory(): Promise<void> {
    await setNotificationCategoryAsync(AURA_REMINDER_CATEGORY_ID, [
        {
            identifier: ADD_WATER_ACTION_ID,
            buttonTitle: "Add 200 ml",
            options: { opensAppToForeground: true },
        },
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

    if (response.actionIdentifier === ADD_WATER_ACTION_ID) {
        return "add-water";
    }

    if (response.actionIdentifier === VIEW_STEPS_ACTION_ID) {
        return "view-steps";
    }

    if (response.actionIdentifier === DEFAULT_ACTION_IDENTIFIER) {
        return "open-hydration";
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
            name: "Aurax.Fit Reminders",
            description: "Periodic Aurax.Fit progress check-in reminders.",
            importance: AndroidImportance.HIGH,
            sound: null,
            enableVibrate: false,
            showBadge: false,
        });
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

    // Schedule one daily check-in and one inactivity recovery notification.
    await scheduleAuraEngagementNotifications();

    // Best-effort sanity check: log, but never throw, if the reminder somehow
    // isn't in the queue.
    const scheduledReminder = await getScheduledAuraReminder();
    if (!scheduledReminder) {
        console.warn(
            "AURA reminder was scheduled but is missing from the notification queue."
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
        await cancelScheduledNotificationAsync(
            AURA_REMINDER_NOTIFICATION_ID
        );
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
        const isEnabled = storedValue === ENABLED_STORAGE_VALUE;
        const scheduledReminder = await getScheduledAuraReminder();

        if (!isEnabled) {
            if (scheduledReminder) {
                await cancelScheduledNotificationAsync(
                    AURA_REMINDER_NOTIFICATION_ID
                );
            }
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

        if (!isCurrentAuraReminderSchedule(scheduledReminder)) {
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
