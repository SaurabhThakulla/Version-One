import AsyncStorage from "@react-native-async-storage/async-storage";
import { Pedometer } from "expo-sensors";
import { Platform } from "react-native";

import AuraStepTrackingModule, {
    type NativeStepCapabilities,
    type RawStepCounterEvent,
} from "../../../modules/step-tracking";
import { getLocalDateKey } from "../../utils/date";
import {
    hasStepReadPermission,
    isHealthConnectAvailable,
    readStepsBetween,
    requestStepReadPermission,
} from "./healthConnectSteps";
import {
    readStoredStepsForDateKey,
    writeStoredStepsForDateKey,
} from "./stepHistory";
import {
    applyAbsoluteStepTotal,
    applyRawSensorValue,
    createStepTrackingState,
    markStepSourceUnavailable,
    sanitizeStepTrackingState,
    selectStepTrackingSource,
    type StepTrackingSource,
    type StepTrackingState,
} from "./stepTrackingState";

export type HealthConnectStepStatus =
    | "not_applicable"
    | "unavailable"
    | "denied"
    | "granted";

export type StepTrackingSnapshot = {
    dateKey: string;
    steps: number;
    source: StepTrackingSource;
    backgroundTracking: boolean;
    healthConnectStatus: HealthConnectStepStatus;
    activityPermissionGranted: boolean;
    updatedAt: number;
};

export type StepRefreshOptions = {
    requestActivityPermission?: boolean;
    now?: Date;
};

type StepClock = {
    dateKey: string;
    timezoneOffsetMinutes: number;
    nowMs: number;
};

const STEP_TRACKING_STATE_PREFIX = "aura_step_tracking_state_v1_";

let operationQueue: Promise<unknown> = Promise.resolve();
const healthStatusByUser = new Map<string, HealthConnectStepStatus>();
const activityPermissionByUser = new Map<string, boolean>();

function runSerialized<T>(operation: () => Promise<T>): Promise<T> {
    const result = operationQueue.then(operation, operation);
    operationQueue = result.then(
        () => undefined,
        () => undefined
    );
    return result;
}

function requireUserId(userId: string): string {
    const normalizedUserId = userId.trim();
    if (!normalizedUserId) {
        throw new Error("A user id is required to track steps.");
    }

    return normalizedUserId;
}

function getStateStorageKey(userId: string): string {
    return `${STEP_TRACKING_STATE_PREFIX}${encodeURIComponent(
        requireUserId(userId)
    )}`;
}

function getClock(date = new Date()): StepClock {
    return {
        dateKey: getLocalDateKey(date),
        timezoneOffsetMinutes: date.getTimezoneOffset(),
        nowMs: date.getTime(),
    };
}

function getDayBounds(date: Date, now = new Date()): {
    start: Date;
    end: Date;
} {
    const start = new Date(
        date.getFullYear(),
        date.getMonth(),
        date.getDate()
    );
    const nextDay = new Date(
        date.getFullYear(),
        date.getMonth(),
        date.getDate() + 1
    );
    const end = getLocalDateKey(date) === getLocalDateKey(now) ? now : nextDay;

    return { start, end };
}

function isBackgroundSource(source: StepTrackingSource): boolean {
    return source === "health_connect" || source === "recording_api";
}

async function readTrackingState(
    userId: string,
    clock: StepClock
): Promise<StepTrackingState | null> {
    const value = await AsyncStorage.getItem(getStateStorageKey(userId));
    if (!value) {
        return null;
    }

    try {
        return sanitizeStepTrackingState(JSON.parse(value), clock);
    } catch {
        return null;
    }
}

async function persistTrackingState(
    userId: string,
    state: StepTrackingState
): Promise<void> {
    await Promise.all([
        AsyncStorage.setItem(getStateStorageKey(userId), JSON.stringify(state)),
        writeStoredStepsForDateKey(
            userId,
            state.activeDate,
            state.lastCalculatedTotal
        ),
    ]);
}

