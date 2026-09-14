/**
 * How long to wait before retrying a failed upload.
 *
 * The first retry is immediate: much the commonest failure is a connection that
 * had just come back and was not quite up yet, and making that case wait would
 * be a delay for nothing. After that the gaps widen, so a server that is
 * genuinely down is not asked again by every phone holding a queued workout on
 * every app resume. The final value repeats for further attempts rather than
 * growing without bound -- a queue that stops retrying is one that silently
 * drops the user's workout.
 */
export const RETRY_BACKOFF_SECONDS = [0, 2, 5, 15, 30, 60, 300] as const;

/** Seconds to wait after `attemptCount` failures. */
export function getRetryDelaySeconds(attemptCount: number) {
    const index = Math.min(
        Math.max(Math.floor(attemptCount), 0),
        RETRY_BACKOFF_SECONDS.length - 1
    );
    return RETRY_BACKOFF_SECONDS[index] ?? RETRY_BACKOFF_SECONDS[RETRY_BACKOFF_SECONDS.length - 1]!;
}

/** When an item that has just failed for the Nth time may next be attempted. */
export function getNextAttemptAt(attemptCount: number, now: Date) {
    return new Date(now.getTime() + getRetryDelaySeconds(attemptCount) * 1000);
}

/**
 * Whether a queued item is allowed to be uploaded now.
 *
 * An item that has never been attempted has no `nextAttemptAt` and is always
 * due. An unparseable one is treated as due rather than stuck forever: the
 * upload is idempotent, so an extra attempt costs a request, while never
 * retrying costs the user their workout.
 */
export function isAttemptDue(nextAttemptAt: string | null, now: Date) {
    if (!nextAttemptAt) {
        return true;
    }

    const due = new Date(nextAttemptAt);
    if (Number.isNaN(due.getTime())) {
        return true;
    }

    return due.getTime() <= now.getTime();
}
