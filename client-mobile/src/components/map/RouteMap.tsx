import React from "react";

import RouteMapRaster from "./RouteMapRaster";
import type { RouteMapProps } from "./RouteMapProps";
import { isExpoGo } from "../../utils/runtimeEnvironment";

export type { RouteMapProps } from "./RouteMapProps";

export default function RouteMap(props: RouteMapProps) {
    if (isExpoGo || props.hideTiles) {
        return <RouteMapRaster {...props} />;
    }

    // The default export of the native layer is not assignable to RouteMapRaster
    // (different generic constraints on MapView), so we cast the function reference
    // before returning.
    const RouteMapNative = require("./RouteMapNative").default as typeof RouteMapRaster;

    return <RouteMapNative {...props} />;
}
