import assert from "node:assert/strict";
import test from "node:test";

import {
    MAX_SEGMENT_GAP_SECONDS,
    MAX_USABLE_ACCURACY_METERS,
    acceptSample,
    createRecordingState,
    getGpsQuality,
} from "../gpsFilter.ts";

const BASE_TIME = 1_760_000_000_000;

/**
 * Two coordinates roughly 11.1 m apart in latitude, which is comfortably above
 * the 3 m noise floor and well below any speed limit at one second apart.
 */
const fix = (overrides = {}) => ({
    latitude: 51.5,
    longitude: -0.12,
    timestamp: BASE_TIME,
    accuracy: 5,
    altitude: 10,
    speed: 3,
    ...overrides,
});

const feed = (state, samples) =>
    samples.reduce(
        (current, sample) => acceptSample(current, sample).state,
        state
    );

test("rejects coordinates that are not real positions", () => {
    const state = createRecordingState("run");

    const invalid = acceptSample(state, fix({ latitude: Number.NaN }));
    assert.equal(invalid.accepted, false);
    assert.equal(invalid.reason, "invalid_coordinate");

    const outOfRange = acceptSample(state, fix({ latitude: 120 }));
    assert.equal(outOfRange.accepted, false);
    assert.equal(outOfRange.reason, "invalid_coordinate");
});

test("rejects the null island fix a chip emits before it has a lock", () => {
    const state = createRecordingState("run");
    const result = acceptSample(state, fix({ latitude: 0, longitude: 0 }));

    assert.equal(result.accepted, false);
    assert.equal(result.reason, "null_island");
    assert.equal(result.state.totals.rejected.null_island, 1);
});

test("rejects fixes whose accuracy is too poor to place a point", () => {
    const state = createRecordingState("run");
    const result = acceptSample(
        state,
        fix({ accuracy: MAX_USABLE_ACCURACY_METERS + 1 })
    );

    assert.equal(result.accepted, false);
    assert.equal(result.reason, "poor_accuracy");
});

test("accepts an unknown accuracy rather than discarding the fix", () => {
    const state = createRecordingState("run");
    const result = acceptSample(state, fix({ accuracy: null }));

    assert.equal(result.accepted, true);
});

test("the first accepted fix starts a segment and adds no distance", () => {
    const state = createRecordingState("run");
    const result = acceptSample(state, fix());

    assert.equal(result.accepted, true);
    assert.equal(result.startsNewSegment, true);
    assert.equal(result.state.totals.distanceMeters, 0);
});

test("accumulates distance and moving time between consecutive fixes", () => {
    const state = feed(createRecordingState("run"), [
        fix(),
        fix({ latitude: 51.5001, timestamp: BASE_TIME + 5000 }),
    ]);

    // 0.0001 degrees of latitude is ~11.1 m.
    assert.ok(state.totals.distanceMeters > 10);
    assert.ok(state.totals.distanceMeters < 12);
    assert.equal(state.totals.movingSeconds, 5);
    assert.ok(state.totals.maxSpeed > 2);
});

test("rejects a teleport that would imply an impossible speed", () => {
    const first = acceptSample(createRecordingState("run"), fix());
    // Half a degree of latitude in one second is about 55 km.
    const jump = acceptSample(
        first.state,
        fix({ latitude: 52, timestamp: BASE_TIME + 1000 })
    );

    assert.equal(jump.accepted, false);
    assert.equal(jump.reason, "implausible_speed");
    assert.equal(jump.state.totals.distanceMeters, 0);
});

test("a ride tolerates speeds that would be impossible on foot", () => {
    // ~22 m/s: rejected for a run, plausible on a bicycle descent.
    const movement = { latitude: 51.502, timestamp: BASE_TIME + 10_000 };

    const asRun = feed(createRecordingState("run"), [fix(), fix(movement)]);
    const asRide = feed(createRecordingState("ride"), [fix(), fix(movement)]);

    assert.equal(asRun.totals.distanceMeters, 0);
    assert.ok(asRide.totals.distanceMeters > 200);
});

test("stationary jitter does not accumulate distance", () => {
    // Ten fixes, each a fraction of a metre from the last: a phone on a table.
    const samples = Array.from({ length: 10 }, (_, index) =>
        fix({
            latitude: 51.5 + index * 0.000002,
            timestamp: BASE_TIME + (index + 1) * 1000,
        })
    );

    const state = feed(createRecordingState("run"), [fix(), ...samples]);

    assert.equal(state.totals.distanceMeters, 0);
    assert.equal(state.totals.movingSeconds, 0);
});

test("out-of-order fixes are rejected instead of double counted", () => {
    const first = acceptSample(createRecordingState("run"), fix());
    const stale = acceptSample(
        first.state,
        fix({ latitude: 51.5001, timestamp: BASE_TIME - 1000 })
    );

    assert.equal(stale.accepted, false);
    assert.equal(stale.reason, "stale_timestamp");
});

test("a long recording gap starts a new segment and credits no distance", () => {
    const first = acceptSample(createRecordingState("run"), fix());
    const afterGap = acceptSample(
        first.state,
        fix({
            latitude: 51.51,
            timestamp: BASE_TIME + (MAX_SEGMENT_GAP_SECONDS + 5) * 1000,
        })
    );

    assert.equal(afterGap.accepted, true);
    assert.equal(afterGap.startsNewSegment, true);
    // The straight line across the gap is not a route anyone travelled.
    assert.equal(afterGap.state.totals.distanceMeters, 0);
    assert.equal(afterGap.state.totals.gaps, 1);
});

test("slow movement counts toward distance but not toward moving time", () => {
    // ~11 m in 60 s is 0.18 m/s: real displacement, but not running.
    const state = feed(createRecordingState("run"), [
        fix(),
        fix({ latitude: 51.5001, timestamp: BASE_TIME + 60_000 }),
    ]);

    assert.ok(state.totals.distanceMeters > 10);
    assert.equal(state.totals.movingSeconds, 0);
});

test("gps quality maps accuracy to something a user can act on", () => {
    assert.equal(getGpsQuality(5), "good");
    assert.equal(getGpsQuality(20), "fair");
    assert.equal(getGpsQuality(40), "poor");
    assert.equal(getGpsQuality(null), "unknown");
});
