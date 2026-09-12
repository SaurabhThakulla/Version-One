import { Ionicons } from "@expo/vector-icons";
import {
    Camera,
    GeoJSONSource,
    Layer,
    Map,
    Marker,
    OfflineManager,
    type CameraRef,
} from "@maplibre/maplibre-react-native";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import {
    FINISH_MARKER_COLOR,
    ROUTE_CASING_WIDTH,
    ROUTE_COLOR,
    ROUTE_WIDTH,
    START_MARKER_COLOR,
    getMapStyle,
    getRouteCasingColor,
    paceColor,
} from "./mapTheme";
import {
    lastPointOf,
    segmentsPrefix,
    toLngLat,
    type PaceStop,
    type SplitMarker,
} from "./routeGeometry";
import {
    INITIAL_VIEW_METRES,
    boundsAround,
    boundsFromPoints,
} from "./mapProjection";
import type { RouteMapProps } from "./RouteMapProps";
import { colors, createThemedStyles, fonts, radii, spacing } from "../../styling/theme";

/** How long the draw-on reveal takes. Long enough to watch, short enough to sit through. */
const DRAW_DURATION_MS = 1500;

/**
 * What the camera shows when there is a position but no route to frame.
 *
 * A box of ground rather than a zoom level: the same zoom covers a different
 * amount of the world at every latitude, and "three kilometres across" is the
 * thing actually being promised. See boundsAround.
 */
const asFitBounds = (bounds: {
    minLongitude: number;
    minLatitude: number;
    maxLongitude: number;
    maxLatitude: number;
}) =>
    [
        bounds.minLongitude,
        bounds.minLatitude,
        bounds.maxLongitude,
        bounds.maxLatitude,
    ] as [number, number, number, number];

const NO_PACE_STOPS: PaceStop[] = [];
const NO_SPLIT_MARKERS: SplitMarker[] = [];

/**
 * Ambient tile cache size, in bytes.
 *
 * MapLibre caches every tile it fetches and serves repeat views from disk, so
 * reopening the hub on a route you have already looked at costs no network at
 * all. The default allowance is modest for a map people return to daily; 96MB
 * holds a home city at useful zooms without being the largest thing on the
 * device.
 *
 * Raised once per process rather than per mount -- the call erases resources
 * when the size shrinks, so it is not free.
 */
const AMBIENT_CACHE_BYTES = 96 * 1024 * 1024;

let ambientCacheConfigured = false;

function configureAmbientCache(): void {
    if (ambientCacheConfigured) {
        return;
    }

    ambientCacheConfigured = true;
    void OfflineManager.setMaximumAmbientCacheSize(AMBIENT_CACHE_BYTES).catch(
        () => {
            // An unavailable cache is not worth failing a map over; MapLibre
            // falls back to its own default.
            ambientCacheConfigured = false;
        }
    );
}

/** Breathing room around a fitted route, in points, on every side. */
const FIT_PADDING = {
    top: 48,
    right: 48,
    bottom: 48,
    left: 48,
} as const;

/**
 * The route map, drawn on vector tiles.
 *
 * Replaces a hand-rolled raster tile map: labels stay crisp at every zoom,
 * pan and pinch run on the native map rather than committing when the gesture
 * ends, and the basemap is a muted style the route can sit on top of instead of
 * competing with.
 */
