import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";

import {
    appendSamples,
    createRecording,
    deleteRecording,
    getActiveRecording,
    getAnyActiveRecording,
    getLastSequence,
    getSampleCount,
    getSamples,
    setBackgroundTracking,
    setRecordingStatus,
    type StoredRecording,
    type StoredSample,
} from "../../db/activityRecording";
import {
    useActivityRecordingStore,
    type ActivityRecordingState,
} from "../../store/activityRecordingStore";
import { getLocalOnboardingPlan } from "../../store/onboardingPlanStore";
import { isExpoGo } from "../../utils/runtimeEnvironment";
import { clearCachedLocation } from "./locationPermissions";
import {
    computeElevation,
    computeSplits,
    encodePolyline,
    estimateActivityCalories,
    getRouteBounds,
    simplifyRouteToBudget,
    type ActivityType,
    type GeoPoint,
    type RouteSample,
} from "./activityMath";
import {
    acceptSample,
    createRecordingState,
    getGpsQuality,
    type RecordingState,
    type RecordingTotals,
} from "./gpsFilter";

export const ACTIVITY_LOCATION_TASK = "aurax-activity-location";

/**
 * Flush thresholds for the sample buffer.
 *
 * Every accepted fix is *not* written straight to SQLite: at roughly one fix a
 * second that is thousands of individual transactions over a long ride, which
 * costs both write amplification and battery. Buffering to whichever of these
 * comes first bounds the loss on a crash to a handful of seconds of route.
 */
const FLUSH_EVERY_SAMPLES = 10;
const FLUSH_EVERY_MS = 15_000;

/** Route points held for the live map. Simplified for render, never for storage. */
const LIVE_ROUTE_RENDER_BUDGET = 600;

type RecorderRuntime = {
    recordingId: string;
    userId: string;
    type: ActivityType;
    filterState: RecordingState;
    pendingSamples: StoredSample[];
    nextSeq: number;
    lastFlushMs: number;
    segments: GeoPoint[][];
    /** Set while paused so incoming fixes are dropped rather than recorded. */
    paused: boolean;
    usingBackgroundTask: boolean;
};

let runtime: RecorderRuntime | null = null;
let foregroundSubscription: Location.LocationSubscription | null = null;
let flushTimer: ReturnType<typeof setInterval> | null = null;

/**
 * When the recorder last heard anything from the OS, accepted or not.
 *
 * The one signal that separates "recording" from "registered a task that is no
 * longer running". Android OEMs kill a foreground service under battery
 * optimisation, and battery saver restricts background location to the
 * foreground, and neither reports an error: the task simply stops delivering
 * and the route stops growing while the screen still says it is recording.
 */
let lastFixAtMs = 0;
let stallTimer: ReturnType<typeof setInterval> | null = null;

/* -------------------- BACKGROUND TASK -------------------- */

/**
 * Defined at module scope, which is a requirement: the OS can relaunch the app
 * headless to deliver a batch of locations, and the task must already exist by
 * the time the JS bundle finishes evaluating.
 */
TaskManager.defineTask(ACTIVITY_LOCATION_TASK, async ({ data, error }) => {
    if (error) {
        return;
    }

    const locations = (data as { locations?: Location.LocationObject[] } | undefined)
        ?.locations;
    if (!locations || locations.length === 0) {
        return;
    }

    try {
        await ingestLocations(locations);
    } catch {
        // A failed batch must not take the location task down with it; the next
        // batch retries against the same stored recording.
    }
});

/* -------------------- INGEST -------------------- */

function toRouteSample(location: Location.LocationObject): RouteSample {
    return {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        timestamp: location.timestamp,
        accuracy: location.coords.accuracy ?? null,
        altitude: location.coords.altitude ?? null,
        speed: location.coords.speed ?? null,
    };
}

/**
 * Rebuilds the in-memory runtime from SQLite.
 *
 * Needed when the OS relaunched the app to deliver locations: the module state
 * is gone but the recording is not, so the filter has to be re-seeded from the
 * stored totals and the last accepted fix before the batch can be applied.
 */
