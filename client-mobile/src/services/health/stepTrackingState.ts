export type StepTrackingSource =
    | "health_connect"
    | "recording_api"
    | "phone_sensor_foreground"
    | "unavailable";

export type StepTrackingState = {
    version: 1;
    activeDate: string;
    timezoneOffsetMinutes: number;
    dailyBaseline: number | null;
    lastRawSensorValue: number | null;
    bootState: string | null;
    lastCalculatedTotal: number;
    lastSource: StepTrackingSource;
    updatedAt: number;
};

export type StepSourceCapabilities = {
    platform: "android" | "ios" | "other";
    healthConnectAvailable: boolean;
    healthConnectPermissionGranted: boolean;
    recordingApiAvailable: boolean;
    activityPermissionGranted: boolean;
    phoneSensorAvailable: boolean;
};

type StateClock = {
    dateKey: string;
    timezoneOffsetMinutes: number;
    nowMs: number;
};

type RawSensorTransition = StateClock & {
    rawSensorValue: number;
    bootState: string;
    storedTotal: number;
};

type AbsoluteTotalTransition = StateClock & {
    total: number;
    source: "health_connect" | "recording_api" | "phone_sensor_foreground";
};

const toNonNegativeInteger = (value: number): number => {
    if (!Number.isFinite(value)) {
        return 0;
    }

    return Math.max(0, Math.round(value));
};

export function createStepTrackingState(
    clock: StateClock,
    source: StepTrackingSource = "unavailable",
    total = 0
): StepTrackingState {
    return {
        version: 1,
        activeDate: clock.dateKey,
        timezoneOffsetMinutes: clock.timezoneOffsetMinutes,
        dailyBaseline: null,
        lastRawSensorValue: null,
        bootState: null,
        lastCalculatedTotal: toNonNegativeInteger(total),
        lastSource: source,
        updatedAt: clock.nowMs,
    };
}

export function selectStepTrackingSource(
    capabilities: StepSourceCapabilities
): StepTrackingSource {
    if (
        capabilities.platform === "android"
        && capabilities.healthConnectAvailable
        && capabilities.healthConnectPermissionGranted
    ) {
        return "health_connect";
    }

    if (
        capabilities.platform === "android"
        && capabilities.recordingApiAvailable
        && capabilities.activityPermissionGranted
    ) {
        return "recording_api";
    }

    if (
        capabilities.phoneSensorAvailable
        && capabilities.activityPermissionGranted
    ) {
        return "phone_sensor_foreground";
    }

    return "unavailable";
}

/**
 * Applies a source that reports an absolute total for the requested local day.
 * Repeated reads replace the snapshot instead of adding it, which prevents the
 * same Health Connect or Recording API result from being counted twice.
 */
export function applyAbsoluteStepTotal(
    previous: StepTrackingState | null,
    input: AbsoluteTotalTransition
): StepTrackingState {
    const normalizedTotal = toNonNegativeInteger(input.total);
    const isSameLocalDay =
        previous?.activeDate === input.dateKey
        && previous.timezoneOffsetMinutes === input.timezoneOffsetMinutes;
    const total = isSameLocalDay
        ? Math.max(previous.lastCalculatedTotal, normalizedTotal)
        : normalizedTotal;

    return {
        ...createStepTrackingState(input, input.source, total),
        // An absolute refresh supersedes any old raw-sensor cursor. If the app
        // later falls back to the phone sensor, its first event becomes a fresh
        // baseline rather than replaying steps already present in this total.
        dailyBaseline: null,
        lastRawSensorValue: null,
        bootState: null,
    };
}

/**
 * Applies Android TYPE_STEP_COUNTER values, which are cumulative since boot.
 * The first value after midnight, timezone change, reboot, process restart, or
 * sensor reset is a baseline only. Subsequent positive deltas are counted once.
 */
