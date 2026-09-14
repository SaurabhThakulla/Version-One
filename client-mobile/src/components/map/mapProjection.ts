import type { GeoPoint } from "../../services/activity/activityMath";
import type { ActivityBounds } from "../../api/activity";

/**
 * Web Mercator projection and XYZ tile maths.
 *
 * Pure functions with no React and no platform calls, so the awkward parts --
 * fitting a route to a viewport, working out which tiles cover it -- can be
 * reasoned about and tested without rendering anything.
 */

export const TILE_SIZE = 256;
export const MIN_ZOOM = 2;
export const MAX_ZOOM = 18;

export type PixelPoint = {
    x: number;
    y: number;
};

export type Viewport = {
    center: GeoPoint;
    /** Fractional zoom. Tiles render at `Math.floor(zoom)`, scaled to suit. */
    zoom: number;
    width: number;
    height: number;
};

const clampLatitude = (latitude: number) =>
    Math.max(-85.05112878, Math.min(85.05112878, latitude));

/** World pixel coordinates at the given zoom. */
export function project(point: GeoPoint, zoom: number): PixelPoint {
    const worldSize = TILE_SIZE * 2 ** zoom;
    const latitude = clampLatitude(point.latitude);
    const sinLatitude = Math.sin((latitude * Math.PI) / 180);

    return {
        x: ((point.longitude + 180) / 360) * worldSize,
        y:
            (0.5 -
                Math.log((1 + sinLatitude) / (1 - sinLatitude)) / (4 * Math.PI)) *
            worldSize,
    };
}

export function unproject(pixel: PixelPoint, zoom: number): GeoPoint {
    const worldSize = TILE_SIZE * 2 ** zoom;
    const longitude = (pixel.x / worldSize) * 360 - 180;
    const n = Math.PI - 2 * Math.PI * (pixel.y / worldSize);

    return {
        latitude: (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))),
        longitude,
    };
}

/** Screen position of a coordinate within the viewport. */
export function toScreen(point: GeoPoint, viewport: Viewport): PixelPoint {
    const projected = project(point, viewport.zoom);
    const center = project(viewport.center, viewport.zoom);

    return {
        x: projected.x - center.x + viewport.width / 2,
        y: projected.y - center.y + viewport.height / 2,
    };
}

export function boundsFromPoints(
    points: readonly GeoPoint[]
): ActivityBounds | null {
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
 * How much ground a map shows before it has a route to frame.
 *
 * Three kilometres across, centred on where you are. Small enough that the
 * streets around you are readable and large enough to contain the start of an
 * ordinary run, which is the two things the first view has to do. A zoom level
 * cannot promise either: the same number covers a different amount of ground at
 * every latitude and on every screen size.
 */
export const INITIAL_VIEW_METRES = 3000;

/** Metres per degree of latitude. Constant enough at this scale. */
const METRES_PER_DEGREE = 111_320;

/**
 * A square of `metres` on a side, centred on `point`.
 *
 * The longitude span is divided by cos(latitude) because degrees of longitude
 * converge towards the poles -- without it a box drawn in Kathmandu comes out
 * noticeably wider than it is tall. The cosine is floored so a position near a
 * pole produces an absurdly wide box rather than dividing by zero.
 */
export function boundsAround(
    point: GeoPoint,
    metres: number = INITIAL_VIEW_METRES
): ActivityBounds {
    const half = metres / 2;
    const latitudeDelta = half / METRES_PER_DEGREE;
    const longitudeDelta =
        half /
        (METRES_PER_DEGREE *
            Math.max(0.01, Math.cos((point.latitude * Math.PI) / 180)));

    return {
        minLatitude: point.latitude - latitudeDelta,
        maxLatitude: point.latitude + latitudeDelta,
        minLongitude: point.longitude - longitudeDelta,
        maxLongitude: point.longitude + longitudeDelta,
    };
}

export function boundsCenter(bounds: ActivityBounds): GeoPoint {
    return {
        latitude: (bounds.minLatitude + bounds.maxLatitude) / 2,
        longitude: (bounds.minLongitude + bounds.maxLongitude) / 2,
    };
}

/**
 * The highest zoom at which `bounds` still fits inside `width` x `height`,
 * leaving `padding` pixels of breathing room on each side.
 *
 * A single-point route (someone who pressed start and stopped) has zero extent,
 * which would divide to infinity; it falls back to a close street-level zoom.
 */
export function fitZoom(
    bounds: ActivityBounds,
    width: number,
    height: number,
    padding = 24
): number {
    const usableWidth = Math.max(1, width - padding * 2);
    const usableHeight = Math.max(1, height - padding * 2);

    const northWest = project(
        { latitude: bounds.maxLatitude, longitude: bounds.minLongitude },
        0
    );
    const southEast = project(
        { latitude: bounds.minLatitude, longitude: bounds.maxLongitude },
        0
    );

    const extentX = Math.abs(southEast.x - northWest.x);
    const extentY = Math.abs(southEast.y - northWest.y);

    if (extentX < 1e-9 && extentY < 1e-9) {
        return 16;
    }

    const zoomX = extentX > 0 ? Math.log2(usableWidth / extentX) : MAX_ZOOM;
    const zoomY = extentY > 0 ? Math.log2(usableHeight / extentY) : MAX_ZOOM;

    return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.min(zoomX, zoomY)));
}

