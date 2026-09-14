import assert from "node:assert/strict";
import test from "node:test";

import {
    buildPaceStops,
    buildSplitMarkers,
    cumulativeDistances,
    lastPointOf,
    segmentsPrefix,
    toLngLat,
} from "../routeGeometry.ts";

/** A straight west-to-east line, roughly `count` points over `spacing` degrees. */
const line = (count, spacing = 0.001) =>
    Array.from({ length: count }, (_, index) => ({
        latitude: 51.5,
        longitude: -0.1 + index * spacing,
    }));

const split = (index, distanceMeters, movingSeconds) => ({
    splitIndex: index,
    distanceMeters,
    movingSeconds,
    elevationGainMeters: null,
    averageSpeed: movingSeconds > 0 ? distanceMeters / movingSeconds : 0,
    paceSecondsPerKm: distanceMeters > 0 ? (movingSeconds / distanceMeters) * 1000 : null,
});

test("hands MapLibre coordinates in its own order", () => {
    assert.deepEqual(
        toLngLat([{ latitude: 51.5, longitude: -0.1 }]),
        [[-0.1, 51.5]]
    );
});

test("lines cumulative distances up with the points they came from", () => {
    const points = line(4);
    const distances = cumulativeDistances(points);

    assert.equal(distances.length, points.length);
    assert.equal(distances[0], 0);
    // Strictly increasing along a line that never doubles back.
    for (let index = 1; index < distances.length; index += 1) {
        assert.ok(distances[index] > distances[index - 1]);
    }
});

test("colours the fastest split brightest and the slowest darkest", () => {
    const stops = buildPaceStops(line(40), [
        split(0, 1000, 400), // slow
        split(1, 1000, 200), // fast
        split(2, 1000, 300), // middling
    ]);

    assert.ok(stops.length >= 3);

    // Offsets must ascend, or MapLibre throws out the whole expression.
    for (let index = 1; index < stops.length; index += 1) {
        assert.ok(
            stops[index].offset > stops[index - 1].offset,
            `stop ${index} does not advance`
        );
    }

    assert.ok(stops.every((stop) => stop.offset >= 0 && stop.offset <= 1));
    assert.ok(stops.every((stop) => stop.intensity >= 0 && stop.intensity <= 1));

    // Normalised against this activity's own range, so the extremes are pinned.
    assert.equal(Math.min(...stops.map((stop) => stop.intensity)), 0);
    assert.equal(Math.max(...stops.map((stop) => stop.intensity)), 1);
});

test("declines to draw a gradient with nothing to say", () => {
    // One split: no comparison to make.
    assert.deepEqual(buildPaceStops(line(20), [split(0, 1000, 300)]), []);

    // Every split identical: a gradient here is a slower way to draw one colour.
    assert.deepEqual(
        buildPaceStops(line(20), [split(0, 1000, 300), split(1, 1000, 300)]),
        []
    );

    // Nothing to colour.
    assert.deepEqual(buildPaceStops([], [split(0, 1000, 300), split(1, 1000, 200)]), []);
});

test("survives splits that recorded no moving time", () => {
    const stops = buildPaceStops(line(30), [
        split(0, 1000, 400),
        { ...split(1, 1000, 0), averageSpeed: 0 },
        split(2, 1000, 200),
    ]);

    for (let index = 1; index < stops.length; index += 1) {
        assert.ok(stops[index].offset > stops[index - 1].offset);
    }
    assert.ok(stops.every((stop) => Number.isFinite(stop.intensity)));
});

test("marks the boundaries between splits, not the start or the finish", () => {
    const markers = buildSplitMarkers(line(60), [
        split(0, 1000, 300),
        split(1, 1000, 300),
        split(2, 500, 150),
    ]);

    // Three splits have two boundaries between them.
    assert.deepEqual(
        markers.map((marker) => marker.label),
        ["1", "2"]
    );
    assert.ok(markers.every((marker) => marker.lngLat.length === 2));
});

test("thins a long ride down to a readable number of pins", () => {
    const splits = Array.from({ length: 100 }, (_, index) =>
        split(index, 1000, 150)
    );
    const markers = buildSplitMarkers(line(400), splits, 20);

    assert.ok(markers.length <= 20, `got ${markers.length} pins`);
    assert.ok(markers.length > 1);
});

test("puts every split pin on a point of the drawn route", () => {
    const points = line(60);
    const markers = buildSplitMarkers(points, [
        split(0, 1000, 300),
        split(1, 1000, 300),
        split(2, 1000, 300),
    ]);

    // Snapped to recorded points rather than interpolated, so a pin can never
    // float beside a simplified line.
    for (const marker of markers) {
        assert.ok(
            points.some(
                (point) =>
                    point.longitude === marker.lngLat[0] &&
                    point.latitude === marker.lngLat[1]
            ),
            `pin ${marker.label} is not on the route`
        );
    }
});

test("reveals a growing prefix of the route as it draws", () => {
    const segments = [line(50)];

    const quarter = segmentsPrefix(segments, 0.25);
    const half = segmentsPrefix(segments, 0.5);
    const whole = segmentsPrefix(segments, 1);

    assert.ok(quarter[0].length < half[0].length);
    assert.ok(half[0].length < whole[0].length);
    assert.equal(whole[0].length, 50);

    // Never fewer than two points: one point is not a line, and MapLibre would
    // draw nothing at all at the start of the animation.
    assert.ok(segmentsPrefix(segments, 0)[0].length >= 2);
});

test("spends the reveal budget across a route recorded in pieces", () => {
    const segments = [line(10), line(10), line(10)];

    const early = segmentsPrefix(segments, 0.2);
    assert.equal(early.length, 1, "only the first segment has started");

    const late = segmentsPrefix(segments, 0.9);
    assert.equal(late.length, 3, "all three are showing by the end");
    assert.deepEqual(
        segmentsPrefix(segments, 1).map((segment) => segment.length),
        [10, 10, 10]
    );
});

test("finds the leading end for the marker that rides it", () => {
    const points = line(5);

    assert.deepEqual(lastPointOf([points]), points[4]);
    // Skips past trailing segments that have not started yet.
    assert.deepEqual(lastPointOf([points, []]), points[4]);
    assert.equal(lastPointOf([]), null);
});
