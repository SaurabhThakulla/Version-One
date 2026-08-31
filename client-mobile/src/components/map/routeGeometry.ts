import type { ActivitySplit } from "../../api/activity";
// Explicit extension so the `.mjs` unit tests, which run this file directly
// through Node's type stripping, can resolve it. Node's ESM resolver does not
// guess extensions; Metro resolves the exact path happily.
import {
    haversineMeters,
    type GeoPoint,
} from "../../services/activity/activityMath.ts";

/**
 * Turning a recorded route into the things a vector map draws.
 *
 * Pure functions with no MapLibre and no React, so the fiddly parts -- walking
 * a polyline to find where each kilometre landed, normalising pace into a
 * colour ramp -- can be tested without rendering a map.
 */

/** MapLibre's coordinate order, which is the opposite of everything else here. */
export type LngLat = [longitude: number, latitude: number];

export function toLngLat(points: readonly GeoPoint[]): LngLat[] {
    return points.map((point) => [point.longitude, point.latitude]);
}

/**
 * Distance from the start to each point, in metres.
 *
 * The first entry is always 0, so the result lines up index-for-index with the
 * points it was built from.
 */
export function cumulativeDistances(points: readonly GeoPoint[]): number[] {
    const distances: number[] = new Array(points.length);
    let total = 0;

    for (let index = 0; index < points.length; index += 1) {
        if (index > 0) {
            total += haversineMeters(points[index - 1]!, points[index]!);
        }
        distances[index] = total;
    }

    return distances;
}

export type PaceStop = {
    /** Position along the line, 0 to 1, matching MapLibre's `line-progress`. */
    offset: number;
    /** 0 = the slowest split of this activity, 1 = the fastest. */
    intensity: number;
};

/**
 * Gradient stops that colour the route by how fast each split was.
 *
 * A stop is emitted at the midpoint of every split and the ends are anchored,
 * so the colour blends across boundaries instead of banding into hard stripes
 * at every kilometre marker.
 *
 * Intensity is normalised against this activity's own fastest and slowest
 * split, not an absolute scale: the useful question is which part of *this*
 * run was quick, and an absolute ramp would paint every easy ride one colour.
 *
 * Returns an empty array when there is nothing to say -- one split, or every
 * split the same speed -- and the caller draws a solid line instead. A gradient
 * between two identical values is just a slower way to draw one colour.
 */
export function buildPaceStops(
    points: readonly GeoPoint[],
    splits: readonly ActivitySplit[]
): PaceStop[] {
    if (points.length < 2 || splits.length < 2) {
        return [];
    }

    const speeds = splits.map((split) =>
        split.averageSpeed > 0
            ? split.averageSpeed
            : split.movingSeconds > 0
                ? split.distanceMeters / split.movingSeconds
                : 0
    );

    const usable = speeds.filter((speed) => speed > 0);
    if (usable.length < 2) {
        return [];
    }

    const slowest = Math.min(...usable);
    const fastest = Math.max(...usable);
    const range = fastest - slowest;

    if (range <= 0) {
        return [];
    }

    // Splits are measured off the recorded track, but the polyline stored with
    // an activity is simplified, so the two totals differ by a little. Scaling
    // by the split total rather than the geometry total would drift the colours
    // away from where those kilometres actually are.
    const splitTotal = splits.reduce((sum, split) => sum + split.distanceMeters, 0);
    if (splitTotal <= 0) {
        return [];
    }

    const stops: PaceStop[] = [];
    let travelled = 0;

    for (let index = 0; index < splits.length; index += 1) {
        const split = splits[index]!;
        const speed = speeds[index]!;
        const midpoint = travelled + split.distanceMeters / 2;
        travelled += split.distanceMeters;

        if (speed <= 0) {
            continue;
        }

        stops.push({
            offset: Math.max(0, Math.min(1, midpoint / splitTotal)),
            intensity: (speed - slowest) / range,
        });
    }

    if (stops.length < 2) {
        return [];
    }

    // MapLibre requires strictly ascending stops, and anchoring both ends stops
    // the first and last split fading out of their own colour.
    const first = stops[0]!;
    const last = stops[stops.length - 1]!;

    return [
        ...(first.offset > 0 ? [{ offset: 0, intensity: first.intensity }] : []),
        ...stops,
        ...(last.offset < 1 ? [{ offset: 1, intensity: last.intensity }] : []),
    ].filter(
        // Defensive: a zero-length split could produce a duplicate offset, and
        // MapLibre rejects the whole expression rather than that one stop.
        (stop, index, all) => index === 0 || stop.offset > all[index - 1]!.offset
    );
}

