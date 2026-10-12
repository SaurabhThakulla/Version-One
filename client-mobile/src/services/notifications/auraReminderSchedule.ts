/**
 * What the app reminds people about, and when.
 *
 * Kept free of runtime imports -- expo-notifications registers a handler at
 * import time -- so the schedule stays directly testable and the two rules that
 * matter are enforced rather than assumed:
 *
 *   1. at least MINIMUM_DAILY_REMINDERS fire every day;
 *   2. every reminder points at something the app actually has.
 *
 * Rule 2 is not pedantry. Hydration reminders shipped for a while against an
 * app with no water logging, so the notification asked for something the user
 * could not do anywhere on screen.
 */

/**
 * The Android channel the reminders are delivered on.
 *
 * Versioned because Android channels are immutable once created: importance,
 * sound and vibration belong to the user from that point on, and
 * `setNotificationChannelAsync` silently does nothing to an existing channel.
 * Shipping corrected settings therefore means shipping a new id.
 */
export const AURA_REMINDER_CHANNEL_ID = "aura-reminders-v3";

/** Superseded channels, deleted so Android settings stops listing them. */
export const RETIRED_AURA_CHANNEL_IDS = [
    "aura-reminders",
    // Created silent: no sound, no vibration, no badge.
    "aura-reminders-v2",
] as const;

/**
 * How a reminder announces itself.
 *
 * Held here, and asserted, because all three of these were previously off at
 * once -- the channel had no sound and no vibration, and the notification
 * content muted iOS on top of that. The reminders fired correctly and on time,
 * and nobody could tell, which is indistinguishable from them being broken.
 */
export const AURA_REMINDER_ALERT = {
    channelSound: "default",
    enableVibrate: true,
    showBadge: true,
    contentSound: true,
} as const;

export const AURA_DAILY_RESET_NOTIFICATION_ID = "aura-daily-reset-reminder";
export const AURA_MORNING_NOTIFICATION_ID = "aura-morning-reminder";
export const AURA_MIDDAY_NOTIFICATION_ID = "aura-midday-reminder";
export const AURA_MOVE_NOTIFICATION_ID = "aura-move-reminder";

/**
 * Reminders this app no longer sends. Retained only so the cleanup path can
 * clear them from installs that still have them queued -- an uninstalled
 * feature's notification outlives the code that scheduled it.
 */
export const RETIRED_AURA_NOTIFICATION_IDS = [
    // The original repeating three-hour check-in.
    "aura-reminder-notification",
    // Water logging does not exist in this app.
    "aura-hydration-reminder",
] as const;

/** Randomly-timed extras, replaced by the fixed set below. */
export const AURA_DAILY_RANDOM_NOTIFICATION_PREFIX = "aura-daily-random-reminder-";

/** The floor this schedule is held to, so thinning it out fails a test. */
export const MINIMUM_DAILY_REMINDERS = 4;

export type DailyAuraReminder = {
    identifier: string;
    hour: number;
    minute: number;
    title: string;
    body: string;
};

/**
 * Fixed-time daily reminders across waking hours. Each is scheduled with a
 * DAILY trigger so it fires once a day at the given local time without the
 * drift a repeating TIME_INTERVAL causes.
 */
export const DAILY_AURA_REMINDERS: DailyAuraReminder[] = [
    {
        identifier: AURA_MORNING_NOTIFICATION_ID,
        hour: 8,
        minute: 0,
        title: "Good morning ☀️",
        body: "Kick off your day — log your breakfast to stay on track.",
    },
    {
        identifier: AURA_MIDDAY_NOTIFICATION_ID,
        hour: 12,
        minute: 30,
        title: "Lunch check-in 🍽️",
        body: "Add your lunch to the diary while it's fresh.",
    },
    {
        identifier: AURA_MOVE_NOTIFICATION_ID,
        hour: 17,
        minute: 30,
        title: "Time to train 💪",
        body: "Get today's workout in — even a short session keeps your streak going.",
    },
    {
        identifier: AURA_DAILY_RESET_NOTIFICATION_ID,
        hour: 19,
        minute: 0,
        title: "Evening check-in 🌙",
        body: "Wrap up your day — log your meals and workout.",
    },
];

/**
 * Features this app does not have. Reminder copy is checked against these so a
 * retired or never-built feature cannot creep back into a notification.
 */
export const OFF_APP_REMINDER_TERMS = [
    "water",
    "hydrate",
    "hydration",
    "drink",
    "sleep",
    "meditat",
    // Steps, runs and rides were removed from the app.
    "step",
    "walk",
] as const;

export const findOffAppReminderTerms = (text: string) =>
    OFF_APP_REMINDER_TERMS.filter((term) =>
        text.toLowerCase().includes(term)
    );