export default function RouteMapNative({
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
    controlsBottomOffset,
    style,
}: RouteMapProps) {
    const cameraRef = useRef<CameraRef>(null);
    const framedTokenRef = useRef(frameRouteToken);

    useEffect(configureAmbientCache, []);

    // Set once the user moves the map themselves. Auto-framing then stands
    // down: nothing is more annoying than a map that snaps back while you are
    // trying to look at part of your route.
    const [userControlled, setUserControlled] = useState(false);
    const [drawProgress, setDrawProgress] = useState(animateDraw ? 0 : 1);

    const allPoints = useMemo(() => segments.flat(), [segments]);
    const routeBounds = useMemo(
        () => initialBounds ?? boundsFromPoints(allPoints),
        [allPoints, initialBounds]
    );

    /* -------------------- draw-on animation -------------------- */

    useEffect(() => {
        if (!animateDraw || allPoints.length < 2) {
            setDrawProgress(1);
            return;
        }

        setDrawProgress(0);
        let frame = 0;
        const startedAt = Date.now();

        // Driven from elapsed time rather than a frame counter so the reveal
        // takes the same wall-clock time on a slow device as on a fast one.
        const step = () => {
            const elapsed = Date.now() - startedAt;
            const progress = Math.min(1, elapsed / DRAW_DURATION_MS);
            setDrawProgress(progress);

            if (progress < 1) {
                frame = requestAnimationFrame(step);
            }
        };

        frame = requestAnimationFrame(step);
        return () => cancelAnimationFrame(frame);
    }, [allPoints.length, animateDraw]);

    const visibleSegments = useMemo(
        () => (drawProgress >= 1 ? segments : segmentsPrefix(segments, drawProgress)),
        [drawProgress, segments]
    );

    /* -------------------- geometry -------------------- */

    const routeShape = useMemo(
        () => ({
            type: "FeatureCollection" as const,
            features: visibleSegments
                .filter((segment) => segment.length > 1)
                .map((segment) => ({
                    type: "Feature" as const,
                    properties: {},
                    geometry: {
                        type: "LineString" as const,
                        coordinates: toLngLat(segment),
                    },
                })),
        }),
        [visibleSegments]
    );

    const hasRoute = routeShape.features.length > 0;

    /**
     * The gradient expression, or null for a plain line.
     *
     * `line-gradient` needs `lineMetrics` on the source and refuses to render
     * at all if a single stop is out of order, which is why the stops are built
     * and validated in routeGeometry rather than assembled here.
     */
    const lineGradient = useMemo(() => {
        if (paceStops.length < 2) {
            return null;
        }

        return [
            "interpolate",
            ["linear"],
            ["line-progress"],
            ...paceStops.flatMap((stop) => [stop.offset, paceColor(stop.intensity)]),
        ];
    }, [paceStops]);

    // The head of the line while it draws, so the reveal has something leading
    // it rather than just growing.
    const drawHead = useMemo(
        () => (drawProgress < 1 ? lastPointOf(visibleSegments) : null),
        [drawProgress, visibleSegments]
    );

    /* -------------------- camera -------------------- */

    /**
     * Keeps the live position centred, and nothing else.
     *
     * Deliberately does not pass a zoom: this runs on every GPS fix, and
     * re-setting the zoom a second apart would drag the map back out from
     * wherever the user had pinched to, over and over, for the whole run.
     */
    useEffect(() => {
        if (!followCurrent || !currentPoint || userControlled) {
            return;
        }

        cameraRef.current?.flyTo({
            center: [currentPoint.longitude, currentPoint.latitude],
            duration: 400,
            easing: "linear",
        });
    }, [currentPoint, followCurrent, userControlled]);

    /**
     * The first view: a fixed box of ground around where you are.
     *
     * Every other camera move below only re-centres -- deliberately, so a GPS
     * fix cannot yank the zoom out from under a user mid-pinch -- so without
     * this the map keeps whatever it opened on until a route exists to fit.
     *
     * Following wins over fitting for this one move. On the hub and during a
     * recording the question is "where am I", and framing last week's route
     * because it happens to be loaded answers a question nobody asked.
     */
    const hasFramedRef = useRef(false);

    useEffect(() => {
        if (hasFramedRef.current || userControlled) {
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
        cameraRef.current?.fitBounds(asFitBounds(bounds), {
            padding: FIT_PADDING,
            duration: 0,
        });
    }, [currentPoint, followCurrent, routeBounds, userControlled]);

    /**
     * Frames a finished route once its shape is known.
     *
     * Reads the full route rather than the part drawn so far, so the camera
     * settles once at the start of the reveal instead of zooming out behind the
     * line as it grows.
     */
    useEffect(() => {
        if (userControlled || followCurrent || !routeBounds) {
            return;
        }

        cameraRef.current?.fitBounds(
            [
                routeBounds.minLongitude,
                routeBounds.minLatitude,
                routeBounds.maxLongitude,
                routeBounds.maxLatitude,
            ],
            { padding: FIT_PADDING, duration: 600 }
        );
    }, [followCurrent, routeBounds, userControlled]);

    /**
     * Frames the whole route once when the caller asks, even while following.
     *
     * The effect above stands down under `followCurrent`, which is correct for
     * a route growing under a moving camera but leaves a restored recording
     * off-screen: the app is relaunched, the camera settles on the newest fix,
     * and everything recorded before the relaunch sits outside the viewport.
     * The token is consumed once the geometry exists, so a caller that bumps it
     * before the route has loaded still gets its framing.
     */
    useEffect(() => {
        if (frameRouteToken === framedTokenRef.current || !routeBounds) {
            return;
        }

        framedTokenRef.current = frameRouteToken;

        // Consumed either way: once the user owns the camera, a framing request
        // that arrived earlier must not fire at them later.
        if (userControlled) {
            return;
        }

        cameraRef.current?.fitBounds(
            [
                routeBounds.minLongitude,
                routeBounds.minLatitude,
                routeBounds.maxLongitude,
                routeBounds.maxLatitude,
            ],
            { padding: FIT_PADDING, duration: 600 }
        );
    }, [frameRouteToken, routeBounds, userControlled]);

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

        const camera = cameraRef.current;
        if (!camera) {
            return;
        }

        if (followCurrent && currentPoint) {
            camera.fitBounds(
                asFitBounds(boundsAround(currentPoint, INITIAL_VIEW_METRES)),
                { padding: FIT_PADDING, duration: 600 }
            );
            return;
        }

        if (routeBounds) {
            camera.fitBounds(
                [
                    routeBounds.minLongitude,
                    routeBounds.minLatitude,
                    routeBounds.maxLongitude,
                    routeBounds.maxLatitude,
                ],
                { padding: FIT_PADDING, duration: 600 }
            );
            return;
        }

        if (currentPoint) {
            camera.fitBounds(
                asFitBounds(boundsAround(currentPoint, INITIAL_VIEW_METRES)),
                { padding: FIT_PADDING, duration: 600 }
            );
        }
    }, [currentPoint, followCurrent, onRecenter, routeBounds]);

    const initialViewState = useMemo(() => {
        if (routeBounds) {
            return {
                bounds: [
                    routeBounds.minLongitude,
                    routeBounds.minLatitude,
                    routeBounds.maxLongitude,
                    routeBounds.maxLatitude,
                ] as [number, number, number, number],
                padding: FIT_PADDING,
            };
        }

        if (currentPoint) {
            return {
                bounds: asFitBounds(
                    boundsAround(currentPoint, INITIAL_VIEW_METRES)
                ),
                padding: FIT_PADDING,
            };
        }

        // Nothing to frame yet. The effect above takes over the moment a
        // position or a route arrives.
        return { zoom: 2 };
        // Only the first value is used, so this deliberately does not track
        // later changes -- the camera effect above owns those.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const casingColor = getRouteCasingColor();

    return (
        <View style={[styles.container, { height }, style]}>
            <Map
                style={StyleSheet.absoluteFill}
                mapStyle={getMapStyle()}
                // Rotation and pitch are off by default: a route read against
                // north is easier to match to the world, and a tilted fitness
                // map is decoration rather than information.
                dragPan={interactive}
                touchZoom={interactive}
                doubleTapZoom={interactive}
                doubleTapHoldZoom={interactive}
                touchRotate={false}
                touchPitch={false}
                compass={false}
                scaleBar={false}
                attribution
                attributionPosition={{ bottom: 8, right: 8 }}
                logo={false}
                // Fires once as the gesture *begins*, which is the point.
                // Waiting for onRegionDidChange left a window where a GPS fix
                // landing mid-drag still counted as "not user controlled" and
                // flew the camera back under the user's thumb.
                onRegionWillChange={(event) => {
                    if (event.nativeEvent.userInteraction) {
                        setUserControlled(true);
                    }
                }}
            >
                <Camera ref={cameraRef} initialViewState={initialViewState} />

                {hasRoute ? (
                    <GeoJSONSource
                        id="activity-route"
                        data={routeShape}
                        // Required by line-gradient, and harmless without it.
                        lineMetrics
                    >
                        {/* A casing under the route keeps it legible where it
                            crosses dark parkland or a motorway. */}
                        <Layer
                            id="activity-route-casing"
                            type="line"
                            layout={{ "line-cap": "round", "line-join": "round" }}
                            paint={{
                                "line-color": casingColor,
                                "line-width": ROUTE_CASING_WIDTH,
                                "line-opacity": 0.9,
                            }}
                        />
                        <Layer
                            id="activity-route-line"
                            type="line"
                            layout={{ "line-cap": "round", "line-join": "round" }}
                            paint={
                                lineGradient
                                    ? ({
                                        "line-gradient": lineGradient,
                                        "line-width": ROUTE_WIDTH,
                                    } as never)
                                    : {
                                        "line-color": ROUTE_COLOR,
                                        "line-width": ROUTE_WIDTH,
                                    }
                            }
                        />
                    </GeoJSONSource>
                ) : null}

                {startPoint ? (
                    <Marker id="route-start" lngLat={[startPoint.longitude, startPoint.latitude]}>
                        <View
                            style={[styles.endpoint, { backgroundColor: START_MARKER_COLOR }]}
                        >
                            <Ionicons name="play" size={10} color="#FFFFFF" />
                        </View>
                    </Marker>
                ) : null}

                {endPoint ? (
                    <Marker id="route-end" lngLat={[endPoint.longitude, endPoint.latitude]}>
                        <View
                            style={[styles.endpoint, { backgroundColor: FINISH_MARKER_COLOR }]}
                        >
                            <Ionicons name="flag" size={10} color="#FFFFFF" />
                        </View>
                    </Marker>
                ) : null}

                {/* Split pins are hidden until the reveal finishes, or they
                    would stand on a stretch of route that is not drawn yet. */}
                {drawProgress >= 1
                    ? splitMarkers.map((marker) => (
                        <Marker
                            key={`split-${marker.label}`}
                            id={`split-${marker.label}`}
                            lngLat={marker.lngLat}
                        >
                            <View style={styles.splitPin}>
                                <Text style={styles.splitPinText}>{marker.label}</Text>
                            </View>
                        </Marker>
                    ))
                    : null}

                {drawHead ? (
                    <Marker id="draw-head" lngLat={[drawHead.longitude, drawHead.latitude]}>
                        <View style={styles.drawHead} />
                    </Marker>
                ) : null}

                {currentPoint ? (
                    <Marker
                        id="current-position"
                        lngLat={[currentPoint.longitude, currentPoint.latitude]}
                    >
                        <View style={styles.puckHalo}>
                            <View style={styles.puck} />
                        </View>
                    </Marker>
                ) : null}
            </Map>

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
                        controlsBottomOffset !== undefined
                            ? { bottom: controlsBottomOffset }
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
            {paceStops.length >= 2 && drawProgress >= 1 ? (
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
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },
    endpoint: {
        width: 22,
        height: 22,
        borderRadius: 11,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 2,
        borderColor: "#FFFFFF",
    },
    splitPin: {
        minWidth: 20,
        height: 20,
        paddingHorizontal: 4,
        borderRadius: 10,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#FFFFFF",
        borderWidth: 2,
        borderColor: ROUTE_COLOR,
    },
    splitPinText: {
        color: "#1A1A1A",
        fontFamily: fonts.labelStrong,
        fontSize: 10,
    },
    drawHead: {
        width: 12,
        height: 12,
        borderRadius: 6,
        backgroundColor: ROUTE_COLOR,
        borderWidth: 2,
        borderColor: "#FFFFFF",
    },
    puckHalo: {
        width: 26,
        height: 26,
        borderRadius: 13,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(37, 99, 235, 0.22)",
    },
    puck: {
        width: 14,
        height: 14,
        borderRadius: 7,
        backgroundColor: "#2563EB",
        borderWidth: 2.5,
        borderColor: "#FFFFFF",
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
