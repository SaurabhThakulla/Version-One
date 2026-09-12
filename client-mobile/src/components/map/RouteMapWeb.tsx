import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";

import RouteMapRaster from "./RouteMapRaster";
import { paceColor } from "./mapTheme";
import {
    INITIAL_VIEW_METRES,
    boundsAround,
    boundsFromPoints,
} from "./mapProjection";
import type { ActivityBounds } from "../../api/activity";
import type { RouteMapProps } from "./RouteMapProps";
import { ROUTE_MAP_WEB_PAGE } from "./routeMapWebPage";
import { toLngLat, type PaceStop, type SplitMarker } from "./routeGeometry";
import { GROUND } from "./routeMapStyle";
import { colors, createThemedStyles, fonts, radii, spacing } from "../../styling/theme";

const NO_PACE_STOPS: PaceStop[] = [];
const NO_SPLIT_MARKERS: SplitMarker[] = [];

/**
 * The route map for Expo Go.
 *
 * Expo Go has no MapLibre native module, so the sandbox used to fall back to a
 * hand-rolled raster tile map -- a light OpenStreetMap image that no amount of
 * filtering turns into the app's basemap, because a PNG does not say which of
 * its pixels are parkland and which are a trail. This runs MapLibre GL JS in a
 * WebView instead, pointed at the same style object the native map uses, so
 * what Expo Go draws is the real map rather than a resemblance of it.
 *
 * The division of labour is deliberate: the WebView owns the basemap, the route
 * and anything pinned to a coordinate, and React Native owns every control
 * layered over it. The chrome is then literally the same code as the native
 * map's, which is what keeps the two from drifting apart.
 *
 * This is a development convenience and nothing more. Real builds get
 * RouteMapNative, and none of this ships to a user.
 */