async function getHealthConnectStatus(): Promise<HealthConnectStepStatus> {
    if (Platform.OS !== "android") {
        return "not_applicable";
    }

    if (!(await isHealthConnectAvailable())) {
        return "unavailable";
    }

    return (await hasStepReadPermission()) ? "granted" : "denied";
}

async function getNativeCapabilities(): Promise<NativeStepCapabilities | null> {
    if (Platform.OS !== "android" || !AuraStepTrackingModule) {
        return null;
    }

    try {
        return await AuraStepTrackingModule.getCapabilitiesAsync();
    } catch {
        return null;
    }
}

async function getMotionPermission(
    requestPermission: boolean
): Promise<boolean> {
    try {
        const currentPermission = await Pedometer.getPermissionsAsync();
        if (currentPermission.granted || !requestPermission) {
            return currentPermission.granted;
        }

        return (await Pedometer.requestPermissionsAsync()).granted;
    } catch {
        return false;
    }
}

async function isPedometerAvailable(): Promise<boolean> {
    try {
        return await Pedometer.isAvailableAsync();
    } catch {
        return false;
    }
}

function toSnapshot(
    state: StepTrackingState,
    healthConnectStatus: HealthConnectStepStatus,
    activityPermissionGranted: boolean
): StepTrackingSnapshot {
    return {
        dateKey: state.activeDate,
        steps: state.lastCalculatedTotal,
        source: state.lastSource,
        backgroundTracking: isBackgroundSource(state.lastSource),
        healthConnectStatus,
        activityPermissionGranted,
        updatedAt: state.updatedAt,
    };
}

async function applyAndPersistAbsoluteTotal(
    userId: string,
    clock: StepClock,
    source: "health_connect" | "recording_api" | "phone_sensor_foreground",
    total: number
): Promise<StepTrackingState> {
    const previous = await readTrackingState(userId, clock);
    const next = applyAbsoluteStepTotal(previous, {
        ...clock,
        source,
        total,
    });
    await persistTrackingState(userId, next);
    return next;
}

async function refreshAndroid(
    userId: string,
    options: StepRefreshOptions,
    now: Date
): Promise<StepTrackingSnapshot> {
    const clock = getClock(now);
    const storedTotal = await readStoredStepsForDateKey(userId, clock.dateKey);
    const healthConnectStatus = await getHealthConnectStatus();
    healthStatusByUser.set(userId, healthConnectStatus);

    if (healthConnectStatus === "granted") {
        const { start, end } = getDayBounds(now, now);
        const total = await readStepsBetween(start, end);
        if (total !== null) {
            const state = await applyAndPersistAbsoluteTotal(
                userId,
                clock,
                "health_connect",
                total
            );
            activityPermissionByUser.set(userId, false);
            return toSnapshot(state, healthConnectStatus, false);
        }
    }

    let nativeCapabilities = await getNativeCapabilities();
    let activityPermissionGranted =
        nativeCapabilities?.activityRecognitionGranted ?? false;

    if (
        !activityPermissionGranted
        && options.requestActivityPermission
        && nativeCapabilities
    ) {
        activityPermissionGranted = await getMotionPermission(true);
        nativeCapabilities = await getNativeCapabilities();
        activityPermissionGranted =
            nativeCapabilities?.activityRecognitionGranted
            ?? activityPermissionGranted;
    }
    activityPermissionByUser.set(userId, activityPermissionGranted);

    let source = selectStepTrackingSource({
        platform: "android",
        // A granted Health Connect read that failed is treated as unavailable for
        // this refresh so the phone can still provide a safe fallback.
        healthConnectAvailable: false,
        healthConnectPermissionGranted: false,
        recordingApiAvailable:
            nativeCapabilities?.recordingApiAvailable ?? false,
        activityPermissionGranted,
        phoneSensorAvailable:
            nativeCapabilities?.stepCounterAvailable ?? false,
    });

    if (source === "recording_api" && AuraStepTrackingModule) {
        const subscribed =
            await AuraStepTrackingModule.ensureRecordingSubscriptionAsync()
                .catch(() => false);

        if (subscribed) {
            const { start, end } = getDayBounds(now, now);
            const total = await AuraStepTrackingModule.readRecordingStepsAsync(
                start.getTime(),
                end.getTime()
            ).catch(() => null);

            if (total !== null) {
                const state = await applyAndPersistAbsoluteTotal(
                    userId,
                    clock,
                    "recording_api",
                    total
                );
                return toSnapshot(
                    state,
                    healthConnectStatus,
                    activityPermissionGranted
                );
            }
        }

        source = selectStepTrackingSource({
            platform: "android",
            healthConnectAvailable: false,
            healthConnectPermissionGranted: false,
            recordingApiAvailable: false,
            activityPermissionGranted,
            phoneSensorAvailable:
                nativeCapabilities?.stepCounterAvailable ?? false,
        });
    }

    const previous = await readTrackingState(userId, clock);
    if (source === "phone_sensor_foreground") {
        const state: StepTrackingState =
            previous
            && previous.activeDate === clock.dateKey
            && previous.timezoneOffsetMinutes === clock.timezoneOffsetMinutes
                ? {
                    ...previous,
                    lastCalculatedTotal: Math.max(
                        previous.lastCalculatedTotal,
                        storedTotal
                    ),
                    lastSource: source,
                    updatedAt: clock.nowMs,
                }
                : createStepTrackingState(clock, source, storedTotal);

        await persistTrackingState(userId, state);
        return toSnapshot(
            state,
            healthConnectStatus,
            activityPermissionGranted
        );
    }

    const state = markStepSourceUnavailable(previous, clock, storedTotal);
    await persistTrackingState(userId, state);
    return toSnapshot(
        state,
        healthConnectStatus,
        activityPermissionGranted
    );
}