async function restoreRuntime(recording: StoredRecording): Promise<RecorderRuntime> {
    const samples = await getSamples(recording.recordingId);
    const filterState = createRecordingState(recording.type);
    const lastSample = samples[samples.length - 1];

    return {
        recordingId: recording.recordingId,
        userId: recording.userId,
        type: recording.type,
        filterState: {
            ...filterState,
            lastAccepted: lastSample ?? null,
            totals: {
                ...filterState.totals,
                distanceMeters: recording.distanceMeters,
                movingSeconds: recording.movingSeconds,
                maxSpeed: recording.maxSpeed,
                rejected: recording.rejected,
                gaps: recording.gapCount,
            },
        },
        pendingSamples: [],
        nextSeq: (await getLastSequence(recording.recordingId)) + 1,
        lastFlushMs: Date.now(),
        segments: buildSegments(samples),
        paused: recording.status === "paused",
        usingBackgroundTask: recording.backgroundTracking,
    };
}

function buildSegments(samples: readonly StoredSample[]): GeoPoint[][] {
    const segments: GeoPoint[][] = [];

    for (const sample of samples) {
        const point = { latitude: sample.latitude, longitude: sample.longitude };
        const current = segments[sample.segment];
        if (current) {
            current.push(point);
        } else {
            segments[sample.segment] = [point];
        }
    }

    return segments.filter(Boolean);
}

async function ingestLocations(locations: Location.LocationObject[]): Promise<void> {
    if (!runtime) {
        const recording = await getAnyActiveRecording();
        if (!recording) {
            return;
        }
        runtime = await restoreRuntime(recording);
    }

    // Fixes that arrive while paused are discarded rather than stored: the user
    // asked the recording to stop, and a paused stretch is not part of the
    // route they travelled.
    if (runtime.paused) {
        return;
    }

    lastFixAtMs = Date.now();

    let accepted = false;
    // Tracked from every fix the OS hands over, not only the ones good enough
    // to record. Indoors and in cities most fixes are rejected for accuracy,
    // and reporting only the accepted ones left the screen saying "Finding GPS"
    // forever with no way to tell a weak signal from a dead one.
    let seenAccuracy: number | null = null;
    let seenPoint: GeoPoint | null = null;

    for (const location of locations) {
        const sample = toRouteSample(location);
        const result = acceptSample(runtime.filterState, sample);
        runtime.filterState = result.state;

        seenAccuracy = sample.accuracy;
        seenPoint = { latitude: sample.latitude, longitude: sample.longitude };

        if (!result.accepted) {
            continue;
        }

        accepted = true;

        if (result.startsNewSegment || runtime.segments.length === 0) {
            runtime.segments.push([]);
        }

        const segmentIndex = runtime.segments.length - 1;
        runtime.segments[segmentIndex]!.push({
            latitude: sample.latitude,
            longitude: sample.longitude,
        });

        runtime.pendingSamples.push({
            ...sample,
            seq: runtime.nextSeq,
            segment: segmentIndex,
        });
        runtime.nextSeq += 1;
    }

    const shouldFlush =
        runtime.pendingSamples.length >= FLUSH_EVERY_SAMPLES ||
        Date.now() - runtime.lastFlushMs >= FLUSH_EVERY_MS;

    if (shouldFlush) {
        await flushPending();
    }

    // Published whenever anything arrived, so a stream of rejected fixes still
    // moves the quality label off "Finding GPS" and puts the user on the map.
    if (accepted || seenPoint) {
        publishSnapshot({ lastAccuracy: seenAccuracy, lastSeenPoint: seenPoint });
    }
}

async function flushPending(): Promise<void> {
    if (!runtime) {
        return;
    }

    const batch = runtime.pendingSamples;
    runtime.pendingSamples = [];
    runtime.lastFlushMs = Date.now();

    try {
        await appendSamples(runtime.recordingId, batch, runtime.filterState.totals);
    } catch {
        // Put the batch back so the next flush retries it rather than losing
        // that stretch of route to a transient SQLite failure.
        if (runtime) {
            runtime.pendingSamples = [...batch, ...runtime.pendingSamples];
        }
    }
}