export type SplitMarker = {
    lngLat: LngLat;
    /** The split number, as shown in the pin. */
    label: string;
};

/**
 * Where each split boundary falls on the route.
 *
 * Only boundaries *between* splits get a marker: the start and the finish have
 * their own markers, and a pin on top of either would just hide it.
 *
 * Long rides are thinned to at most `maxMarkers` evenly spaced pins. A hundred
 * numbered circles on a hundred-kilometre ride is not more information, it is
 * an unreadable line.
 */
export function buildSplitMarkers(
    points: readonly GeoPoint[],
    splits: readonly ActivitySplit[],
    maxMarkers = 20
): SplitMarker[] {
    if (points.length < 2 || splits.length < 2) {
        return [];
    }

    const distances = cumulativeDistances(points);
    const geometryTotal = distances[distances.length - 1] ?? 0;
    const splitTotal = splits.reduce((sum, split) => sum + split.distanceMeters, 0);

    if (geometryTotal <= 0 || splitTotal <= 0) {
        return [];
    }

    // Boundaries after each split except the last, which is the finish.
    const boundaries: Array<{ distance: number; label: string }> = [];
    let travelled = 0;

    for (let index = 0; index < splits.length - 1; index += 1) {
        travelled += splits[index]!.distanceMeters;
        boundaries.push({
            distance: (travelled / splitTotal) * geometryTotal,
            label: String(index + 1),
        });
    }

    const step = Math.max(1, Math.ceil(boundaries.length / maxMarkers));
    const markers: SplitMarker[] = [];

    for (let index = 0; index < boundaries.length; index += step) {
        const boundary = boundaries[index]!;
        const point = pointAtDistance(points, distances, boundary.distance);

        if (point) {
            markers.push({
                lngLat: [point.longitude, point.latitude],
                label: boundary.label,
            });
        }
    }

    return markers;
}

/**
 * The recorded point closest to `target` metres along the route.
 *
 * Snaps to a recorded point rather than interpolating between two: the marker
 * then always sits exactly on the drawn line, which interpolation cannot
 * promise once the polyline has been simplified.
 */
function pointAtDistance(
    points: readonly GeoPoint[],
    distances: readonly number[],
    target: number
): GeoPoint | null {
    if (points.length === 0) {
        return null;
    }

    for (let index = 0; index < distances.length; index += 1) {
        if (distances[index]! >= target) {
            return points[index] ?? null;
        }
    }

    return points[points.length - 1] ?? null;
}

/**
 * The first `progress` of a route, for the draw-on animation.
 *
 * Works on the point list rather than on a paint property because a partially
 * drawn route still has to be a real line: the casing under it, and the marker
 * that rides its leading end, both read the same geometry.
 *
 * The budget is spent in points rather than in metres, so the reveal slows
 * slightly through the parts of a route that were recorded in most detail. That
 * reads better than a constant-speed sweep, which races through the switchbacks
 * that are the interesting bit.
 */
export function segmentsPrefix(
    segments: readonly (readonly GeoPoint[])[],
    progress: number
): GeoPoint[][] {
    const clamped = Math.max(0, Math.min(1, progress));

    if (clamped >= 1) {
        return segments.map((segment) => [...segment]);
    }

    const total = segments.reduce((count, segment) => count + segment.length, 0);
    // At least two points, or it is not a line and MapLibre draws nothing.
    let budget = Math.max(2, Math.round(clamped * total));
    const revealed: GeoPoint[][] = [];

    for (const segment of segments) {
        if (budget <= 0) {
            break;
        }

        revealed.push(segment.slice(0, Math.min(segment.length, budget)));
        budget -= segment.length;
    }

    return revealed.filter((segment) => segment.length > 1);
}

/** The leading end of a partially drawn route, for the marker that rides it. */
export function lastPointOf(
    segments: readonly (readonly GeoPoint[])[]
): GeoPoint | null {
    for (let index = segments.length - 1; index >= 0; index -= 1) {
        const segment = segments[index]!;
        if (segment.length > 0) {
            return segment[segment.length - 1] ?? null;
        }
    }

    return null;
}
