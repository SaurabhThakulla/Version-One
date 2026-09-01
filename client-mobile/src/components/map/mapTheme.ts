/**
 * Basemap styles and route colours for the vector map.
 *
 * Kept out of the component so the two things that decide how the map *looks*
 * -- which basemap it draws and what the route is painted with -- sit together
 * and can be changed without reading any MapLibre code.
 */

/**
 * Vector style URLs.
 *
 * `liberty` rather than `positron`: positron is a near-monochrome cartographic
 * base, and while it does let the route line dominate, it reads as an atlas
 * plate rather than as the street map people expect to navigate by. Liberty
 * keeps the familiar OpenStreetMap colouring -- green parks, blue water, roads
 * that look like roads -- which is what the raster basemap this replaced was
 * showing.
 *
 * Both are overridable by env, so switching back is a config change rather than
 * a release: set EXPO_PUBLIC_MAP_STYLE_URL to
 * https://tiles.openfreemap.org/styles/positron to restore the muted base.
 *
 * Point these at a provider you have an agreement with before shipping serious
 * traffic; OpenFreeMap is donation-funded and offers no SLA.
 */
export const MAP_STYLE_URL_LIGHT =
    process.env.EXPO_PUBLIC_MAP_STYLE_URL?.trim() ||
    "https://tiles.openfreemap.org/styles/liberty";

export const MAP_STYLE_URL_DARK =
    process.env.EXPO_PUBLIC_MAP_STYLE_URL_DARK?.trim() ||
    "https://tiles.openfreemap.org/styles/dark";

export const getMapStyleUrl = (scheme: "light" | "dark") =>
    scheme === "dark" ? MAP_STYLE_URL_DARK : MAP_STYLE_URL_LIGHT;

/**
 * The route line.
 *
 * A warm orange over a light casing, sized so it stays readable at the zoom a
 * whole activity is framed at. The casing is what keeps it legible where the
 * route crosses dark parkland or a motorway on the base layer.
 */
export const ROUTE_COLOR = "#FC5200";
export const ROUTE_WIDTH = 5;
export const ROUTE_CASING_WIDTH = 9;
export const ROUTE_CASING_COLOR_LIGHT = "#FFFFFF";
export const ROUTE_CASING_COLOR_DARK = "#0B0B0B";

export const getRouteCasingColor = (scheme: "light" | "dark") =>
    scheme === "dark" ? ROUTE_CASING_COLOR_DARK : ROUTE_CASING_COLOR_LIGHT;

/**
 * Pace gradient ramp, slowest to fastest.
 *
 * Deliberately a single hue family rather than a rainbow: the point is to read
 * "this stretch was slower than that one" at a glance, and a red-to-green ramp
 * makes an easy climb look like a failure. Purple through orange to yellow
 * keeps the route recognisable as one line.
 */
export const PACE_RAMP = [
    "#5B2C8D",
    "#B02A6E",
    "#E4572E",
    "#F79824",
    "#FFD166",
] as const;

/** Colour for a normalised pace intensity, 0 = slowest, 1 = fastest. */
export function paceColor(intensity: number): string {
    const clamped = Math.max(0, Math.min(1, intensity));
    const index = Math.round(clamped * (PACE_RAMP.length - 1));
    return PACE_RAMP[index] ?? ROUTE_COLOR;
}

export const START_MARKER_COLOR = "#16A34A";
export const FINISH_MARKER_COLOR = "#DC2626";
