import type { Activity } from "../../api/activity";
// Explicit extension so the `.mjs` unit tests, which run this file through
// Node's type stripping, can resolve it. See the note in `gpsFilter.ts`.
import { decodePolyline, type GeoPoint } from "./activityMath.ts";

/**
 * Reads a stored activity's route back out as the segments it was recorded as.
 *
 * A route is stored as one encoded polyline because the format has no way to
 * express a break in it, so the breaks travel alongside as point counts in the
 * activity's metadata. Without them every recording gap -- the app killed by
 * the OS, a tunnel, a phone that went flat -- is drawn as a straight line from
 * wherever the recorder stopped hearing to wherever it started again, over
 * ground the user never covered and, often, where there is no road at all.
 */

/** Where the recorder writes the per-segment point counts. */
const SEGMENT_LENGTHS_KEY = "routeSegmentLengths";

/**
 * Cuts a decoded route into segments.
 *
 * Falls back to a single segment whenever the counts are missing or do not
 * describe this polyline: activities recorded before the counts existed are
 * still readable, they just draw the way they always did.
 */
export function splitRouteIntoSegments(
    points: readonly GeoPoint[],
    segmentLengths: readonly number[] | null | undefined
): GeoPoint[][] {
    if (points.length === 0) {
        return [];
    }

    if (!segmentLengths || segmentLengths.length < 2) {
        return [[...points]];
    }

    const total = segmentLengths.reduce(
        (sum, length) => sum + (Number.isInteger(length) && length > 0 ? length : NaN),
        0
    );

    if (total !== points.length) {
        return [[...points]];
    }

    const segments: GeoPoint[][] = [];
    let offset = 0;

    for (const length of segmentLengths) {
        segments.push(points.slice(offset, offset + length));
        offset += length;
    }

    // A lone point cannot be drawn as a line and is not worth a marker of its
    // own; it is the tail of a segment the recorder never got to extend.
    return segments.filter((segment) => segment.length > 1);
}

function readSegmentLengths(
    metadata: Record<string, unknown> | null | undefined
): number[] | null {
    const raw = metadata?.[SEGMENT_LENGTHS_KEY];

    if (!Array.isArray(raw) || raw.length < 2) {
        return null;
    }

    return raw.every((length) => Number.isInteger(length) && (length as number) > 0)
        ? (raw as number[])
        : null;
}

/** The drawable route for a stored activity, split at its recording gaps. */
export function getActivityRouteSegments(
    activity: Pick<Activity, "routePolyline" | "metadata"> | null | undefined
): GeoPoint[][] {
    if (!activity?.routePolyline) {
        return [];
    }

    return splitRouteIntoSegments(
        decodePolyline(activity.routePolyline),
        readSegmentLengths(activity.metadata)
    );
}