async function refreshIos(
    userId: string,
    options: StepRefreshOptions,
    now: Date
): Promise<StepTrackingSnapshot> {
    const clock = getClock(now);
    const available = await isPedometerAvailable();
    const permissionGranted = available
        ? await getMotionPermission(Boolean(options.requestActivityPermission))
        : false;
    healthStatusByUser.set(userId, "not_applicable");
    activityPermissionByUser.set(userId, permissionGranted);
    const source = selectStepTrackingSource({
        platform: "ios",
        healthConnectAvailable: false,
        healthConnectPermissionGranted: false,
        recordingApiAvailable: false,
        activityPermissionGranted: permissionGranted,
        phoneSensorAvailable: available,
    });

    if (source === "phone_sensor_foreground") {
        try {
            const { start, end } = getDayBounds(now, now);
            const result = await Pedometer.getStepCountAsync(start, end);
            const state = await applyAndPersistAbsoluteTotal(
                userId,
                clock,
                source,
                result.steps
            );
            return toSnapshot(state, "not_applicable", permissionGranted);
        } catch {
            const storedTotal = await readStoredStepsForDateKey(
                userId,
                clock.dateKey
            );
            const previous = await readTrackingState(userId, clock);
            const state: StepTrackingState =
                previous
                && previous.activeDate === clock.dateKey
                && previous.timezoneOffsetMinutes === clock.timezoneOffsetMinutes
                    ? {
                        ...previous,
                        lastCalculatedTotal: Math.max(
                            previous.lastCalculatedTotal,
                            storedTotal
                        ),
                        lastSource: source,
                        updatedAt: clock.nowMs,
                    }
                    : createStepTrackingState(clock, source, storedTotal);
            await persistTrackingState(userId, state);
            return toSnapshot(state, "not_applicable", permissionGranted);
        }
    }

    const storedTotal = await readStoredStepsForDateKey(userId, clock.dateKey);
    const previous = await readTrackingState(userId, clock);
    const state = markStepSourceUnavailable(previous, clock, storedTotal);
    await persistTrackingState(userId, state);
    return toSnapshot(state, "not_applicable", permissionGranted);
}

