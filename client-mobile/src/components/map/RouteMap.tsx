import React from "react";

import RouteMapRaster from "./RouteMapRaster";
import type { RouteMapProps } from "./RouteMapProps";
import { isExpoGo } from "../../utils/runtimeEnvironment";

export type { RouteMapProps } from "./RouteMapProps";

export default function RouteMap(props: RouteMapProps) {
    // No basemap asked for: the SVG map draws the route on a plain surface, and
    // neither MapLibre nor a WebView earns its cost for that.
    if (props.hideTiles) {
        return <RouteMapRaster {...props} />;
    }

    // Expo Go has no MapLibre native module. It does have a WebView, and
    // MapLibre GL JS reads the same style object the native map does, so the
    // sandbox draws the real basemap rather than a filtered raster stand-in.
    if (isExpoGo) {
        const RouteMapWeb = require("./RouteMapWeb").default as typeof RouteMapRaster;

        return <RouteMapWeb {...props} />;
    }

    // The default export of the native layer is not assignable to RouteMapRaster
    // (different generic constraints on MapView), so we cast the function reference
    // before returning.
    const RouteMapNative = require("./RouteMapNative").default as typeof RouteMapRaster;

    return <RouteMapNative {...props} />;
}