export function applyRawSensorValue(
    previous: StepTrackingState | null,
    input: RawSensorTransition
): StepTrackingState {
    const raw = toNonNegativeInteger(input.rawSensorValue);
    const storedTotal = toNonNegativeInteger(input.storedTotal);
    const localClockChanged =
        previous?.activeDate !== input.dateKey
        || previous.timezoneOffsetMinutes !== input.timezoneOffsetMinutes;

    if (!previous || localClockChanged) {
        return {
            ...createStepTrackingState(
                input,
                "phone_sensor_foreground",
                storedTotal
            ),
            dailyBaseline: raw,
            lastRawSensorValue: raw,
            bootState: input.bootState,
        };
    }

    const priorTotal = Math.max(
        toNonNegativeInteger(previous.lastCalculatedTotal),
        storedTotal
    );
    const previousRawSensorValue = previous.lastRawSensorValue;
    const sensorRestarted =
        previous.bootState !== input.bootState
        || previousRawSensorValue === null
        || raw < previousRawSensorValue;

    if (sensorRestarted) {
        return {
            ...previous,
            dailyBaseline: raw,
            lastRawSensorValue: raw,
            bootState: input.bootState,
            lastCalculatedTotal: priorTotal,
            lastSource: "phone_sensor_foreground",
            updatedAt: input.nowMs,
        };
    }

    const delta = Math.max(0, raw - previousRawSensorValue);

    return {
        ...previous,
        lastRawSensorValue: raw,
        bootState: input.bootState,
        lastCalculatedTotal: priorTotal + delta,
        lastSource: "phone_sensor_foreground",
        updatedAt: input.nowMs,
    };
}

export function markStepSourceUnavailable(
    previous: StepTrackingState | null,
    clock: StateClock,
    storedTotal: number
): StepTrackingState {
    const isSameLocalDay =
        previous?.activeDate === clock.dateKey
        && previous.timezoneOffsetMinutes === clock.timezoneOffsetMinutes;
    const total = isSameLocalDay
        ? Math.max(previous.lastCalculatedTotal, toNonNegativeInteger(storedTotal))
        : toNonNegativeInteger(storedTotal);

    return {
        ...createStepTrackingState(clock, "unavailable", total),
        dailyBaseline: isSameLocalDay ? previous.dailyBaseline : null,
        lastRawSensorValue: isSameLocalDay ? previous.lastRawSensorValue : null,
        bootState: isSameLocalDay ? previous.bootState : null,
    };
}

export function sanitizeStepTrackingState(
    value: unknown,
    clock: StateClock
): StepTrackingState | null {
    if (!value || typeof value !== "object") {
        return null;
    }

    const candidate = value as Partial<StepTrackingState>;
    const validSources: StepTrackingSource[] = [
        "health_connect",
        "recording_api",
        "phone_sensor_foreground",
        "unavailable",
    ];

    if (
        candidate.version !== 1
        || typeof candidate.activeDate !== "string"
        || typeof candidate.timezoneOffsetMinutes !== "number"
        || !validSources.includes(candidate.lastSource as StepTrackingSource)
    ) {
        return null;
    }

    return {
        version: 1,
        activeDate: candidate.activeDate,
        timezoneOffsetMinutes: candidate.timezoneOffsetMinutes,
        dailyBaseline:
            typeof candidate.dailyBaseline === "number"
                ? toNonNegativeInteger(candidate.dailyBaseline)
                : null,
        lastRawSensorValue:
            typeof candidate.lastRawSensorValue === "number"
                ? toNonNegativeInteger(candidate.lastRawSensorValue)
                : null,
        bootState:
            typeof candidate.bootState === "string" ? candidate.bootState : null,
        lastCalculatedTotal: toNonNegativeInteger(
            candidate.lastCalculatedTotal ?? 0
        ),
        lastSource: candidate.lastSource as StepTrackingSource,
        updatedAt:
            typeof candidate.updatedAt === "number"
                && Number.isFinite(candidate.updatedAt)
                ? candidate.updatedAt
                : clock.nowMs,
    };
}