function publishSnapshot(
    overrides: {
        lastAccuracy?: number | null;
        lastSeenPoint?: GeoPoint | null;
    } = {}
): void {
    if (!runtime) {
        return;
    }

    const store = useActivityRecordingStore.getState();
    const lastSegment = runtime.segments[runtime.segments.length - 1];
    const lastPoint = lastSegment?.[lastSegment.length - 1] ?? null;
    const accuracy =
        overrides.lastAccuracy !== undefined
            ? overrides.lastAccuracy
            : store.lastAccuracy;
    const seenPoint =
        overrides.lastSeenPoint !== undefined && overrides.lastSeenPoint !== null
            ? overrides.lastSeenPoint
            : lastPoint ?? store.lastSeenPoint;

    store.replace({
        totals: { ...runtime.filterState.totals },
        // A fresh array identity each publish so subscribers re-render; the
        // inner segment arrays are shared, which is what keeps this cheap.
        segments: [...runtime.segments],
        lastPoint,
        lastSeenPoint: seenPoint,
        lastAccuracy: accuracy,
        gpsQuality: getGpsQuality(accuracy),
        hasFix: Boolean(lastPoint),
        hasSignal: Boolean(seenPoint) || store.hasSignal,
        sampleCount: runtime.nextSeq,
        // Anything arriving at all clears the stall warning, including a fix
        // too coarse to record: the pipeline is alive either way, and telling
        // the user tracking has stopped while it has not is its own bug.
        trackingStalled: false,
    });
}

/* -------------------- LOCATION SUBSCRIPTIONS -------------------- */

function getLocationOptions(type: ActivityType): Location.LocationOptions {
    return {
        accuracy: Location.Accuracy.BestForNavigation,
        // A cyclist covers ground faster, so a slightly longer distance filter
        // gives the same route detail for fewer wake-ups.
        distanceInterval: type === "ride" ? 10 : 5,
        timeInterval: 1000,
    };
}

async function startBackgroundUpdates(type: ActivityType): Promise<boolean> {
    // Expo Go registers the task happily and then never runs it, which looks
    // exactly like a working background subscription from here.
    if (isExpoGo) {
        return false;
    }

    try {
        const alreadyRunning = await Location.hasStartedLocationUpdatesAsync(
            ACTIVITY_LOCATION_TASK
        ).catch(() => false);

        if (alreadyRunning) {
            return true;
        }

        await Location.startLocationUpdatesAsync(ACTIVITY_LOCATION_TASK, {
            ...getLocationOptions(type),
            // Batches deliveries while the app is backgrounded so the OS can
            // wake it every few seconds instead of every fix.
            deferredUpdatesInterval: 5000,
            deferredUpdatesDistance: 25,
            pausesUpdatesAutomatically: false,
            activityType:
                type === "run"
                    ? Location.ActivityType.Fitness
                    : Location.ActivityType.OtherNavigation,
            showsBackgroundLocationIndicator: true,
            foregroundService: {
                notificationTitle:
                    type === "run" ? "Aurax is tracking your run" : "Aurax is tracking your ride",
                notificationBody: "Tap to return to your activity.",
                notificationColor: "#1D4ED8",
                killServiceOnDestroy: false,
            },
        });

        return true;
    } catch {
        return false;
    }
}

async function stopBackgroundUpdates(): Promise<void> {
    try {
        const running = await Location.hasStartedLocationUpdatesAsync(
            ACTIVITY_LOCATION_TASK
        ).catch(() => false);

        if (running) {
            await Location.stopLocationUpdatesAsync(ACTIVITY_LOCATION_TASK);
        }
    } catch {
        // Already stopped, or the task was never registered on this platform.
    }
}

/**
 * How long the background task gets to deliver its first fix before the
 * foreground watch is started alongside it.
 *
 * The task can register successfully and then never fire: Expo Go cannot run it
 * at all, and several Android OEMs kill it under battery optimisation. Neither
 * case reports an error, so silence is the only signal there is -- and without
 * this the screen sat on "Waiting for a GPS fix" for the whole activity while
 * the chip was working perfectly.
 */
const BACKGROUND_TASK_GRACE_MS = 8000;

let backgroundWatchdog: ReturnType<typeof setTimeout> | null = null;

function stopBackgroundWatchdog(): void {
    if (backgroundWatchdog) {
        clearTimeout(backgroundWatchdog);
        backgroundWatchdog = null;
    }
}

/**
 * Starts the foreground watch as well if the background task has produced
 * nothing by the time the grace period is up.
 *
 * Runs *alongside* the task rather than replacing it -- if the task is merely
 * slow, tearing it down would lose background recording for the rest of the
 * activity. Duplicate fixes from the two sources are dropped by the filter's
 * stale-timestamp rule.
 */
