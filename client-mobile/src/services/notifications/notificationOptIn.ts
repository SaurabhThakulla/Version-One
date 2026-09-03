/**
 * Whether a device considers itself signed up for notifications.
 *
 * Pure, and separated out because the answer went wrong in a way nothing could
 * see. Two flags are written by one switch: a reminder flag for the scheduled
 * local notifications, and a push flag for the server-registered device. The
 * push flag used to be written only *after* the server accepted the token --
 * and onboarding runs before an account exists, so that call answered 401, a
 * silent catch swallowed it, and the flag was never written at all.
 *
 * The consequence was permanent rather than transient: the launch-time sync
 * consulted only the push flag, found it missing, and returned before doing
 * anything. A user who turned notifications on during onboarding could never
 * become registered, on any later launch, without toggling the switch again in
 * Settings. One device in a hundred and sixty was registered.
 */

export type NotificationOptInFlags = {
    /** `aura_push_updates_opt_in` — set when push registration is intended. */
    pushOptIn: string | null;
    /** `aura_reminder_enabled` — set when the daily reminders are scheduled. */
    reminderEnabled: string | null;
};

const ENABLED = "true";

/**
 * Whether this device should hold a registered push token.
 *
 * Either flag counts. The reminder flag is what rescues the devices stranded by
 * the bug above: they opted in, so their reminder flag is set, and only the push
 * half is missing. Reading both re-registers them on their next launch instead
 * of asking every one of those users to find the switch and toggle it twice.
 */
export function shouldRegisterPushDevice(flags: NotificationOptInFlags) {
    return flags.pushOptIn === ENABLED || flags.reminderEnabled === ENABLED;
}

/**
 * Whether the two flags disagree, so the push one needs writing back.
 *
 * Only meaningful once a token has actually been registered: writing it earlier
 * would re-create the original bug in mirror image, recording an opt-in the
 * server never accepted.
 */
export function needsPushOptInBackfill(flags: NotificationOptInFlags) {
    return flags.pushOptIn !== ENABLED && flags.reminderEnabled === ENABLED;
}
