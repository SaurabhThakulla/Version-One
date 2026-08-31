// Imported with an explicit extension so the `.mjs` unit tests, which run this
// file directly through Node's type stripping, can resolve it. Node's ESM
// resolver does not guess extensions; Metro resolves the exact path happily.
import {
    haversineMeters,
    type ActivityType,
    type RouteSample,
} from "./activityMath.ts";

/**
 * Decides which GPS fixes are real and accumulates the totals that come from
 * them.
 *
 * Consumer GPS lies in specific, well-known ways: it emits (0, 0) before it has
 * a fix, it reports a position hundreds of metres away when the signal bounces
 * off a building, and it wanders several metres per second while the phone sits
 * perfectly still on a table. Every rule below rejects one of those, and the
 * rejections are counted rather than hidden so the UI can tell the user their
 * signal is poor instead of quietly drawing them a wrong route.
 *
 * Written as a pure reducer: no timers, no location subscription, no storage.
 * That is what makes the interesting cases -- a tunnel, a paused activity, a
 * teleport -- testable without a phone.
 */

/** Fixes worse than this are not accurate enough to place a point. */
export const MAX_USABLE_ACCURACY_METERS = 50;

/**
 * Below this the displacement is indistinguishable from noise, so it is not
 * added to the distance. Without it, a phone resting at a traffic light adds a
 * hundred metres to the run.
 */
export const MIN_MOVEMENT_METERS = 3;

/** Speed floors below which time is not counted as "moving", in m/s. */
const MOVING_SPEED_FLOOR: Record<ActivityType, number> = {
    run: 0.5,
    ride: 1,
};

/**
 * Hard speed ceilings between two consecutive fixes, in m/s. Set well above any
 * human performance so they only catch signal bounce and spoofing: 12.5 m/s is
 * a 1:20 /km run, 30 m/s is 108 km/h on a bike.
 */
const MAX_PLAUSIBLE_SPEED: Record<ActivityType, number> = {
    run: 12.5,
    ride: 30,
};

/**
 * A gap this long means the app was backgrounded, killed, or lost signal
 * entirely. The straight line across it is not a route the user took, so the
 * distance is not credited and the polyline records a break.
 */
export const MAX_SEGMENT_GAP_SECONDS = 60;

export type RejectionReason =
    | "invalid_coordinate"
    | "null_island"
    | "poor_accuracy"
    | "stale_timestamp"
    | "implausible_speed";

export type RecordingTotals = {
    distanceMeters: number;
    movingSeconds: number;
    maxSpeed: number;
    /** Fixes that were discarded, by reason. Surfaced as a GPS-quality hint. */
    rejected: Record<RejectionReason, number>;
    /** Segments dropped because the recording gap was too long to bridge. */
    gaps: number;
};

export type RecordingState = {
    type: ActivityType;
    lastAccepted: RouteSample | null;
    totals: RecordingTotals;
};

export type AcceptResult =
    | { accepted: true; state: RecordingState; sample: RouteSample; startsNewSegment: boolean }
    | { accepted: false; state: RecordingState; reason: RejectionReason };

export function createRecordingState(type: ActivityType): RecordingState {
    return {
        type,
        lastAccepted: null,
        totals: createEmptyTotals(),
    };
}

export function createEmptyTotals(): RecordingTotals {
    return {
        distanceMeters: 0,
        movingSeconds: 0,
        maxSpeed: 0,
        rejected: {
            invalid_coordinate: 0,
            null_island: 0,
            poor_accuracy: 0,
            stale_timestamp: 0,
            implausible_speed: 0,
        },
        gaps: 0,
    };
}

function reject(state: RecordingState, reason: RejectionReason): AcceptResult {
    return {
        accepted: false,
        reason,
        state: {
            ...state,
            totals: {
                ...state.totals,
                rejected: {
                    ...state.totals.rejected,
                    [reason]: state.totals.rejected[reason] + 1,
                },
            },
        },
    };
}

export function isValidCoordinate(sample: {
    latitude: number;
    longitude: number;
}): boolean {
    return (
        Number.isFinite(sample.latitude) &&
        Number.isFinite(sample.longitude) &&
        Math.abs(sample.latitude) <= 90 &&
        Math.abs(sample.longitude) <= 180
    );
}

/**
 * Applies one GPS fix.
 *
 * `startsNewSegment` is true when the fix is the first of the activity or the
 * first after a gap too long to bridge. The map draws segments separately so a
 * break in recording appears as a break in the line rather than as a straight
 * shortcut the user never travelled.
 */
export function acceptSample(
    state: RecordingState,
    sample: RouteSample
): AcceptResult {
    if (!isValidCoordinate(sample) || !Number.isFinite(sample.timestamp)) {
        return reject(state, "invalid_coordinate");
    }

    // (0, 0) in the Gulf of Guinea is what a chip emits before it has a fix, not
    // a place any user of this app is running.
    if (Math.abs(sample.latitude) < 1e-6 && Math.abs(sample.longitude) < 1e-6) {
        return reject(state, "null_island");
    }

    if (
        sample.accuracy !== null &&
        (!Number.isFinite(sample.accuracy) ||
            sample.accuracy > MAX_USABLE_ACCURACY_METERS)
    ) {
        return reject(state, "poor_accuracy");
    }

    const previous = state.lastAccepted;

    if (!previous) {
        return {
            accepted: true,
            sample,
            startsNewSegment: true,
            state: { ...state, lastAccepted: sample },
        };
    }

    const elapsedSeconds = (sample.timestamp - previous.timestamp) / 1000;

    // Out-of-order or duplicate fixes: platforms replay these after a background
    // handoff, and integrating them would double-count the distance.
    if (elapsedSeconds <= 0) {
        return reject(state, "stale_timestamp");
    }

    const distance = haversineMeters(previous, sample);
    const speed = distance / elapsedSeconds;

    if (elapsedSeconds > MAX_SEGMENT_GAP_SECONDS) {
        // Too long to know what happened in between. Keep the fix as the start
        // of a fresh segment, but credit no distance across the gap.
        return {
            accepted: true,
            sample,
            startsNewSegment: true,
            state: {
                ...state,
                lastAccepted: sample,
                totals: { ...state.totals, gaps: state.totals.gaps + 1 },
            },
        };
    }

    if (speed > MAX_PLAUSIBLE_SPEED[state.type]) {
        return reject(state, "implausible_speed");
    }

    // Below the noise floor the phone has not moved; hold the previous anchor so
    // successive jitter cannot creep past the threshold one metre at a time.
    if (distance < MIN_MOVEMENT_METERS) {
        return {
            accepted: true,
            sample,
            startsNewSegment: false,
            state,
        };
    }

    const isMoving = speed >= MOVING_SPEED_FLOOR[state.type];

    return {
        accepted: true,
        sample,
        startsNewSegment: false,
        state: {
            ...state,
            lastAccepted: sample,
            totals: {
                ...state.totals,
                distanceMeters: state.totals.distanceMeters + distance,
                movingSeconds: isMoving
                    ? state.totals.movingSeconds + elapsedSeconds
                    : state.totals.movingSeconds,
                maxSpeed: Math.max(state.totals.maxSpeed, speed),
            },
        },
    };
}

export type GpsQuality = "good" | "fair" | "poor" | "unknown";

/** A plain-language read on the current fix, for the live tracking header. */
export function getGpsQuality(accuracy: number | null): GpsQuality {
    if (accuracy === null || !Number.isFinite(accuracy)) {
        return "unknown";
    }

    if (accuracy <= 10) return "good";
    if (accuracy <= 25) return "fair";
    return "poor";
}
