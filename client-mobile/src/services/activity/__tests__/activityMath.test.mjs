import assert from "node:assert/strict";
import test from "node:test";

import {
    computeElevation,
    computeSplits,
    decodePolyline,
    encodePolyline,
    estimateActivityCalories,
    formatDuration,
    formatPace,
    getRouteBounds,
    haversineMeters,
    simplifyRoute,
    simplifyRouteToBudget,
} from "../activityMath.ts";

const BASE_TIME = 1_760_000_000_000;

const sample = (latitude, longitude, secondsIn, altitude = null) => ({
    latitude,
    longitude,
    timestamp: BASE_TIME + secondsIn * 1000,
    accuracy: 5,
    altitude,
    speed: null,
});

test("haversine matches a known distance", () => {
    // One degree of latitude is ~111.2 km anywhere on the globe.
    const distance = haversineMeters(
        { latitude: 0, longitude: 0 },
        { latitude: 1, longitude: 0 }
    );

    assert.ok(Math.abs(distance - 111_195) < 200);
});

test("polyline encoding round-trips to within its precision", () => {
    const points = [
        { latitude: 51.500123, longitude: -0.120456 },
        { latitude: 51.501987, longitude: -0.121234 },
        { latitude: 51.499001, longitude: -0.119876 },
    ];

    const decoded = decodePolyline(encodePolyline(points));

    assert.equal(decoded.length, points.length);
    decoded.forEach((point, index) => {
        // Precision 5 resolves to about 1.1 m.
        assert.ok(Math.abs(point.latitude - points[index].latitude) < 1e-5);
        assert.ok(Math.abs(point.longitude - points[index].longitude) < 1e-5);
    });
});

test("encoding an empty route produces an empty string", () => {
    assert.equal(encodePolyline([]), "");
    assert.deepEqual(decodePolyline(""), []);
});

test("simplification drops collinear points and keeps the endpoints", () => {
    const straightLine = Array.from({ length: 20 }, (_, index) => ({
        latitude: 51.5 + index * 0.0001,
        longitude: -0.12,
    }));

    const simplified = simplifyRoute(straightLine, 4);

    assert.equal(simplified.length, 2);
    assert.deepEqual(simplified[0], straightLine[0]);
    assert.deepEqual(simplified[1], straightLine[straightLine.length - 1]);
});

test("simplification keeps a corner that carries the route's shape", () => {
    const corner = [
        { latitude: 51.5, longitude: -0.12 },
        { latitude: 51.501, longitude: -0.12 },
        { latitude: 51.501, longitude: -0.118 },
    ];

    assert.equal(simplifyRoute(corner, 4).length, 3);
});

test("simplification only ever returns points that were recorded", () => {
    const route = Array.from({ length: 200 }, (_, index) => ({
        latitude: 51.5 + Math.sin(index / 9) * 0.002,
        longitude: -0.12 + index * 0.00004,
    }));

    const simplified = simplifyRouteToBudget(route, 40);

    assert.ok(simplified.length <= 40);
    // Nothing interpolated, smoothed or invented: every kept point is one of
    // the originals.
    simplified.forEach((point) => {
        assert.ok(
            route.some(
                (original) =>
                    original.latitude === point.latitude &&
                    original.longitude === point.longitude
            )
        );
    });
});

test("route bounds cover every point", () => {
    const bounds = getRouteBounds([
        { latitude: 51.5, longitude: -0.12 },
        { latitude: 51.52, longitude: -0.10 },
        { latitude: 51.49, longitude: -0.13 },
    ]);

    assert.equal(bounds.minLatitude, 51.49);
    assert.equal(bounds.maxLatitude, 51.52);
    assert.equal(bounds.minLongitude, -0.13);
    assert.equal(bounds.maxLongitude, -0.1);
    assert.equal(getRouteBounds([]), null);
});

test("splits break at each kilometre and keep the remainder as partial", () => {
    // 0.0001 degrees of latitude is ~11.1 m, so 250 steps is ~2.78 km.
    const samples = Array.from({ length: 251 }, (_, index) =>
        sample(51.5 + index * 0.0001, -0.12, index * 6)
    );

    const splits = computeSplits(samples);

    assert.equal(splits.length, 3);
    assert.equal(splits[0].distanceMeters, 1000);
    assert.equal(splits[1].distanceMeters, 1000);
    // The tail is whatever partial kilometre the activity ended on.
    assert.ok(splits[2].distanceMeters > 0);
    assert.ok(splits[2].distanceMeters < 1000);
    assert.ok(splits[0].movingSeconds > 0);
});

