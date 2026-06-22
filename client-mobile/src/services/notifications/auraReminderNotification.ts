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
const AURA_REMINDER_CHANNEL_ID = "aura-reminders-v2";
const AURA_REMINDER_CATEGORY_ID = "auraReminderActions";
const ADD_WATER_ACTION_ID = "AURA_ADD_WATER";
const VIEW_STEPS_ACTION_ID = "AURA_VIEW_STEPS";
const ENABLED_STORAGE_VALUE = "true";
const DISABLED_STORAGE_VALUE = "false";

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
        ({ identifier }) => identifier === AURA_REMINDER_NOTIFICATION_ID
    );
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
        trigger.type !== SchedulableTriggerInputTypes.TIME_INTERVAL
    ) {
        return false;
    }

    return (
        trigger.seconds === REMINDER_INTERVAL_SECONDS &&
        trigger.repeats === true &&
        trigger.channelId === AURA_REMINDER_CHANNEL_ID &&
        notification.content.categoryIdentifier === AURA_REMINDER_CATEGORY_ID
    );
}

function getAuraReminderContent(isTest = false): NotificationContentInput {
    return {
        title: "AURA Check-in",
        body: "Log your water, steps, workout, or nutrition progress.",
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
        console.warn("Unable to read the last AURA reminder action:", error);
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
        console.warn("Unable to request notification permission:", error);
        throw error;
    }
}

export async function createNotificationChannel(): Promise<void> {
    if (Platform.OS !== "android") {
        return;
    }

    try {
        await setNotificationChannelAsync(AURA_REMINDER_CHANNEL_ID, {
            name: "AURA Reminders",
            description: "Periodic AURA progress check-in reminders.",
            importance: AndroidImportance.HIGH,
            sound: null,
            enableVibrate: false,
            showBadge: false,
        });
    } catch (error) {
        console.warn("Unable to create the AURA reminder channel:", error);
        throw error;
    }
}

export async function startAuraReminderNotification(): Promise<void> {
    try {
        const permissions = await getPermissionsAsync();
        if (!isNotificationPermissionGranted(permissions)) {
            throw new Error("Notification permission has not been granted.");
        }

        await createNotificationChannel();
        await createAuraReminderCategory();
        await cancelScheduledNotificationAsync(
            AURA_REMINDER_NOTIFICATION_ID
        );

        await scheduleNotificationAsync({
            identifier: AURA_REMINDER_NOTIFICATION_ID,
            content: getAuraReminderContent(),
            trigger: {
                type: SchedulableTriggerInputTypes.TIME_INTERVAL,
                seconds: REMINDER_INTERVAL_SECONDS,
                repeats: true,
                channelId: AURA_REMINDER_CHANNEL_ID,
            },
        });

        const scheduledReminder = await getScheduledAuraReminder();
        if (!isCurrentAuraReminderSchedule(scheduledReminder)) {
            throw new Error("The AURA reminder schedule was not retained.");
        }

        try {
            await AsyncStorage.setItem(
                AURA_REMINDER_STORAGE_KEY,
                ENABLED_STORAGE_VALUE
            );
        } catch (storageError) {
            await cancelScheduledNotificationAsync(
                AURA_REMINDER_NOTIFICATION_ID
            );
            throw storageError;
        }
    } catch (error) {
        console.warn("Unable to start the AURA reminder:", error);
        throw error;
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
        console.warn("Unable to send the AURA test notification:", error);
        throw error;
    }
}

export async function stopAuraReminderNotification(): Promise<void> {
    try {
        await cancelScheduledNotificationAsync(
            AURA_REMINDER_NOTIFICATION_ID
        );
        await AsyncStorage.setItem(
            AURA_REMINDER_STORAGE_KEY,
            DISABLED_STORAGE_VALUE
        );
    } catch (error) {
        console.warn("Unable to stop the AURA reminder:", error);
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
        console.warn("Unable to read the AURA reminder status:", error);
        return false;
    }
}