export default function RouteMapWeb(props: RouteMapProps) {
    const {
        segments,
        currentPoint = null,
        startPoint = null,
        endPoint = null,
        interactive = false,
        followCurrent = false,
        frameRouteToken = 0,
        initialBounds = null,
        height = 260,
        paceStops = NO_PACE_STOPS,
        splitMarkers = NO_SPLIT_MARKERS,
        animateDraw = false,
        onRecenter,
        style,
    } = props;
    const webRef = useRef<WebView>(null);
    const framedTokenRef = useRef(frameRouteToken);

    // Set once the user moves the map themselves. Auto-framing then stands
    // down: nothing is more annoying than a map that snaps back while you are
    // trying to look at part of your route.
    const [userControlled, setUserControlled] = useState(false);
    // Injecting before the page has defined window.routeMap is a silent no-op,
    // so every push waits for the page to say it is up.
    const [ready, setReady] = useState(false);
    // The page fetches its renderer from a CDN, which is one more thing that
    // can be unreachable than a native map has. See the fallback at the bottom.
    const [rendererFailed, setRendererFailed] = useState(false);

    const allPoints = useMemo(() => segments.flat(), [segments]);
    const routeBounds = useMemo(
        () => initialBounds ?? boundsFromPoints(allPoints),
        [allPoints, initialBounds]
    );

    const run = useCallback((script: string) => {
        // The trailing `true` keeps the WebView from warning about a script
        // whose last expression is not serialisable.
        webRef.current?.injectJavaScript(`${script}; true;`);
    }, []);

    /**
     * Everything about the route, as one payload.
     *
     * Kept apart from the live position below because this is the expensive
     * half: a recorded hour is thousands of coordinates, and re-serialising all
     * of them on every GPS fix would spend the whole second between fixes doing
     * it. This changes when the route does; the position changes every second.
     */
    const routePayload = useMemo(
        () =>
            JSON.stringify({
                segments: segments
                    .filter((segment) => segment.length > 1)
                    .map((segment) => toLngLat(segment)),
                paceStops,
                splitMarkers,
                startPoint: startPoint
                    ? [startPoint.longitude, startPoint.latitude]
                    : null,
                endPoint: endPoint ? [endPoint.longitude, endPoint.latitude] : null,
                interactive,
                animateDraw,
            }),
        [animateDraw, endPoint, interactive, paceStops, segments, splitMarkers, startPoint]
    );

    useEffect(() => {
        if (ready) {
            run(`window.routeMap.setState(${routePayload})`);
        }
    }, [ready, routePayload, run]);

    useEffect(() => {
        if (!ready) {
            return;
        }

        const point = currentPoint
            ? `[${currentPoint.longitude}, ${currentPoint.latitude}]`
            : "null";
        run(`window.routeMap.setState({ currentPoint: ${point} })`);
    }, [currentPoint, ready, run]);

    /* -------------------- camera -------------------- */

    /**
     * Keeps the live position centred, and nothing else.
     *
     * Deliberately does not set a zoom: this runs on every GPS fix, and
     * re-setting the zoom a second apart would drag the map back out from
     * wherever the user had pinched to, over and over, for the whole run.
     */
    useEffect(() => {
        if (!ready || !followCurrent || !currentPoint || userControlled) {
            return;
        }

        run(
            `window.routeMap.follow([${currentPoint.longitude}, ${currentPoint.latitude}])`
        );
    }, [currentPoint, followCurrent, ready, run, userControlled]);

    const fitBoundsScript = useCallback(
        (bounds: ActivityBounds) =>
            `window.routeMap.fitRoute([[${bounds.minLongitude}, ${bounds.minLatitude}], [${bounds.maxLongitude}, ${bounds.maxLatitude}]])`,
        []
    );

    const fitScript = useMemo(
        () => (routeBounds ? fitBoundsScript(routeBounds) : null),
        [fitBoundsScript, routeBounds]
    );

    /**
     * The first view: a fixed box of ground around where you are.
     *
     * The page opens on the whole world, because a map has to open on something
     * and it does not know where you are yet. Every other camera move here only
     * re-centres -- deliberately, so a GPS fix cannot yank the zoom out from
     * under a user mid-pinch -- which means without this the world is what you
     * keep looking at until a route exists to fit.
     *
     * Following wins over fitting for this one move. On the hub and during a
     * recording the question is "where am I", and framing last week's route
     * because it happens to be loaded answers a question nobody asked.
     */
    const hasFramedRef = useRef(false);

    useEffect(() => {
        if (!ready || hasFramedRef.current || userControlled) {
            return;
        }

        const bounds =
            followCurrent && currentPoint
                ? boundsAround(currentPoint, INITIAL_VIEW_METRES)
                : routeBounds ??
                  (currentPoint
                      ? boundsAround(currentPoint, INITIAL_VIEW_METRES)
                      : null);

        if (!bounds) {
            return;
        }

        hasFramedRef.current = true;
        run(fitBoundsScript(bounds));
    }, [
        currentPoint,
        fitBoundsScript,
        followCurrent,
        ready,
        routeBounds,
        run,
        userControlled,
    ]);

    /** Frames a finished route once its shape is known. */
    useEffect(() => {
        if (!ready || userControlled || followCurrent || !fitScript) {
            return;
        }

        run(fitScript);
    }, [fitScript, followCurrent, ready, run, userControlled]);

    /**
     * Frames the whole route once when the caller asks, even while following.
     *
     * The effect above stands down under `followCurrent`, which is correct for
     * a route growing under a moving camera but leaves a restored recording
     * off-screen: the app is relaunched, the camera settles on the newest fix,
     * and everything recorded before the relaunch sits outside the viewport.
     */
    useEffect(() => {
        if (frameRouteToken === framedTokenRef.current || !ready || !fitScript) {
            return;
        }

        framedTokenRef.current = frameRouteToken;

        // Consumed either way: once the user owns the camera, a framing request
        // that arrived earlier must not fire at them later.
        if (userControlled) {
            return;
        }

        run(fitScript);
    }, [fitScript, frameRouteToken, ready, run, userControlled]);

    /**
     * The recentre control, which unlike the effects above is an explicit ask
     * and so is allowed to set a zoom.
     *
     * Following the live position is a stronger intent than framing the route:
     * on a run, and on the hub map, "recentre" means "put me back in the
     * middle", not "zoom out to everywhere I have been".
     */
    const handleRecenter = useCallback(() => {
        setUserControlled(false);
        onRecenter?.();

        if (followCurrent && currentPoint) {
            run(fitBoundsScript(boundsAround(currentPoint, INITIAL_VIEW_METRES)));
            return;
        }

        if (fitScript) {
            run(fitScript);
            return;
        }

        if (currentPoint) {
            run(fitBoundsScript(boundsAround(currentPoint, INITIAL_VIEW_METRES)));
        }
    }, [currentPoint, fitBoundsScript, fitScript, followCurrent, onRecenter, run]);

    const handleMessage = useCallback((event: WebViewMessageEvent) => {
        let message: { type?: string; message?: string };

        try {
            message = JSON.parse(event.nativeEvent.data);
        } catch {
            return;
        }

        if (message.type === "ready") {
            setReady(true);
            return;
        }

        if (message.type === "userInteraction") {
            setUserControlled(true);
            return;
        }

        if (message.type === "error") {
            // Tile and glyph errors are noise -- the map is up and drawing.
            // A missing renderer is not: there is no map at all, and something
            // has to be shown instead.
            if (message.message?.includes("maplibre-gl failed to load")) {
                setRendererFailed(true);
            }

            if (__DEV__) {
                // The WebView's console goes nowhere the packager can see, and
                // this component only ever runs in development anyway.
                console.warn(`[RouteMapWeb] ${message.message}`);
            }
        }
    }, []);

    /*
     * No renderer, so no map: fall back to the raster tile map.
     *
     * It looks like a tinted photograph of a light map rather than the real
     * style, which is exactly why it is not the default any more -- but a
     * rough map beats an empty rectangle when the CDN is unreachable.
     */
    if (rendererFailed) {
        return <RouteMapRaster {...props} />;
    }

    return (
        <View style={[styles.container, { height }, style]}>
            <WebView
                ref={webRef}
                source={{ html: ROUTE_MAP_WEB_PAGE }}
                originWhitelist={["*"]}
                style={styles.web}
                // The page paints its own ground; without this the WebView
                // flashes white on every mount before the map draws.
                containerStyle={styles.web}
                onMessage={handleMessage}
                javaScriptEnabled
                domStorageEnabled
                // The map is the scrollable thing, not the document around it.
                scrollEnabled={false}
                overScrollMode="never"
                bounces={false}
                // Non-interactive previews must not swallow the parent's
                // scrolling, and MapLibre's own handlers are disabled to match.
                pointerEvents={interactive ? "auto" : "none"}
                setSupportMultipleWindows={false}
                allowsInlineMediaPlayback
                androidLayerType="hardware"
                /*
                 * What makes this map work without a network.
                 *
                 * Everything the page needs arrives over HTTP -- the renderer
                 * from a pinned, immutable CDN URL, the vector tiles from
                 * OpenFreeMap -- and the default cache mode asks the network
                 * first, which offline means failing rather than reaching for
                 * the copy already on disk. Preferring the cache gives the
                 * WebView the same property the native map gets from its
                 * ambient tile cache: ground you have already looked at draws
                 * again with the radio off.
                 *
                 * Staleness is not a risk worth trading for here. The renderer
                 * URL carries a version, so a different one is a different URL,
                 * and a basemap a few weeks old is still a basemap.
                 */
                cacheMode="LOAD_CACHE_ELSE_NETWORK"
            />

            {allPoints.length === 0 && !currentPoint ? (
                <View style={styles.emptyState} pointerEvents="none">
                    <Ionicons name="navigate-outline" size={22} color={colors.textMuted} />
                    <Text style={styles.emptyText}>Waiting for GPS</Text>
                </View>
            ) : null}

            {interactive ? (
                <View
                    style={[
                        styles.controls,
                        props.controlsBottomOffset !== undefined
                            ? { bottom: props.controlsBottomOffset }
                            : null,
                    ]}
                >
                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={
                            followCurrent && currentPoint
                                ? "Recentre on your position"
                                : "Recentre on route"
                        }
                        style={styles.controlButton}
                        onPress={handleRecenter}
                    >
                        <Ionicons name="locate" size={20} color={colors.text} />
                    </TouchableOpacity>
                </View>
            ) : null}

            {/* The ramp only means anything next to the line it explains. */}
            {paceStops.length >= 2 ? (
                <View style={styles.legend} pointerEvents="none">
                    <Text style={styles.legendLabel}>slower</Text>
                    <View style={styles.legendRamp}>
                        {[0, 0.25, 0.5, 0.75, 1].map((intensity) => (
                            <View
                                key={intensity}
                                style={[
                                    styles.legendSwatch,
                                    { backgroundColor: paceColor(intensity) },
                                ]}
                            />
                        ))}
                    </View>
                    <Text style={styles.legendLabel}>faster</Text>
                </View>
            ) : null}
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    container: {
        width: "100%",
        borderRadius: radii.card,
        overflow: "hidden",
        backgroundColor: GROUND,
    },
    web: {
        flex: 1,
        backgroundColor: GROUND,
    },
    emptyState: {
        ...StyleSheet.absoluteFill,
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
    },
    emptyText: {
        color: colors.textMuted,
        fontFamily: fonts.label,
        fontSize: 12,
    },
    controls: {
        position: "absolute",
        bottom: spacing.md,
        right: spacing.sm,
        gap: spacing.xs,
    },
    controlButton: {
        width: 40,
        height: 40,
        borderRadius: radii.small,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
    },
    legend: {
        position: "absolute",
        left: spacing.sm,
        bottom: spacing.sm,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: spacing.sm,
        paddingVertical: 5,
        borderRadius: radii.pill,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
    },
    legendRamp: {
        flexDirection: "row",
        borderRadius: radii.pill,
        overflow: "hidden",
    },
    legendSwatch: {
        width: 12,
        height: 6,
    },
    legendLabel: {
        color: colors.textMuted,
        fontFamily: fonts.label,
        fontSize: 9,
    },
}));