test("split times sum to the activity's own duration when sampling is sparse", () => {
    // One fix every 30 s covering ~250 m, which is what background deferred
    // updates actually deliver. Every kilometre boundary lands mid-segment.
    const samples = Array.from({ length: 9 }, (_, index) =>
        sample(51.5 + index * 0.00225, -0.12, index * 30)
    );

    const splits = computeSplits(samples);
    const total = splits.reduce((sum, split) => sum + split.movingSeconds, 0);

    // 8 gaps of 30 s. Crediting a whole segment to both sides of a boundary
    // used to inflate this to 300 s and invent a 2 m third split.
    assert.equal(total, 240);
    assert.equal(splits.length, 2);
    assert.equal(splits[0].movingSeconds, 120);
    assert.equal(splits[1].movingSeconds, 120);
});

test("a trailing sliver of distance is not published as a split", () => {
    // Just over 1 km: the few metres past the boundary are rounding, not a lap.
    const samples = Array.from({ length: 11 }, (_, index) =>
        sample(51.5 + index * 0.0009, -0.12, index * 30)
    );

    const splits = computeSplits(samples);

    assert.equal(splits.length, 1);
    assert.equal(splits[0].distanceMeters, 1000);
});

test("split elevation is divided across a boundary, not counted twice", () => {
    // Two segments of ~750 m; the 1 km boundary falls inside the second, which
    // climbs 40 m.
    const samples = [
        sample(51.5, -0.12, 0, 100),
        sample(51.50675, -0.12, 60, 100),
        sample(51.5135, -0.12, 120, 140),
    ];

    const splits = computeSplits(samples);
    const totalClimb = splits.reduce(
        (sum, split) => sum + (split.elevationGainMeters ?? 0),
        0
    );

    assert.ok(Math.abs(totalClimb - 40) < 0.5);
});

test("a route shorter than one kilometre produces a single partial split", () => {
    const samples = Array.from({ length: 10 }, (_, index) =>
        sample(51.5 + index * 0.0001, -0.12, index * 5)
    );

    const splits = computeSplits(samples);

    assert.equal(splits.length, 1);
    assert.ok(splits[0].distanceMeters < 1000);
});

test("elevation is null when the device reported no altitude", () => {
    const samples = Array.from({ length: 5 }, (_, index) =>
        sample(51.5 + index * 0.0001, -0.12, index * 5, null)
    );

    assert.equal(computeElevation(samples), null);
});

test("elevation ignores sub-metre jitter but counts real climbs", () => {
    const samples = [
        sample(51.5, -0.12, 0, 100),
        // +0.4 m: noise, not a climb.
        sample(51.5001, -0.12, 5, 100.4),
        sample(51.5002, -0.12, 10, 112),
        sample(51.5003, -0.12, 15, 105),
    ];

    const elevation = computeElevation(samples);

    assert.ok(Math.abs(elevation.gainMeters - 11.6) < 0.2);
    assert.ok(Math.abs(elevation.lossMeters - 7) < 0.2);
});

test("pace is null when there is nothing to derive it from", () => {
    assert.equal(formatPace(0, 600), null);
    assert.equal(formatPace(5000, 0), null);
    // Slower than 30 min/km is a stationary phone, not a pace.
    assert.equal(formatPace(100, 6000), null);
});

test("pace formats as minutes and seconds per kilometre", () => {
    // 5 km in 25 minutes is exactly 5:00 /km.
    assert.equal(formatPace(5000, 1500), "5:00");
    // 1 km in 5 min 30 s.
    assert.equal(formatPace(1000, 330), "5:30");
});

test("duration switches to hours only when there is an hour to show", () => {
    assert.equal(formatDuration(65), "1:05");
    assert.equal(formatDuration(3725), "1:02:05");
    assert.equal(formatDuration(0), "0:00");
});

test("calories scale with body mass and fall back to a default", () => {
    const input = { type: "run", distanceMeters: 5000, movingSeconds: 1500 };

    const light = estimateActivityCalories({ ...input, weightKg: 50 });
    const heavy = estimateActivityCalories({ ...input, weightKg: 100 });
    const unknown = estimateActivityCalories({ ...input, weightKg: null });

    assert.ok(heavy > light);
    assert.ok(unknown > light && unknown < heavy);
    // A 5 km run is in the low hundreds of kcal, not the thousands.
    assert.ok(unknown > 200 && unknown < 600);
});

test("an activity with no movement burns nothing", () => {
    assert.equal(
        estimateActivityCalories({
            type: "ride",
            distanceMeters: 0,
            movingSeconds: 0,
            weightKg: 70,
        }),
        0
    );
});