function startBackgroundWatchdog(type: ActivityType): void {
    stopBackgroundWatchdog();

    backgroundWatchdog = setTimeout(() => {
        backgroundWatchdog = null;

        if (!runtime || foregroundSubscription) {
            return;
        }

        if (useActivityRecordingStore.getState().hasSignal) {
            return;
        }

        void startForegroundWatch(type);
    }, BACKGROUND_TASK_GRACE_MS);
}

async function startForegroundWatch(type: ActivityType): Promise<boolean> {
    await stopForegroundWatch();

    try {
        foregroundSubscription = await Location.watchPositionAsync(
            getLocationOptions(type),
            (location) => {
                void ingestLocations([location]);
            }
        );
        return true;
    } catch {
        return false;
    }
}

async function stopForegroundWatch(): Promise<void> {
    foregroundSubscription?.remove();
    foregroundSubscription = null;
}

/**
 * Silence longer than this, while recording, means location updates have
 * stopped arriving.
 *
 * Generously above any normal quiet stretch: standing still with a 10 m
 * distance filter produces no fixes at all, and a deferred background batch
 * arrives every few seconds at most. Ninety seconds of nothing is not a rider
 * waiting at a light, it is a subscription that is no longer running.
 */
const STALL_AFTER_MS = 90_000;
const STALL_CHECK_INTERVAL_MS = 15_000;

/**
 * Watches for location updates drying up part-way through an activity.
 *
 * The start-up watchdog only covers the first few seconds, which misses the
 * case that actually loses people their route: a background task that ran fine
 * for twenty minutes and was then killed by the OS. Re-arming the foreground
 * watch recovers the stretch the user is present for, and the flag lets the
 * screen say so rather than drawing a straight line to wherever they end up.
 */
function startStallMonitor(): void {
    stopStallMonitor();
    lastFixAtMs = Date.now();

    stallTimer = setInterval(() => {
        if (!runtime || runtime.paused) {
            return;
        }

        if (Date.now() - lastFixAtMs < STALL_AFTER_MS) {
            return;
        }

        // Harmless when it is already running, and the filter drops the
        // duplicate fixes if both sources come back at once.
        if (!foregroundSubscription) {
            void startForegroundWatch(runtime.type);
        }

        useActivityRecordingStore.getState().replace({ trackingStalled: true });
    }, STALL_CHECK_INTERVAL_MS);
}

function stopStallMonitor(): void {
    if (stallTimer) {
        clearInterval(stallTimer);
        stallTimer = null;
    }
}

function startFlushTimer(): void {
    stopFlushTimer();
    // A backstop for the sparse case: standing still produces few accepted
    // fixes, so the count-based flush alone could leave a stretch unwritten.
    flushTimer = setInterval(() => {
        void flushPending();
    }, FLUSH_EVERY_MS);
}

function stopFlushTimer(): void {
    if (flushTimer) {
        clearInterval(flushTimer);
        flushTimer = null;
    }
}

/* -------------------- PUBLIC API -------------------- */

export type StartRecordingResult =
    | { ok: true; backgroundTracking: boolean }
    | { ok: false; reason: "no_location_updates" };

export async function startRecording(input: {
    userId: string;
    type: ActivityType;
    /** Whether the background permission was granted before starting. */
    allowBackground: boolean;
}): Promise<StartRecordingResult> {
    await stopEverything();

    const startedAt = new Date().toISOString();

    // The recording row and the in-memory runtime are established *before* any
    // location updates begin. The other order leaves a window in which the first
    // fix arrives, finds no runtime, and rebuilds one from whatever recording
    // happens to be in the database -- which during a restart is the previous
    // activity, not this one.
    const recording = await createRecording({
        userId: input.userId,
        type: input.type,
        startedAt,
        backgroundTracking: false,
    });

    runtime = {
        recordingId: recording.recordingId,
        userId: input.userId,
        type: input.type,
        filterState: createRecordingState(input.type),
        pendingSamples: [],
        nextSeq: 0,
        lastFlushMs: Date.now(),
        segments: [],
        paused: false,
        usingBackgroundTask: false,
    };

    const backgroundStarted = input.allowBackground
        ? await startBackgroundUpdates(input.type)
        : false;
    const foregroundStarted = backgroundStarted
        ? true
        : await startForegroundWatch(input.type);

    if (!backgroundStarted && !foregroundStarted) {
        // Nothing will ever be recorded into it, so the row does not survive.
        await deleteRecording(recording.recordingId);
        runtime = null;
        return { ok: false, reason: "no_location_updates" };
    }

    runtime.usingBackgroundTask = backgroundStarted;
    if (backgroundStarted) {
        await setBackgroundTracking(recording.recordingId, true);
        startBackgroundWatchdog(input.type);
    }

    startFlushTimer();
    startStallMonitor();

    useActivityRecordingStore.getState().replace({
        status: "recording",
        recordingId: recording.recordingId,
        userId: input.userId,
        type: input.type,
        startedAtMs: Date.parse(startedAt),
        pausedTotalMs: 0,
        pausedAtMs: null,
        totals: { ...runtime.filterState.totals },
        segments: [],
        lastPoint: null,
        lastAccuracy: null,
        gpsQuality: "unknown",
        hasFix: false,
        sampleCount: 0,
        backgroundTracking: backgroundStarted,
        trackingStalled: false,
        error: null,
    });

    return { ok: true, backgroundTracking: backgroundStarted };
}

