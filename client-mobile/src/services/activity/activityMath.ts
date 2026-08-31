/**
 * Geometry, encoding and unit maths for GPS activities.
 *
 * Everything here is pure and unit-free at the boundary: metres, seconds and
 * metres per second in, metres/seconds/m-s out. Formatting to km and min/km
 * happens at the very edge, in `formatDistance` and friends, so no intermediate
 * calculation ever has to know which unit it is holding.
 */

export type ActivityType = "run" | "ride";

export type GeoPoint = {
    latitude: number;
    longitude: number;
};

export type RouteSample = GeoPoint & {
    /** Epoch milliseconds of the fix. */
    timestamp: number;
    /** Horizontal accuracy in metres, when the platform reports one. */
    accuracy: number | null;
    altitude: number | null;
    /** Instantaneous speed in m/s from the GPS chip, when available. */
    speed: number | null;
};

export type ActivitySplit = {
    splitIndex: number;
    distanceMeters: number;
    movingSeconds: number;
    elevationGainMeters: number | null;
};

const EARTH_RADIUS_METERS = 6_371_008.8;

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** Great-circle distance in metres between two coordinates. */
export function haversineMeters(from: GeoPoint, to: GeoPoint): number {
    const deltaLat = toRadians(to.latitude - from.latitude);
    const deltaLng = toRadians(to.longitude - from.longitude);
    const fromLat = toRadians(from.latitude);
    const toLat = toRadians(to.latitude);

    const a =
        Math.sin(deltaLat / 2) ** 2 +
        Math.cos(fromLat) * Math.cos(toLat) * Math.sin(deltaLng / 2) ** 2;

    return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(a)));
}

/* -------------------- POLYLINE ENCODING -------------------- */

/**
 * Google's encoded polyline algorithm at precision 5 (~1.1 m resolution).
 *
 * Used because a route is stored as one text column: a thousand points is about
 * 6 KB encoded against roughly 60 KB as JSON objects, and neither form is
 * queryable by Postgres anyway, so the compact one wins outright.
 */
export function encodePolyline(points: readonly GeoPoint[]): string {
    let previousLat = 0;
    let previousLng = 0;
    let encoded = "";

    for (const point of points) {
        const lat = Math.round(point.latitude * 1e5);
        const lng = Math.round(point.longitude * 1e5);
        encoded += encodeSignedNumber(lat - previousLat);
        encoded += encodeSignedNumber(lng - previousLng);
        previousLat = lat;
        previousLng = lng;
    }

    return encoded;
}

function encodeSignedNumber(value: number): string {
    let encodedValue = value < 0 ? ~(value << 1) : value << 1;
    let output = "";

    while (encodedValue >= 0x20) {
        output += String.fromCharCode((0x20 | (encodedValue & 0x1f)) + 63);
        encodedValue >>= 5;
    }

    output += String.fromCharCode(encodedValue + 63);
    return output;
}

export function decodePolyline(encoded: string): GeoPoint[] {
    const points: GeoPoint[] = [];
    let index = 0;
    let lat = 0;
    let lng = 0;

    while (index < encoded.length) {
        let shift = 0;
        let result = 0;
        let byte: number;

        do {
            byte = encoded.charCodeAt(index++) - 63;
            result |= (byte & 0x1f) << shift;
            shift += 5;
        } while (byte >= 0x20 && index < encoded.length);
        lat += result & 1 ? ~(result >> 1) : result >> 1;

        shift = 0;
        result = 0;
        do {
            byte = encoded.charCodeAt(index++) - 63;
            result |= (byte & 0x1f) << shift;
            shift += 5;
        } while (byte >= 0x20 && index < encoded.length);
        lng += result & 1 ? ~(result >> 1) : result >> 1;

        points.push({ latitude: lat / 1e5, longitude: lng / 1e5 });
    }

    return points;
}

/* -------------------- SIMPLIFICATION -------------------- */

/**
 * Ramer-Douglas-Peucker, with the perpendicular distance measured in metres on
 * a locally flat projection.
 *
 * This only ever *removes* recorded points that lie within `toleranceMeters` of
 * the line their neighbours already describe. It never moves a point, smooths a
 * corner, or interpolates between fixes -- what survives is a subset of what the
 * GPS actually reported, which is what lets the stored route still be called a
 * recording.
 */
