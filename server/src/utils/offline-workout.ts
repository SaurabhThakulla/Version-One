/**
 * How far back a client may date a workout it finished offline.
 *
 * Long enough to cover a trip with no signal, short enough that a device with a
 * wrong clock -- or a user who set one deliberately -- cannot backfill a streak
 * across a month it never earned.
 */
export const MAX_OFFLINE_BACKDATE_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * The start time to record for a workout, given what the client claims.
 *
 * A workout finished with no connection is only started on the server when its
 * upload runs, which can be days later -- and the activity date, the streak and
 * the daily summary are all derived from the session's start. Taking the client
 * at its word is what makes an offline workout count for the day it happened
 * rather than the day it synced.
 *
 * The claim is clamped rather than trusted: forward to now, because a workout
 * cannot have started in the future, and back to the window above. Anything
 * unparseable falls back to now. This is the one place a client's clock is
 * allowed to influence a reward, so it is also the only place that has to be
 * careful about it.
 */
export const resolveOfflineStartedAt = (
    claimed: string | undefined | null,
    now: Date
): Date => {
    if (!claimed) {
        return now;
    }

    const parsed = new Date(claimed);
    if (Number.isNaN(parsed.getTime())) {
        return now;
    }

    if (parsed.getTime() > now.getTime()) {
        return now;
    }

    const earliest = now.getTime() - MAX_OFFLINE_BACKDATE_MS;
    return parsed.getTime() < earliest ? new Date(earliest) : parsed;
};

/**
 * How long a workout session may sit `active` before it is closed out.
 *
 * Sessions are opened on the server when a finished workout uploads, so an
 * `active` one that is hours old is not a workout in progress -- it is a finish
 * that never landed. Six hours is far longer than any real session while still
 * being short enough that the debris does not accumulate for weeks.
 */
export const STALE_SESSION_AFTER_MS = 6 * 60 * 60 * 1000;

/** Whether a session started at `startedAt` has outlived the window above. */
export const isWorkoutSessionStale = (startedAt: Date, now: Date) =>
    now.getTime() - startedAt.getTime() >= STALE_SESSION_AFTER_MS;

/** The cutoff to compare `started_at` against when reaping in SQL. */
export const getStaleSessionCutoff = (now: Date) =>
    new Date(now.getTime() - STALE_SESSION_AFTER_MS);
