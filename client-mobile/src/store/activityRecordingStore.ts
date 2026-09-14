import { create } from "zustand";

import type { ActivityType, GeoPoint } from "../services/activity/activityMath";
import type { GpsQuality, RecordingTotals } from "../services/activity/gpsFilter";
import { createEmptyTotals } from "../services/activity/gpsFilter";

/**
 * Live state of the activity currently being recorded.
 *
 * The authoritative copy lives in SQLite (see `db/activityRecording.ts`); this
 * is the render-facing mirror, updated by the recorder as fixes arrive. Kept in
 * a store rather than screen state so the live tracking screen, the activity
 * dashboard and the "recording" banner all read the same run without any of
 * them owning the location subscription.
 */

export type RecorderStatus = "idle" | "recording" | "paused" | "finishing";

export type ActivityRecordingState = {
    status: RecorderStatus;
    recordingId: string | null;
    userId: string | null;
    type: ActivityType;
    startedAtMs: number | null;
    /** Wall-clock milliseconds spent paused, excluding any pause in progress. */
    pausedTotalMs: number;
    pausedAtMs: number | null;
    totals: RecordingTotals;
    /** Route split into segments; a new segment starts after a recording gap. */
    segments: GeoPoint[][];
    lastPoint: GeoPoint | null;
    /**
     * The newest fix the OS delivered, whether or not it was good enough to
     * record.
     *
     * Separate from `lastPoint` on purpose: a fix too coarse to put in the route
     * is still proof the chip is working, and it is what the map centres on
     * while the signal settles. Without it a user standing indoors sees an empty
     * grey box and no way to tell a weak signal from a broken one.
     */
    lastSeenPoint: GeoPoint | null;
    /** Accuracy of `lastSeenPoint`, in metres. Drives the quality label. */
    lastAccuracy: number | null;
    gpsQuality: GpsQuality;
    /** True once at least one usable fix has been accepted into the route. */
    hasFix: boolean;
    /** True once any fix has arrived, usable or not. */
    hasSignal: boolean;
    sampleCount: number;
    backgroundTracking: boolean;
    /**
     * True when no location update has arrived for long enough that tracking
     * has almost certainly stopped -- the OS killed the background task, or
     * battery saver restricted it. Cleared by the next fix of any quality.
     */
    trackingStalled: boolean;
    /** Set when recording had to stop for a reason the user should see. */
    error: string | null;
};

type ActivityRecordingStore = ActivityRecordingState & {
    replace: (next: Partial<ActivityRecordingState>) => void;
    reset: () => void;
};

export const createIdleRecordingState = (): ActivityRecordingState => ({
    status: "idle",
    recordingId: null,
    userId: null,
    type: "run",
    startedAtMs: null,
    pausedTotalMs: 0,
    pausedAtMs: null,
    totals: createEmptyTotals(),
    segments: [],
    lastPoint: null,
    lastSeenPoint: null,
    lastAccuracy: null,
    gpsQuality: "unknown",
    hasFix: false,
    hasSignal: false,
    sampleCount: 0,
    backgroundTracking: false,
    trackingStalled: false,
    error: null,
});

export const useActivityRecordingStore = create<ActivityRecordingStore>((set) => ({
    ...createIdleRecordingState(),
    replace: (next) => set(next),
    reset: () => set(createIdleRecordingState()),
}));

/**
 * Elapsed wall-clock seconds, excluding paused time.
 *
 * Computed on read rather than stored so the clock does not need a state write
 * every second -- the screen ticks its own timer and calls this.
 */
export function getElapsedSeconds(
    state: Pick<
        ActivityRecordingState,
        "startedAtMs" | "pausedTotalMs" | "pausedAtMs" | "status"
    >,
    nowMs = Date.now()
): number {
    if (!state.startedAtMs) {
        return 0;
    }

    const pausedNow =
        state.status === "paused" && state.pausedAtMs
            ? nowMs - state.pausedAtMs
            : 0;

    return Math.max(
        0,
        Math.floor((nowMs - state.startedAtMs - state.pausedTotalMs - pausedNow) / 1000)
    );
}

export function isRecordingActive(status: RecorderStatus): boolean {
    return status === "recording" || status === "paused";
}
