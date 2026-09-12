import type { ActivityBounds } from "../../api/activity";
import type { GeoPoint } from "../../services/activity/activityMath";
import type { PaceStop, SplitMarker } from "./routeGeometry";

/**
 * The map's contract, shared by both implementations.
 *
 * Lives in its own module so the vector map and the raster fallback cannot
 * drift apart: the facade picks between them at runtime, and every caller has
 * to work against whichever it gets.
 */
export type RouteMapProps = {
    /** Route segments. A break between segments is a break in recording. */
    segments: GeoPoint[][];
    currentPoint?: GeoPoint | null;
    startPoint?: GeoPoint | null;
    endPoint?: GeoPoint | null;
    /** Pan, pinch and the recentre control. Off for previews inside cards. */
    interactive?: boolean;
    /** Keeps the newest point centred; ignored once the user pans. */
    followCurrent?: boolean;
    /**
     * Bump to ask the map to frame the whole route once.
     *
     * `followCurrent` otherwise suppresses route framing entirely, which is
     * right while a run is being watched live but wrong for a route that
     * arrived all at once -- a recording restored after the app was killed has
     * already happened, and centring on the newest fix leaves every earlier
     * kilometre off-screen. Ignored once the user has panned the map.
     */
    frameRouteToken?: number;
    /** Overrides the fitted framing, e.g. from a stored activity's bounds. */
    initialBounds?: ActivityBounds | null;
    height?: number;
    /**
     * Colours the route by pace. Ignored by the raster fallback, which has no
     * way to draw a gradient along a line.
     */
    paceStops?: PaceStop[];
    /** Numbered pins at each split boundary. Vector map only. */
    splitMarkers?: SplitMarker[];
    /** Draws the route on from start to finish when it first appears. */
    animateDraw?: boolean;
    /**
     * Fired when the user taps the recentre control.
     *
     * The map recentres on what it already has either way; this is the hook for
     * a caller that wants to take an explicit tap as permission to go and get a
     * fresher position, which is otherwise never acquired automatically.
     */
    onRecenter?: () => void;
    /** Hides the base layer, leaving the route on a plain surface. */
    hideTiles?: boolean;
    /** Offset in pixels from the bottom edge to anchor controls over bottom panels/sheets. */
    controlsBottomOffset?: number;
    style?: object;
};