export function simplifyRoute(
    points: readonly GeoPoint[],
    toleranceMeters = 4
): GeoPoint[] {
    if (points.length <= 2) {
        return [...points];
    }

    const keep = new Array<boolean>(points.length).fill(false);
    keep[0] = true;
    keep[points.length - 1] = true;

    // Iterative rather than recursive: a long ride can hold tens of thousands of
    // fixes, and a recursive pass over that depth risks a stack overflow on a
    // phone's JS engine.
    const stack: Array<[number, number]> = [[0, points.length - 1]];

    while (stack.length > 0) {
        const segment = stack.pop()!;
        const [startIndex, endIndex] = segment;
        if (endIndex <= startIndex + 1) {
            continue;
        }

        let furthestIndex = -1;
        let furthestDistance = 0;
        const start = points[startIndex]!;
        const end = points[endIndex]!;

        for (let index = startIndex + 1; index < endIndex; index += 1) {
            const distance = perpendicularDistanceMeters(points[index]!, start, end);
            if (distance > furthestDistance) {
                furthestDistance = distance;
                furthestIndex = index;
            }
        }

        if (furthestIndex !== -1 && furthestDistance > toleranceMeters) {
            keep[furthestIndex] = true;
            stack.push([startIndex, furthestIndex], [furthestIndex, endIndex]);
        }
    }

    return points.filter((_, index) => keep[index]);
}

function perpendicularDistanceMeters(
    point: GeoPoint,
    lineStart: GeoPoint,
    lineEnd: GeoPoint
): number {
    // Equirectangular projection around the segment start. Over the few hundred
    // metres a single segment spans, the error is far below GPS noise.
    const metersPerDegreeLat = 111_320;
    const metersPerDegreeLng =
        metersPerDegreeLat * Math.cos(toRadians(lineStart.latitude));

    const x = (point.longitude - lineStart.longitude) * metersPerDegreeLng;
    const y = (point.latitude - lineStart.latitude) * metersPerDegreeLat;
    const endX = (lineEnd.longitude - lineStart.longitude) * metersPerDegreeLng;
    const endY = (lineEnd.latitude - lineStart.latitude) * metersPerDegreeLat;

    const segmentLengthSquared = endX * endX + endY * endY;
    if (segmentLengthSquared === 0) {
        return Math.hypot(x, y);
    }

    const projection = Math.max(
        0,
        Math.min(1, (x * endX + y * endY) / segmentLengthSquared)
    );

    return Math.hypot(x - projection * endX, y - projection * endY);
}

/**
 * Simplifies until the route fits within `maxPoints`, loosening the tolerance
 * rather than truncating.
 *
 * Truncating would drop the end of the route; loosening keeps the whole shape
 * and only sheds detail, which is the right trade for a map preview.
 */
export function simplifyRouteToBudget(
    points: readonly GeoPoint[],
    maxPoints = 800,
    initialToleranceMeters = 4
): GeoPoint[] {
    let tolerance = initialToleranceMeters;
    let simplified = simplifyRoute(points, tolerance);

    while (simplified.length > maxPoints && tolerance < 500) {
        tolerance *= 2;
        simplified = simplifyRoute(points, tolerance);
    }

    return simplified;
}

/* -------------------- ROUTE STATISTICS -------------------- */

export type RouteBounds = {
    minLatitude: number;
    minLongitude: number;
    maxLatitude: number;
    maxLongitude: number;
};

export function getRouteBounds(points: readonly GeoPoint[]): RouteBounds | null {
    if (points.length === 0) {
        return null;
    }

    let minLatitude = Number.POSITIVE_INFINITY;
    let minLongitude = Number.POSITIVE_INFINITY;
    let maxLatitude = Number.NEGATIVE_INFINITY;
    let maxLongitude = Number.NEGATIVE_INFINITY;

    for (const point of points) {
        minLatitude = Math.min(minLatitude, point.latitude);
        minLongitude = Math.min(minLongitude, point.longitude);
        maxLatitude = Math.max(maxLatitude, point.latitude);
        maxLongitude = Math.max(maxLongitude, point.longitude);
    }

    return { minLatitude, minLongitude, maxLatitude, maxLongitude };
}

/**
 * A trailing remainder shorter than this is dropped rather than published as a
 * split. Twenty metres of leftover distance is not a split anyone wants to
 * read, and its pace is dominated by rounding.
 */
const MIN_TRAILING_SPLIT_METERS = 50;