export type TileDescriptor = {
    key: string;
    x: number;
    y: number;
    z: number;
    /** Screen position of the tile's top-left corner. */
    left: number;
    top: number;
    size: number;
};

/**
 * Tiles covering the viewport, plus a one-tile margin.
 *
 * The margin is what keeps the edges filled during a drag: the transform moves
 * on the UI thread and the tile grid is only recomputed when the gesture
 * settles, so without it the user would drag into blank space.
 */
export function getVisibleTiles(viewport: Viewport, margin = 1): TileDescriptor[] {
    const tileZoom = Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, Math.round(viewport.zoom))
    );
    // Tiles are square powers of two, so a fractional zoom is rendered by
    // scaling the nearest integer level rather than fetching a level that does
    // not exist.
    const scale = 2 ** (viewport.zoom - tileZoom);
    const scaledTileSize = TILE_SIZE * scale;

    const center = project(viewport.center, tileZoom);
    const halfWidth = viewport.width / 2 / scale;
    const halfHeight = viewport.height / 2 / scale;

    const minTileX = Math.floor((center.x - halfWidth) / TILE_SIZE) - margin;
    const maxTileX = Math.floor((center.x + halfWidth) / TILE_SIZE) + margin;
    const minTileY = Math.floor((center.y - halfHeight) / TILE_SIZE) - margin;
    const maxTileY = Math.floor((center.y + halfHeight) / TILE_SIZE) + margin;

    const tileCount = 2 ** tileZoom;
    const tiles: TileDescriptor[] = [];

    for (let tileY = minTileY; tileY <= maxTileY; tileY += 1) {
        // Latitude does not wrap: tiles above the north pole or below the south
        // pole simply do not exist.
        if (tileY < 0 || tileY >= tileCount) {
            continue;
        }

        for (let tileX = minTileX; tileX <= maxTileX; tileX += 1) {
            // Longitude does wrap, so a viewport straddling the antimeridian
            // pulls tiles from the other edge of the world rather than showing
            // a gap.
            const wrappedX = ((tileX % tileCount) + tileCount) % tileCount;

            tiles.push({
                key: `${tileZoom}/${wrappedX}/${tileY}/${tileX}`,
                x: wrappedX,
                y: tileY,
                z: tileZoom,
                left:
                    (tileX * TILE_SIZE - center.x) * scale + viewport.width / 2,
                top: (tileY * TILE_SIZE - center.y) * scale + viewport.height / 2,
                size: scaledTileSize,
            });
        }
    }

    return tiles;
}

/**
 * Moves the viewport centre by a screen-pixel offset, as produced by a drag.
 */
export function panViewport(
    viewport: Viewport,
    deltaX: number,
    deltaY: number
): GeoPoint {
    const center = project(viewport.center, viewport.zoom);
    return unproject(
        { x: center.x - deltaX, y: center.y - deltaY },
        viewport.zoom
    );
}

export function clampZoom(zoom: number): number {
    return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
}
