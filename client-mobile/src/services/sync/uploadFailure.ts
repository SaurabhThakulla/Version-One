/**
 * What to do with a queued upload the server refused.
 *
 * The queue's whole purpose is that work the user did on the device is never
 * lost, so the one thing this must never get wrong is calling a temporary
 * failure permanent. It used to: every 4xx except 429 was treated as "this will
 * be rejected identically forever", the item was marked synced and deleted, and
 * nothing told the user. That bucket contained two statuses that are not
 * permanent at all --
 *
 *   401  the access token expired and the refresh did not land
 *   403  the account's paid access lapsed between recording and uploading
 *
 * -- and both are routine. A workout finished on Sunday, uploaded on Monday
 * against an expired token, was discarded and reported as synced: it vanished
 * from the pending list and had never reached the server. Worse, a failed
 * refresh clears the session, so every remaining item in that run 401'd too and
 * the entire queue went with it.
 *
 * The rule now is the other way round: an item is discarded only when the
 * server has said something specific about *this payload* that a later attempt
 * cannot change. Everything else waits. Retrying something genuinely invalid
 * costs a request per trigger; discarding something valid costs the user a
 * workout that exists nowhere else.
 */

export type UploadFailure =
    /**
     * The payload itself is unacceptable and always will be. Drop it and carry
     * on with the rest of the queue -- keeping it would block everything behind
     * it forever.
     */
    | "discard"
    /**
     * Nobody is authenticated any more. Every other item in this run would fail
     * the same way, so the run stops here rather than spending a doomed request
     * on each.
     */
    | "auth"
    /** Temporary. Leave it queued and let the backoff bring it round again. */
    | "retry";

/**
 * Statuses that describe the payload rather than the connection or the caller.
 *
 * Deliberately a list of what may be discarded rather than a range of what may
 * not: a status nobody thought about should keep the user's data, not throw it
 * away, and a whitelist is the only shape that fails in that direction.
 */
const DISCARDABLE_STATUSES = new Set([
    400, // malformed or out-of-bounds payload
    404, // the thing being written to does not exist
    409, // conflicts the callers do not handle specially
    410, // gone for good
    413, // too large to ever accept
    415, // wrong media type
    422, // failed validation
]);

/** Statuses that mean "not you, or not yet" — never the payload's fault. */
const AUTH_STATUSES = new Set([
    401, // expired or invalid token; a refresh may fix it before the next run
    403, // subscription lapsed, and may be renewed
]);

type FailureLike = {
    code?: unknown;
    response?: { status?: unknown } | null;
};

const getStatus = (error: unknown): number | null => {
    const status = (error as FailureLike)?.response?.status;
    return typeof status === "number" ? status : null;
};

/**
 * A transport failure, where the request never got an answer.
 *
 * Checked before the status, because an error carrying one of these codes has
 * no meaningful status to read.
 */
const isNetworkFailure = (error: unknown) => {
    const code = (error as FailureLike)?.code;
    return (
        code === "ERR_NETWORK" ||
        code === "ECONNABORTED" ||
        code === "ETIMEDOUT" ||
        code === "ERR_CANCELED"
    );
};

export function classifyUploadFailure(error: unknown): UploadFailure {
    if (isNetworkFailure(error)) {
        return "retry";
    }

    const status = getStatus(error);

    // No response at all: the request never reached anyone who could judge it.
    if (status === null) {
        return "retry";
    }

    if (AUTH_STATUSES.has(status)) {
        return "auth";
    }

    if (DISCARDABLE_STATUSES.has(status)) {
        return "discard";
    }

    // 429 and every 5xx land here, as does anything unrecognised.
    return "retry";
}

/** Whether this failure means the queued item should be thrown away. */
export function shouldDiscardUpload(error: unknown) {
    return classifyUploadFailure(error) === "discard";
}

/**
 * Whether the rest of this sync run is pointless.
 *
 * True for the two failures that are about the caller rather than the item: a
 * dead session and a lapsed subscription both fail every remaining upload
 * identically, and a transport failure means there is no connection to spend on
 * them either.
 */
export function shouldAbortRun(error: unknown) {
    return classifyUploadFailure(error) !== "discard";
}
