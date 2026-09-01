import type { StyleSpecification } from "@maplibre/maplibre-react-native";

import { ROUTE_MAP_STYLE } from "./routeMapStyle";

/**
 * Basemap styles and route colours for the route maps.
 *
 * Kept out of the component so the two things that decide how the map *looks*
 * -- which basemap it draws and what the route is painted with -- sit together
 * and can be changed without reading any MapLibre code.
 */

/**
 * The basemap.
 *
 * A style object rather than a hosted URL: the look is a dark teal ground with
 * pale roads, green parkland and tan trails over it, and no free hosted style
 * paints that. See routeMapStyle for why it is declared rather than recoloured.
 *
 * One basemap, not one per app theme. The route line is drawn for a dark
 * ground, so a light basemap under it is not a variant, it is a different map.
 *
 * `EXPO_PUBLIC_MAP_STYLE_URL` still overrides with a hosted style URL, which is
 * the escape hatch for pointing at a provider you have an agreement with.
 */
export const getMapStyle = (): string | StyleSpecification =>
    process.env.EXPO_PUBLIC_MAP_STYLE_URL?.trim() || ROUTE_MAP_STYLE;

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
export const ROUTE_CASING_COLOR = "#0B0B0B";

export const getRouteCasingColor = () => ROUTE_CASING_COLOR;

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