/**
 * Per-kilometre splits, walked over the full sample set.
 *
 * When a kilometre boundary falls part-way through a segment -- which is the
 * normal case, and the only case when sampling is sparse -- that segment's
 * duration and climb are *divided* between the two splits in proportion to the
 * distance each one took. Crediting the whole segment to both sides is how the
 * splits end up summing to more time than the activity actually lasted, which
 * then shows up as a pace slower than the one that was run.
 *
 * The final split is whatever partial kilometre the activity ended on; the
 * detail screen labels it as partial rather than passing it off as a full
 * kilometre with a flattering pace.
 */
export function computeSplits(
    samples: readonly RouteSample[],
    splitMeters = 1000
): ActivitySplit[] {
    if (samples.length < 2) {
        return [];
    }

    const splits: ActivitySplit[] = [];
    let splitDistance = 0;
    let splitSeconds = 0;
    let splitElevationGain = 0;
    let sawAltitude = false;

    for (let index = 1; index < samples.length; index += 1) {
        const previous = samples[index - 1]!;
        const current = samples[index]!;
        const segmentDistance = haversineMeters(previous, current);
        const segmentSeconds = Math.max(
            0,
            (current.timestamp - previous.timestamp) / 1000
        );

        let segmentClimb = 0;
        if (previous.altitude !== null && current.altitude !== null) {
            sawAltitude = true;
            const climb = current.altitude - previous.altitude;
            // A 1 m floor: consumer GPS altitude jitters by several metres at
            // rest, and counting that as climbing inflates a flat route into a
            // hill workout.
            if (climb > 1) {
                segmentClimb = climb;
            }
        }

        // Whatever is left of this segment to hand out, and the time and climb
        // that go with it. Each completed split takes its share and leaves the
        // rest for the next one.
        let remaining = segmentDistance;
        let remainingSeconds = segmentSeconds;
        let remainingClimb = segmentClimb;

        while (splitDistance + remaining >= splitMeters) {
            const needed = splitMeters - splitDistance;
            const fraction = remaining > 0 ? needed / remaining : 0;
            const secondsForPortion = remainingSeconds * fraction;
            const climbForPortion = remainingClimb * fraction;

            splits.push({
                splitIndex: splits.length + 1,
                distanceMeters: splitMeters,
                movingSeconds: Math.round(splitSeconds + secondsForPortion),
                elevationGainMeters: sawAltitude
                    ? Math.round((splitElevationGain + climbForPortion) * 10) / 10
                    : null,
            });

            remaining -= needed;
            remainingSeconds -= secondsForPortion;
            remainingClimb -= climbForPortion;
            splitDistance = 0;
            splitSeconds = 0;
            splitElevationGain = 0;
        }

        splitDistance += remaining;
        splitSeconds += remainingSeconds;
        splitElevationGain += remainingClimb;
    }

    if (splitDistance >= MIN_TRAILING_SPLIT_METERS) {
        splits.push({
            splitIndex: splits.length + 1,
            distanceMeters: Math.round(splitDistance * 100) / 100,
            movingSeconds: Math.round(splitSeconds),
            elevationGainMeters: sawAltitude
                ? Math.round(splitElevationGain * 10) / 10
                : null,
        });
    }

    return splits;
}

export type ElevationTotals = {
    gainMeters: number;
    lossMeters: number;
};

/**
 * Cumulative climb and descent, or null when the device never reported usable
 * altitude. Null is the honest answer for a phone without a barometer that also
 * had no vertical fix -- zero would read as "flat", which is a claim.
 */
export function computeElevation(
    samples: readonly RouteSample[]
): ElevationTotals | null {
    const withAltitude = samples.filter((sample) => sample.altitude !== null);
    if (withAltitude.length < 2) {
        return null;
    }

    let gainMeters = 0;
    let lossMeters = 0;

    for (let index = 1; index < withAltitude.length; index += 1) {
        const delta =
            withAltitude[index]!.altitude! - withAltitude[index - 1]!.altitude!;
        if (delta > 1) gainMeters += delta;
        if (delta < -1) lossMeters += -delta;
    }

    return {
        gainMeters: Math.round(gainMeters * 10) / 10,
        lossMeters: Math.round(lossMeters * 10) / 10,
    };
}

/* -------------------- CALORIES -------------------- */

/** Population default when onboarding never recorded a body weight. */
export const DEFAULT_BODY_WEIGHT_KG = 70;

/**
 * Estimated kilocalories for a run or ride.
 *
 * Running uses the ACSM running VO2 equation on the flat; cycling uses the
 * Compendium of Physical Activity MET bands by speed. Both scale with body
 * mass, which is why `weightKg` is a parameter and not a constant.
 *
 * This is an estimate and is labelled as one everywhere it is shown. It is not
 * derived from heart rate, which the app does not have.
 */
