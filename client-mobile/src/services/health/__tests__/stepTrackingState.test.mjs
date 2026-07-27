import assert from "node:assert/strict";
import test from "node:test";

import {
    applyAbsoluteStepTotal,
    applyRawSensorValue,
    createStepTrackingState,
    selectStepTrackingSource,
} from "../stepTrackingState.ts";

const clock = (
    dateKey,
    nowMs,
    timezoneOffsetMinutes = -330
) => ({
    dateKey,
    nowMs,
    timezoneOffsetMinutes,
});

test("resets the raw baseline at local midnight", () => {
    const previous = {
        ...createStepTrackingState(
            clock("2026-07-27", 1),
            "phone_sensor_foreground",
            400
        ),
        dailyBaseline: 800,
        lastRawSensorValue: 1200,
        bootState: "boot-10",
    };

    const next = applyRawSensorValue(previous, {
        ...clock("2026-07-28", 2),
        rawSensorValue: 1300,
        bootState: "boot-10",
        storedTotal: 5,
    });

    assert.equal(next.activeDate, "2026-07-28");
    assert.equal(next.dailyBaseline, 1300);
    assert.equal(next.lastCalculatedTotal, 5);
});

test("preserves today's total and re-baselines after a reboot", () => {
    const previous = {
        ...createStepTrackingState(
            clock("2026-07-27", 1),
            "phone_sensor_foreground",
            300
        ),
        dailyBaseline: 700,
        lastRawSensorValue: 1000,
        bootState: "boot-10",
    };

    const afterReboot = applyRawSensorValue(previous, {
        ...clock("2026-07-27", 2),
        rawSensorValue: 5,
        bootState: "boot-11",
        storedTotal: 300,
    });
    const afterFiveMoreSteps = applyRawSensorValue(afterReboot, {
        ...clock("2026-07-27", 3),
        rawSensorValue: 10,
        bootState: "boot-11",
        storedTotal: 300,
    });

    assert.equal(afterReboot.lastCalculatedTotal, 300);
    assert.equal(afterReboot.dailyBaseline, 5);
    assert.equal(afterFiveMoreSteps.lastCalculatedTotal, 305);
});

test("returns unavailable when physical-activity permission is denied", () => {
    const source = selectStepTrackingSource({
        platform: "android",
        healthConnectAvailable: false,
        healthConnectPermissionGranted: false,
        recordingApiAvailable: true,
        activityPermissionGranted: false,
        phoneSensorAvailable: true,
    });

    assert.equal(source, "unavailable");
});

test("falls back from denied Health Connect to the Recording API", () => {
    const source = selectStepTrackingSource({
        platform: "android",
        healthConnectAvailable: true,
        healthConnectPermissionGranted: false,
        recordingApiAvailable: true,
        activityPermissionGranted: true,
        phoneSensorAvailable: true,
    });

    assert.equal(source, "recording_api");
});

test("does not add duplicate sensor events or absolute refreshes", () => {
    const initial = applyRawSensorValue(null, {
        ...clock("2026-07-27", 1),
        rawSensorValue: 500,
        bootState: "boot-10",
        storedTotal: 40,
    });
    const firstUpdate = applyRawSensorValue(initial, {
        ...clock("2026-07-27", 2),
        rawSensorValue: 510,
        bootState: "boot-10",
        storedTotal: 40,
    });
    const duplicateUpdate = applyRawSensorValue(firstUpdate, {
        ...clock("2026-07-27", 3),
        rawSensorValue: 510,
        bootState: "boot-10",
        storedTotal: 40,
    });
    const absolute = applyAbsoluteStepTotal(duplicateUpdate, {
        ...clock("2026-07-27", 4),
        source: "health_connect",
        total: 50,
    });
    const duplicateAbsolute = applyAbsoluteStepTotal(absolute, {
        ...clock("2026-07-27", 5),
        source: "health_connect",
        total: 50,
    });

    assert.equal(firstUpdate.lastCalculatedTotal, 50);
    assert.equal(duplicateUpdate.lastCalculatedTotal, 50);
    assert.equal(duplicateAbsolute.lastCalculatedTotal, 50);
});

test("re-baselines when the device timezone changes", () => {
    const previous = {
        ...createStepTrackingState(
            clock("2026-07-27", 1, -330),
            "phone_sensor_foreground",
            200
        ),
        dailyBaseline: 1000,
        lastRawSensorValue: 1200,
        bootState: "boot-10",
    };

    const next = applyRawSensorValue(previous, {
        ...clock("2026-07-27", 2, -240),
        rawSensorValue: 1250,
        bootState: "boot-10",
        storedTotal: 200,
    });

    assert.equal(next.timezoneOffsetMinutes, -240);
    assert.equal(next.dailyBaseline, 1250);
    assert.equal(next.lastCalculatedTotal, 200);
});
