import assert from "node:assert/strict";
import test from "node:test";

import { encodePolyline } from "../activityMath.ts";
import {
    getActivityRouteSegments,
    splitRouteIntoSegments,
} from "../activityRoute.ts";

const point = (index) => ({ latitude: 51.5 + index / 1e4, longitude: -0.12 });
const route = (count) => Array.from({ length: count }, (_, index) => point(index));

test("cuts a route into the segments it was recorded as", () => {
    const segments = splitRouteIntoSegments(route(7), [3, 4]);

    assert.equal(segments.length, 2);
    assert.equal(segments[0].length, 3);
    assert.equal(segments[1].length, 4);
    // The break is where the recording stopped, so the two sides do not share
    // a point and nothing is drawn between them.
    assert.notDeepEqual(segments[0].at(-1), segments[1][0]);
});

test("falls back to one line when the counts do not describe the route", () => {
    // Activities recorded before the counts existed, and any count list that
    // has drifted from its polyline, still draw the way they always did.
    assert.deepEqual(splitRouteIntoSegments(route(5), null).length, 1);
    assert.deepEqual(splitRouteIntoSegments(route(5), [2, 2]).length, 1);
    assert.deepEqual(splitRouteIntoSegments(route(5), [2.5, 2.5]).length, 1);
    assert.deepEqual(splitRouteIntoSegments(route(5), [5]).length, 1);
});

test("drops a segment too short to draw", () => {
    // A single fix arriving just before the user pressed finish is a point, not
    // a line, and a stray dot on the map reads as a bug.
    const segments = splitRouteIntoSegments(route(5), [4, 1]);

    assert.equal(segments.length, 1);
    assert.equal(segments[0].length, 4);
});

test("reads the breaks off a stored activity", () => {
    const activity = {
        routePolyline: encodePolyline(route(6)),
        metadata: { routeSegmentLengths: [2, 4] },
    };

    const segments = getActivityRouteSegments(activity);

    assert.equal(segments.length, 2);
    assert.equal(segments[0].length, 2);
    assert.equal(segments[1].length, 4);
});

test("an activity with no route has nothing to draw", () => {
    assert.deepEqual(getActivityRouteSegments(null), []);
    assert.deepEqual(
        getActivityRouteSegments({ routePolyline: "", metadata: null }),
        []
    );
});