export function estimateActivityCalories(input: {
    type: ActivityType;
    distanceMeters: number;
    movingSeconds: number;
    weightKg?: number | null;
}): number {
    const { type, distanceMeters, movingSeconds } = input;
    if (movingSeconds <= 0 || distanceMeters <= 0) {
        return 0;
    }

    const weightKg =
        input.weightKg && input.weightKg > 0
            ? input.weightKg
            : DEFAULT_BODY_WEIGHT_KG;
    const speedMetersPerSecond = distanceMeters / movingSeconds;
    const minutes = movingSeconds / 60;

    if (type === "run") {
        // VO2 (ml/kg/min) = 0.2 * speed(m/min) + 3.5 resting component.
        const speedMetersPerMinute = speedMetersPerSecond * 60;
        const vo2 = 0.2 * speedMetersPerMinute + 3.5;
        const kcalPerMinute = (vo2 * weightKg) / 1000 * 5;
        return Math.round(kcalPerMinute * minutes);
    }

    const met = getCyclingMet(speedMetersPerSecond * 3.6);
    const kcalPerMinute = (met * 3.5 * weightKg) / 200;
    return Math.round(kcalPerMinute * minutes);
}

function getCyclingMet(speedKph: number): number {
    if (speedKph < 16) return 4;
    if (speedKph < 19) return 6.8;
    if (speedKph < 22) return 8;
    if (speedKph < 25) return 10;
    if (speedKph < 30) return 12;
    return 15.8;
}

/* -------------------- FORMATTING -------------------- */

export function formatDistanceKm(meters: number): string {
    const km = meters / 1000;
    if (km < 10) {
        return km.toFixed(2);
    }
    return km.toFixed(1);
}

export function formatDuration(totalSeconds: number): string {
    const seconds = Math.max(0, Math.round(totalSeconds));
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainder = seconds % 60;

    if (hours > 0) {
        return `${hours}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
    }

    return `${minutes}:${String(remainder).padStart(2, "0")}`;
}

export function formatDurationCompact(totalSeconds: number): string {
    const seconds = Math.max(0, Math.round(totalSeconds));
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);

    if (hours > 0) {
        return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
    }

    if (minutes > 0) {
        return `${minutes} min`;
    }

    return `${seconds}s`;
}

/**
 * Pace as m:ss per kilometre. Returns null when there is no distance or no
 * moving time -- there is no pace to show, and "0:00 /km" would be a fabricated
 * number wearing the costume of a measurement.
 */
export function formatPace(
    distanceMeters: number,
    movingSeconds: number
): string | null {
    if (distanceMeters < 1 || movingSeconds <= 0) {
        return null;
    }

    const secondsPerKm = movingSeconds / (distanceMeters / 1000);
    // Above roughly 30 min/km the reading is noise from a stationary phone
    // rather than a pace anyone ran.
    if (!Number.isFinite(secondsPerKm) || secondsPerKm > 1800) {
        return null;
    }

    const minutes = Math.floor(secondsPerKm / 60);
    const seconds = Math.round(secondsPerKm % 60);

    if (seconds === 60) {
        return `${minutes + 1}:00`;
    }

    return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function formatPaceFromSeconds(secondsPerKm: number | null): string | null {
    if (secondsPerKm === null || !Number.isFinite(secondsPerKm) || secondsPerKm <= 0) {
        return null;
    }

    const minutes = Math.floor(secondsPerKm / 60);
    const seconds = Math.round(secondsPerKm % 60);

    if (seconds === 60) {
        return `${minutes + 1}:00`;
    }

    return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** Speed in km/h from metres per second. */
export function formatSpeedKph(metersPerSecond: number): string {
    return (Math.max(0, metersPerSecond) * 3.6).toFixed(1);
}

/**
 * The headline metric differs by discipline: runners read pace, cyclists read
 * speed. Returns null when neither can be stated honestly.
 */
export function getPrimaryTempo(
    type: ActivityType,
    distanceMeters: number,
    movingSeconds: number
): { value: string; unit: string } | null {
    if (type === "run") {
        const pace = formatPace(distanceMeters, movingSeconds);
        return pace ? { value: pace, unit: "/km" } : null;
    }

    if (movingSeconds <= 0 || distanceMeters <= 0) {
        return null;
    }

    return {
        value: formatSpeedKph(distanceMeters / movingSeconds),
        unit: "km/h",
    };
}