export async function pauseRecording(): Promise<void> {
    if (!runtime || runtime.paused) {
        return;
    }

    runtime.paused = true;
    await flushPending();

    const pausedAtMs = Date.now();
    const state = useActivityRecordingStore.getState();
    await setRecordingStatus(
        runtime.recordingId,
        "paused",
        pausedAtMs,
        state.pausedTotalMs
    );

    // The location subscription is torn down while paused rather than left
    // running and ignored: a paused activity should not be draining the battery
    // for fixes that are thrown away, and on Android it drops the ongoing
    // notification's GPS use too.
    await stopBackgroundUpdates();
    await stopForegroundWatch();
    stopBackgroundWatchdog();
    stopFlushTimer();
    stopStallMonitor();

    state.replace({ status: "paused", pausedAtMs, trackingStalled: false });
}

export async function resumeRecording(input: {
    allowBackground: boolean;
}): Promise<boolean> {
    if (!runtime || !runtime.paused) {
        return false;
    }

    const backgroundStarted = input.allowBackground
        ? await startBackgroundUpdates(runtime.type)
        : false;
    const started = backgroundStarted
        ? true
        : await startForegroundWatch(runtime.type);

    if (!started) {
        return false;
    }

    if (backgroundStarted) {
        startBackgroundWatchdog(runtime.type);
    }

    const state = useActivityRecordingStore.getState();
    const pausedTotalMs =
        state.pausedTotalMs +
        (state.pausedAtMs ? Date.now() - state.pausedAtMs : 0);

    // The next fix will be far from the last one recorded and long after it.
    // Clearing the anchor makes the gap start a new segment instead of drawing
    // a straight line across wherever the user walked while paused.
    runtime.filterState = {
        ...runtime.filterState,
        lastAccepted: null,
    };
    runtime.paused = false;
    runtime.usingBackgroundTask = backgroundStarted;

    await setRecordingStatus(runtime.recordingId, "recording", null, pausedTotalMs);
    await setBackgroundTracking(runtime.recordingId, backgroundStarted);
    startFlushTimer();
    startStallMonitor();

    state.replace({
        status: "recording",
        pausedAtMs: null,
        pausedTotalMs,
        backgroundTracking: backgroundStarted,
        trackingStalled: false,
    });

    return true;
}

export type FinishedActivityDraft = {
    recordingId: string;
    userId: string;
    type: ActivityType;
    startedAt: string;
    endedAt: string;
    elapsedSeconds: number;
    movingSeconds: number;
    distanceMeters: number;
    maxSpeed: number;
    calories: number;
    elevationGainMeters: number | null;
    elevationLossMeters: number | null;
    startCoordinate: GeoPoint | null;
    endCoordinate: GeoPoint | null;
    routePolyline: string;
    routePointCount: number;
    sampleCount: number;
    bounds: ReturnType<typeof getRouteBounds>;
    splits: ReturnType<typeof computeSplits>;
    metadata: Record<string, unknown>;
    /** Full-resolution route, for the completion screen's map preview. */
    segments: GeoPoint[][];
};

/**
 * Stops recording and assembles the finished activity.
 *
 * The recording row is left in place. It is deleted only after the caller has
 * successfully handed the activity to the upload queue, so a failure here or in
 * the queue never destroys a run the user actually did.
 */