async function refreshUnavailable(
    userId: string,
    now: Date
): Promise<StepTrackingSnapshot> {
    const clock = getClock(now);
    const storedTotal = await readStoredStepsForDateKey(userId, clock.dateKey);
    const previous = await readTrackingState(userId, clock);
    const state = markStepSourceUnavailable(previous, clock, storedTotal);
    await persistTrackingState(userId, state);
    healthStatusByUser.set(userId, "not_applicable");
    activityPermissionByUser.set(userId, false);
    return toSnapshot(state, "not_applicable", false);
}

async function refreshInternal(
    userId: string,
    options: StepRefreshOptions = {}
): Promise<StepTrackingSnapshot> {
    const normalizedUserId = requireUserId(userId);
    const now = options.now ?? new Date();

    if (Platform.OS === "android") {
        return refreshAndroid(normalizedUserId, options, now);
    }

    if (Platform.OS === "ios") {
        return refreshIos(normalizedUserId, options, now);
    }

    return refreshUnavailable(normalizedUserId, now);
}

async function readSourceTotal(
    source: StepTrackingSource,
    date: Date,
    now: Date
): Promise<number | null> {
    const { start, end } = getDayBounds(date, now);
    if (start.getTime() > now.getTime() || end.getTime() <= start.getTime()) {
        return null;
    }

    if (source === "health_connect") {
        return readStepsBetween(start, end);
    }

    if (
        source === "recording_api"
        && Platform.OS === "android"
        && AuraStepTrackingModule
    ) {
        return AuraStepTrackingModule.readRecordingStepsAsync(
            start.getTime(),
            end.getTime()
        ).catch(() => null);
    }

    if (source === "phone_sensor_foreground" && Platform.OS === "ios") {
        try {
            return (await Pedometer.getStepCountAsync(start, end)).steps;
        } catch {
            return null;
        }
    }

    return null;
}

async function readStepsForDatesInternal(
    userId: string,
    dates: readonly Date[],
    source: StepTrackingSource
): Promise<number[]> {
    const normalizedUserId = requireUserId(userId);
    const now = new Date();
    const results: number[] = [];

    // Keep native reads ordered. Large premium ranges can contain hundreds of
    // days, and firing all Health Connect or Recording API calls at once is both
    // slower and more likely to be rejected by the platform.
    for (const date of dates) {
        const dateKey = getLocalDateKey(date);
        const stored = await readStoredStepsForDateKey(
            normalizedUserId,
            dateKey
        );
        const sourceTotal = await readSourceTotal(source, date, now);
        const total =
            sourceTotal === null
                ? stored
                : Math.max(stored, Math.max(0, Math.round(sourceTotal)));

        if (sourceTotal !== null) {
            await writeStoredStepsForDateKey(normalizedUserId, dateKey, total);
        }
        results.push(total);
    }

    return results;
}

async function processRawSensorEvent(
    userId: string,
    event: RawStepCounterEvent,
    forceSessionBaseline: boolean
): Promise<StepTrackingSnapshot> {
    const now = new Date(
        Number.isFinite(event.timestamp) ? event.timestamp : Date.now()
    );
    const clock = getClock(now);
    const storedTotal = await readStoredStepsForDateKey(userId, clock.dateKey);
    const previous = await readTrackingState(userId, clock);
    const transitionState =
        forceSessionBaseline && previous
            ? { ...previous, lastRawSensorValue: null }
            : previous;
    const state = applyRawSensorValue(transitionState, {
        ...clock,
        rawSensorValue: event.rawValue,
        bootState: event.bootState,
        storedTotal,
    });

    await persistTrackingState(userId, state);
    return toSnapshot(
        state,
        healthStatusByUser.get(userId) ?? "not_applicable",
        activityPermissionByUser.get(userId) ?? true
    );
}

