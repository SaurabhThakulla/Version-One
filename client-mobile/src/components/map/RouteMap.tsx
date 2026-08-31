import React from "react";

import RouteMapRaster from "./RouteMapRaster";
import type { RouteMapProps } from "./RouteMapProps";
import { isExpoGo } from "../../utils/runtimeEnvironment";

export type { RouteMapProps } from "./RouteMapProps";

/**
 * The route map: vector tiles where they can run, raster tiles where they
 * cannot.
 *
 * MapLibre is a native module, so it does not exist inside Expo Go. Rather than
 * crash the whole activity surface there, this falls back to the hand-rolled
 * raster map that predates it -- the same routes, drawn less well. Development
 * against `expo start --go` therefore still works; it just does not show the
 * real map, so judge the map itself from a dev or production build.
 *
 * `require` rather than a static import on purpose: a static one is resolved
 * when the module is first evaluated, which would pull the native module into
 * the Expo Go bundle and throw before this check ever ran.
 */
export default function RouteMap(props: RouteMapProps) {
    if (isExpoGo || props.hideTiles) {
        // hideTiles asks for a route on a plain surface, which is the raster
        // implementation's whole trick -- there is no basemap to hide on a
        // vector map, only a style to swap.
        return <RouteMapRaster {...props} />;
    }

    const RouteMapNative = require("./RouteMapNative")
        .default as React.ComponentType<RouteMapProps>;

    return <RouteMapNative {...props} />;
}