export async function finishRecording(): Promise<FinishedActivityDraft | null> {
    // Whatever position the hub was remembering is wherever this activity
    // started, which is the one place the user is now most likely not.
    clearCachedLocation();

    const store = useActivityRecordingStore.getState();
    // Read before the status change so a pause still in progress is counted.
    const wasPaused = store.status === "paused";
    const pausedAtMs = store.pausedAtMs;
    const storedPausedTotalMs = store.pausedTotalMs;

    store.replace({ status: "finishing" });

    await flushPending();
    await stopEverything({ keepRuntime: true });

    // SQLite is the source of truth for the recording itself; the in-memory
    // runtime may have been rebuilt after a relaunch and is only consulted for
    // totals it has more recently than the last flush.
    const recording = await getAnyActiveRecording();
    const recordingId = recording?.recordingId ?? runtime?.recordingId ?? null;

    if (!recording || !recordingId) {
        store.reset();
        return null;
    }

    const samples = await getSamples(recordingId);
    const totals: RecordingTotals = runtime?.filterState.totals ?? {
        distanceMeters: recording.distanceMeters,
        movingSeconds: recording.movingSeconds,
        maxSpeed: recording.maxSpeed,
        rejected: recording.rejected,
        gaps: recording.gapCount,
    };

    const startedAt = recording.startedAt;
    const endedAtMs = Date.now();
    const pausedTotalMs =
        storedPausedTotalMs + (wasPaused && pausedAtMs ? endedAtMs - pausedAtMs : 0);
    const elapsedSeconds = Math.max(
        0,
        Math.floor((endedAtMs - Date.parse(startedAt) - pausedTotalMs) / 1000)
    );

    const segments = buildSegments(samples);
    const flatPoints = segments.flat();
    // The encoded polyline cannot express a break, so the breaks travel beside
    // it as point counts and the reader cuts the decoded line back apart. The
    // alternative -- storing the route as one line and letting the gaps show as
    // long straight runs -- draws the user a road they never rode, typically
    // straight across ground that has no road on it at all.
    const simplifiedSegments = simplifySegments(segments);
    const simplified = simplifiedSegments.flat();
    const elevation = computeElevation(samples);
    const movingSeconds = Math.round(
        // Moving time can never exceed the wall clock the activity ran for.
        Math.min(totals.movingSeconds, elapsedSeconds)
    );
    const distanceMeters = Math.round(totals.distanceMeters * 100) / 100;

    const weightKg = await readBodyWeightKg();

    return {
        recordingId,
        userId: recording.userId,
        type: recording.type,
        startedAt,
        endedAt: new Date(endedAtMs).toISOString(),
        elapsedSeconds,
        movingSeconds,
        distanceMeters,
        maxSpeed: Math.round(totals.maxSpeed * 1000) / 1000,
        calories: estimateActivityCalories({
            type: recording.type,
            distanceMeters,
            movingSeconds,
            weightKg,
        }),
        elevationGainMeters: elevation?.gainMeters ?? null,
        elevationLossMeters: elevation?.lossMeters ?? null,
        startCoordinate: flatPoints[0] ?? null,
        endCoordinate: flatPoints[flatPoints.length - 1] ?? null,
        routePolyline: encodePolyline(simplified),
        routePointCount: simplified.length,
        sampleCount: samples.length,
        bounds: getRouteBounds(flatPoints),
        splits: computeSplits(samples),
        metadata: {
            platform: Platform.OS,
            backgroundTracking: recording.backgroundTracking,
            rejectedFixes: totals.rejected,
            recordingGaps: totals.gaps,
            // How to cut `routePolyline` back into the segments it was built
            // from. One entry per segment, summing to `routePointCount`.
            routeSegmentLengths: simplifiedSegments.map((segment) => segment.length),
        },
        segments,
    };
}

/** Clears the local recording once its activity is safely queued for upload. */
export async function clearFinishedRecording(recordingId: string): Promise<void> {
    await deleteRecording(recordingId);
    runtime = null;
    useActivityRecordingStore.getState().reset();
}

/** Abandons an activity without saving it. */
export async function discardRecording(): Promise<void> {
    const recordingId = runtime?.recordingId ?? useActivityRecordingStore.getState().recordingId;
    await stopEverything();

    if (recordingId) {
        await deleteRecording(recordingId);
    }

    useActivityRecordingStore.getState().reset();
}

async function stopEverything(options: { keepRuntime?: boolean } = {}): Promise<void> {
    stopFlushTimer();
    stopStallMonitor();
    stopBackgroundWatchdog();
    await stopForegroundWatch();
    await stopBackgroundUpdates();

    if (!options.keepRuntime) {
        runtime = null;
    }
}