async function seedIosForegroundSession(
    userId: string,
    bootState: string
): Promise<void> {
    const now = new Date();
    const clock = getClock(now);
    const storedTotal = await readStoredStepsForDateKey(userId, clock.dateKey);
    const previous = await readTrackingState(userId, clock);
    const state = applyRawSensorValue(
        previous ? { ...previous, lastRawSensorValue: null } : null,
        {
            ...clock,
            rawSensorValue: 0,
            bootState,
            storedTotal,
        }
    );
    await persistTrackingState(userId, state);
}

export const StepTrackingService = {
    refresh(
        userId: string,
        options: StepRefreshOptions = {}
    ): Promise<StepTrackingSnapshot> {
        return runSerialized(() => refreshInternal(userId, options));
    },

    readStepsForDates(
        userId: string,
        dates: readonly Date[],
        source: StepTrackingSource
    ): Promise<number[]> {
        return readStepsForDatesInternal(userId, dates, source);
    },

    async startForegroundTracking(
        userId: string,
        source: StepTrackingSource,
        onUpdate: (snapshot: StepTrackingSnapshot) => void
    ): Promise<{ remove: () => void }> {
        const normalizedUserId = requireUserId(userId);
        if (source !== "phone_sensor_foreground") {
            return { remove: () => undefined };
        }

        if (Platform.OS === "android" && AuraStepTrackingModule) {
            // Holding the sensor listener open does not survive the process being
            // killed, and Android is free to kill a backgrounded one. The
            // foreground service is what makes the system keep us alive, so it
            // goes up alongside the listener rather than only when the user opens
            // the step screen.
            await AuraStepTrackingModule.setBackgroundTrackingEnabledAsync(true)
                .catch(() => false);

            let lastSensorSession: string | null = null;
            const subscription = AuraStepTrackingModule.addListener(
                "onRawStepCounter",
                (event) => {
                    const isNewForegroundSession =
                        lastSensorSession !== event.sensorSession;
                    lastSensorSession = event.sensorSession;
                    void runSerialized(() =>
                        processRawSensorEvent(
                            normalizedUserId,
                            event,
                            isNewForegroundSession
                        )
                    ).then(onUpdate);
                }
            );
            return subscription;
        }

        if (Platform.OS === "ios") {
            const sessionStartedAt = Date.now();
            const bootState = `ios-session-${sessionStartedAt}`;
            await runSerialized(() =>
                seedIosForegroundSession(normalizedUserId, bootState)
            );
            const subscription = Pedometer.watchStepCount((result) => {
                void runSerialized(() =>
                    processRawSensorEvent(
                        normalizedUserId,
                        {
                            rawValue: result.steps,
                            bootState,
                            sensorSession: bootState,
                            timestamp: Date.now(),
                        },
                        false
                    )
                ).then(onUpdate);
            });
            return subscription;
        }

        return { remove: () => undefined };
    },
};

/**
 * Requests step permissions on their own, without a snapshot refresh.
 *
 * Onboarding asks before an account exists, so it cannot go through
 * refreshStepTracking(), which is keyed by userId and caches per-user state.
 * Returns whether anything usable was granted; a decline is not an error, it
 * just means StepCounterScreen will ask again in place.
 */
export async function requestStepTrackingPermission(): Promise<boolean> {
    try {
        const activityGranted = await getMotionPermission(true);

        if (Platform.OS !== "android") {
            return activityGranted;
        }

        // Android reads history through Health Connect, which is a separate
        // grant from activity recognition. Either one alone still gives a
        // partial picture, so both are asked for and either counts.
        const healthConnectGranted = (await isHealthConnectAvailable())
            ? await requestStepReadPermission()
            : false;

        return activityGranted || healthConnectGranted;
    } catch {
        return false;
    }
}

export function getStepSourceLabel(source: StepTrackingSource): string {
    switch (source) {
        case "health_connect":
            return "Health Connect";
        case "recording_api":
            return "Phone recording";
        case "phone_sensor_foreground":
            return "Phone sensor (foreground only)";
        default:
            return "Unavailable";
    }
}

export type { StepTrackingSource } from "./stepTrackingState";