/**
 * Re-attaches to a recording that outlived the JS context.
 *
 * Called on app launch and whenever the app returns to the foreground. Returns
 * the restored state so the caller can offer to resume, or null when there is
 * nothing in progress.
 */
export async function restoreRecording(
    userId: string
): Promise<ActivityRecordingState | null> {
    const recording = await getActiveRecording(userId);
    if (!recording) {
        // Nothing stored: make sure no orphaned location task is still running
        // and burning battery for a run nobody is watching.
        await stopBackgroundUpdates();
        useActivityRecordingStore.getState().reset();
        return null;
    }

    // Rebuilding the runtime reads the route back from SQLite, which would
    // discard anything still sitting in the write buffer. When this process is
    // already the one recording -- the common case, returning to the foreground
    // -- the live runtime is the more complete of the two, so it is flushed and
    // kept rather than replaced.
    if (runtime?.recordingId === recording.recordingId) {
        await flushPending();
    } else {
        runtime = await restoreRuntime(recording);
    }

    const sampleCount = await getSampleCount(recording.recordingId);
    const lastSegment = runtime.segments[runtime.segments.length - 1];
    const lastPoint = lastSegment?.[lastSegment.length - 1] ?? null;

    // A recording that was running when the app died should still be running
    // now. Restarting is a no-op when the OS kept the task alive.
    if (recording.status === "recording") {
        const backgroundStarted = recording.backgroundTracking
            ? await startBackgroundUpdates(recording.type)
            : false;
        if (!backgroundStarted) {
            await startForegroundWatch(recording.type);
        }
        startFlushTimer();
        startStallMonitor();
    }

    const restored: Partial<ActivityRecordingState> = {
        status: recording.status,
        recordingId: recording.recordingId,
        userId: recording.userId,
        type: recording.type,
        startedAtMs: Date.parse(recording.startedAt),
        pausedTotalMs: recording.pausedTotalMs,
        pausedAtMs: recording.pausedAtMs,
        totals: runtime.filterState.totals,
        segments: [...runtime.segments],
        lastPoint,
        hasFix: Boolean(lastPoint),
        sampleCount,
        backgroundTracking: recording.backgroundTracking,
        trackingStalled: false,
        error: null,
    };

    useActivityRecordingStore.getState().replace(restored);
    return useActivityRecordingStore.getState();
}

/**
 * Total points a stored route may carry. Matches `simplifyRouteToBudget`'s own
 * default, which this replaces for multi-segment routes.
 */
const STORED_ROUTE_POINT_BUDGET = 800;

/**
 * Simplifies each segment on its own, sharing the point budget between them.
 *
 * Simplifying the flattened route instead would let Douglas-Peucker move points
 * across a break -- and a break is the one place in the route where the line
 * between two points means nothing, so it is the one place the algorithm must
 * not be allowed to reason about.
 */
function simplifySegments(segments: readonly GeoPoint[][]): GeoPoint[][] {
    const total = segments.reduce((sum, segment) => sum + segment.length, 0);

    if (total === 0) {
        return [];
    }

    if (total <= STORED_ROUTE_POINT_BUDGET) {
        return segments.map((segment) => [...segment]);
    }

    return segments.map((segment) =>
        simplifyRouteToBudget(
            segment,
            Math.max(
                2,
                Math.round((segment.length / total) * STORED_ROUTE_POINT_BUDGET)
            )
        )
    );
}

/** Simplified copy of the live route, cheap enough to re-render every second. */
export function getRenderableSegments(segments: GeoPoint[][]): GeoPoint[][] {
    const total = segments.reduce((sum, segment) => sum + segment.length, 0);
    if (total <= LIVE_ROUTE_RENDER_BUDGET) {
        return segments;
    }

    const perSegmentBudget = Math.max(
        2,
        Math.floor(LIVE_ROUTE_RENDER_BUDGET / Math.max(1, segments.length))
    );

    return segments.map((segment) =>
        simplifyRouteToBudget(segment, perSegmentBudget, 6)
    );
}

async function readBodyWeightKg(): Promise<number | null> {
    try {
        const plan = await getLocalOnboardingPlan();
        return plan?.weightKg ?? null;
    } catch {
        // No stored plan, or unreadable storage. The calorie estimate falls back
        // to a population default and is labelled an estimate either way.
        return null;
    }
}

