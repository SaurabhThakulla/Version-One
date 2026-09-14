import { Image } from "expo-image";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import {
    Gesture,
    GestureDetector,
    GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated, {
    runOnJS,
    useAnimatedStyle,
    useSharedValue,
} from "react-native-reanimated";
import Svg, { Circle, Polyline } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";

import type { RouteMapProps } from "./RouteMapProps";
import type { GeoPoint } from "../../services/activity/activityMath";
import { colors, createThemedStyles, fonts, radii, spacing } from "../../styling/theme";
import { useThemeStore } from "../../store/themeStore";
import { ROUTE_CASING_COLOR, ROUTE_COLOR } from "./mapTheme";
import { GROUND } from "./routeMapStyle";
import {
    INITIAL_VIEW_METRES,
    boundsAround,
    boundsCenter,
    boundsFromPoints,
    clampZoom,
    fitZoom,
    getVisibleTiles,
    panViewport,
    toScreen,
    type Viewport,
} from "./mapProjection";

/**
 * Map tile source.
 *
 * OpenStreetMap, for the same reason the vector style is OSM-derived: the data
 * has to be right. Swapping to a ready-made dark tile set was tried and
 * abandoned -- CARTO now stamps "API KEY REQUIRED" across its keyless tiles, and
 * Esri Dark Gray Canvas renders cleanly but draws from HERE/Garmin, whose road
 * network outside the major western markets is thin enough to put a route down a
 * street that is not there. A fallback that looks like the vector map but
 * disagrees with it about where the roads are is worse than a plain one.
 *
 * So the tiles stay OSM and the dark theme is applied to them here, by
 * DARK_TILE_FILTER below.
 *
 * Public OSM tiles are fine for development and explicitly not for production
 * traffic -- set `EXPO_PUBLIC_MAP_TILE_URL` to a provider you have an agreement
 * with before shipping. The `{z}/{x}/{y}` placeholders are substituted per tile
 * by name, so a provider that orders them differently needs the template
 * reordered, not the code.
 */
const TILE_URL_TEMPLATE =
    process.env.EXPO_PUBLIC_MAP_TILE_URL?.trim() ||
    "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

/**
 * Tile usage policies require an identifying User-Agent. Kept here next to the
 * default URL so the two are changed together.
 */
const TILE_HEADERS = {
    "User-Agent": "AuraxFit/1.0 (+https://aurax.fit)",
};

/** Consecutive tile failures after which the base layer is given up on. */
const TILE_FAILURE_LIMIT = 6;

/**
 * How the light tiles are made to look like the vector map.
 *
 * OSM ships one tile set and it is drawn for a white page, so under the dark
 * theme it arrives as a white slab in a black UI. Two steps fix that. Inverting
 * a desaturated tile drops the near-white ground to near-black and lifts the ink
 * -- road casings, building outlines, labels -- to pale grey. Screening that
 * over GROUND then puts the vector style's teal back underneath it, so the
 * fallback lands in the same family as the real map: teal ground, pale roads,
 * orange route.
 *
 * A family resemblance, not a copy. A PNG does not say which pixels are
 * parkland and which are a trail, so the greens and tans of routeMapStyle
 * cannot be recovered here; only MapLibre draws those, and only in a real
 * build. Dimming alone, which is what this did before, is not enough either --
 * at any opacity that keeps the roads readable the tile is still a light map.
 *
 * Android only, because that is where React Native implements these: iOS
 * supports `brightness` and `opacity` and nothing else, and blending wants
 * Android 10+. Everywhere else falls back to a dim, which is duller but is not
 * a white slab.
 */
const DARK_TILE_STYLE = Platform.select({
    android: {
        filter: [
            { grayscale: 1 },
            { invert: 1 },
            { brightness: 0.9 },
            { contrast: 1.2 },
        ],
        mixBlendMode: "screen" as const,
    },
    default: { filter: [{ brightness: 0.45 }] },
});

const tileLayerStyles = StyleSheet.create({
    // The colour the tiles are screened onto, and what shows on its own while
    // they load or once they have been given up on. Isolated so the blend above
    // reaches this and stops, rather than picking up the card behind the map.
    ground: { backgroundColor: GROUND, isolation: "isolate" },
    tiles: DARK_TILE_STYLE,
});

export default function RouteMapRaster({
    segments,
    currentPoint = null,
    startPoint = null,
    endPoint = null,
    interactive = false,
    followCurrent = false,
    frameRouteToken = 0,
    initialBounds = null,
    height = 260,
    hideTiles = false,
    onRecenter,
    controlsBottomOffset,
    style,
}: RouteMapProps) {
    const scheme = useThemeStore((state) => state.scheme);
    const [layout, setLayout] = useState({ width: 0, height });
    const [center, setCenter] = useState<GeoPoint | null>(null);
    const [zoom, setZoom] = useState(15);
    const [tileFailures, setTileFailures] = useState(0);
    // Set once the user moves the map themselves. Auto-framing then stands
    // down: nothing is more annoying than a map that snaps back while you are
    // trying to look at part of your route.
    const [userControlled, setUserControlled] = useState(false);

    const translateX = useSharedValue(0);
    const translateY = useSharedValue(0);
    const gestureScale = useSharedValue(1);
    const viewportRef = useRef<Viewport | null>(null);
    const framedTokenRef = useRef(frameRouteToken);

    const points = useMemo(() => segments.flat(), [segments]);
    const routeBounds = useMemo(
        () => initialBounds ?? boundsFromPoints(points),
        [initialBounds, points]
    );

    const hasLayout = layout.width > 0 && layout.height > 0;
    const tilesDisabled = hideTiles || tileFailures >= TILE_FAILURE_LIMIT;

    // Initial framing: fit the whole route, or centre on the live position when
    // there is not enough of a route to frame yet.
    useEffect(() => {
        if (!hasLayout || userControlled) {
            return;
        }

        // Following wins over fitting: on the hub and during a recording the
        // question is "where am I", not "everywhere I have been".
        const framing =
            followCurrent && currentPoint
                ? boundsAround(currentPoint, INITIAL_VIEW_METRES)
                : routeBounds ??
                  (currentPoint
                      ? boundsAround(currentPoint, INITIAL_VIEW_METRES)
                      : null);

        if (!framing) {
            return;
        }

        setCenter(boundsCenter(framing));
        setZoom(fitZoom(framing, layout.width, layout.height, 32));
    }, [
        currentPoint,
        followCurrent,
        hasLayout,
        layout.height,
        layout.width,
        routeBounds,
        userControlled,
    ]);

    /**
     * Frames the whole route once when the caller asks, even while following.
     *
     * Mirrors the vector map: a recording restored after the app was killed has
     * to be framed deliberately, or `followCurrent` pins the view to the newest
     * fix and hides everything recorded before the relaunch.
     */
    useEffect(() => {
        if (frameRouteToken === framedTokenRef.current) {
            return;
        }

        if (!hasLayout || !routeBounds) {
            return;
        }

        framedTokenRef.current = frameRouteToken;

        if (userControlled) {
            return;
        }

        setCenter(boundsCenter(routeBounds));
        setZoom(fitZoom(routeBounds, layout.width, layout.height, 32));
    }, [
        frameRouteToken,
        hasLayout,
        layout.height,
        layout.width,
        routeBounds,
        userControlled,
    ]);

    const viewport: Viewport | null = useMemo(() => {
        if (!hasLayout || !center) {
            return null;
        }

        return {
            center,
            zoom,
            width: layout.width,
            height: layout.height,
        };
    }, [center, hasLayout, layout.height, layout.width, zoom]);

    viewportRef.current = viewport;

    const commitPan = useCallback((deltaX: number, deltaY: number) => {
        const current = viewportRef.current;
        if (!current) return;

        setUserControlled(true);
        setCenter(panViewport(current, deltaX, deltaY));
    }, []);

    const commitZoom = useCallback((factor: number) => {
        setUserControlled(true);
        setZoom((current) => clampZoom(current + Math.log2(factor)));
    }, []);

    const stepZoom = useCallback((delta: number) => {
        setUserControlled(true);
        setZoom((current) => clampZoom(current + delta));
    }, []);

    const recenter = useCallback(() => {
        const current = viewportRef.current;
        setUserControlled(false);
        onRecenter?.();

        // Following the live position is a stronger intent than framing the
        // route: on a run, and on the hub map, "recentre" means "put me back
        // in the middle", not "zoom out to everywhere I have been".
        if (!current) {
            return;
        }

        const framing =
            followCurrent && currentPoint
                ? boundsAround(currentPoint, INITIAL_VIEW_METRES)
                : routeBounds ??
                  (currentPoint
                      ? boundsAround(currentPoint, INITIAL_VIEW_METRES)
                      : null);

        if (!framing) {
            return;
        }

        setCenter(boundsCenter(framing));
        setZoom(fitZoom(framing, current.width, current.height, 32));
    }, [currentPoint, followCurrent, onRecenter, routeBounds]);

    /**
     * The visual transform runs on the UI thread so dragging stays at 60fps,
     * and the tile grid is only recomputed once the gesture settles. Doing it
     * per frame would rebuild dozens of image views on every pixel of movement.
     */
    const panGesture = useMemo(
        () =>
            Gesture.Pan()
                .enabled(interactive)
                .onUpdate((event) => {
                    translateX.value = event.translationX;
                    translateY.value = event.translationY;
                })
                .onEnd((event) => {
                    // The transform is deliberately NOT reset here. Zeroing it
                    // on the UI thread lands a frame or more before the new
                    // centre arrives from the JS thread, so the map snapped
                    // back to where the drag started and then jumped to the new
                    // position -- read as the map "refreshing" on every pan.
                    // The effect below clears it once the tiles have caught up.
                    runOnJS(commitPan)(event.translationX, event.translationY);
                }),
        [commitPan, interactive, translateX, translateY]
    );

    const pinchGesture = useMemo(
        () =>
            Gesture.Pinch()
                .enabled(interactive)
                .onUpdate((event) => {
                    gestureScale.value = event.scale;
                })
                .onEnd((event) => {
                    // Same ordering problem as the pan above.
                    runOnJS(commitZoom)(event.scale);
                }),
        [commitZoom, gestureScale, interactive]
    );

    const doubleTapGesture = useMemo(
        () =>
            Gesture.Tap()
                .enabled(interactive)
                .numberOfTaps(2)
                .onEnd(() => {
                    runOnJS(stepZoom)(1);
                }),
        [interactive, stepZoom]
    );

    const composedGesture = useMemo(
        () =>
            Gesture.Simultaneous(
                Gesture.Exclusive(doubleTapGesture, panGesture),
                pinchGesture
            ),
        [doubleTapGesture, panGesture, pinchGesture]
    );

    const transformStyle = useAnimatedStyle(() => ({
        transform: [
            { translateX: translateX.value },
            { translateY: translateY.value },
            { scale: gestureScale.value },
        ],
    }));

    // Clears the gesture transform only once the viewport it was standing in
    // for has actually been committed, so the two never disagree on screen.
    useEffect(() => {
        translateX.value = 0;
        translateY.value = 0;
        gestureScale.value = 1;
    }, [center, gestureScale, translateX, translateY, zoom]);

    const tiles = useMemo(
        () => (viewport && !tilesDisabled ? getVisibleTiles(viewport) : []),
        [tilesDisabled, viewport]
    );

    const screenSegments = useMemo(() => {
        if (!viewport) return [];

        return segments
            .filter((segment) => segment.length > 1)
            .map((segment) =>
                segment
                    .map((point) => {
                        const screen = toScreen(point, viewport);
                        return `${screen.x.toFixed(1)},${screen.y.toFixed(1)}`;
                    })
                    .join(" ")
            );
    }, [segments, viewport]);

    const startScreen = useMemo(
        () =>
            viewport && startPoint ? toScreen(startPoint, viewport) : null,
        [startPoint, viewport]
    );
    const endScreen = useMemo(
        () => (viewport && endPoint ? toScreen(endPoint, viewport) : null),
        [endPoint, viewport]
    );
    const currentScreen = useMemo(
        () => (viewport && currentPoint ? toScreen(currentPoint, viewport) : null),
        [currentPoint, viewport]
    );

    const handleTileError = useCallback(() => {
        setTileFailures((current) => current + 1);
    }, []);

    const mapBody = (
        <Animated.View style={[StyleSheet.absoluteFill, transformStyle]}>
            {/* Two views, and both are load-bearing. The tiles are kept apart
                from the route so the treatment lands on the basemap alone --
                filtering the whole map would invert the route with it -- and the
                ground sits outside the filtered layer, so the tiles have
                something unfiltered to blend onto. */}
            <View
                style={[
                    StyleSheet.absoluteFill,
                    scheme === "dark" ? tileLayerStyles.ground : null,
                ]}
                pointerEvents="none"
            >
                <View
                    style={[
                        StyleSheet.absoluteFill,
                        scheme === "dark" ? tileLayerStyles.tiles : null,
                    ]}
                >
                    {tiles.map((tile) => (
                        <Image
                            key={tile.key}
                            source={{
                                uri: TILE_URL_TEMPLATE.replace("{z}", String(tile.z))
                                    .replace("{x}", String(tile.x))
                                    .replace("{y}", String(tile.y)),
                                headers: TILE_HEADERS,
                            }}
                            style={{
                                position: "absolute",
                                left: tile.left,
                                top: tile.top,
                                width: tile.size,
                                height: tile.size,
                            }}
                            contentFit="cover"
                            cachePolicy="disk"
                            transition={120}
                            onError={handleTileError}
                        />
                    ))}
                </View>
            </View>

            {viewport ? (
                <Svg
                    width={viewport.width}
                    height={viewport.height}
                    style={StyleSheet.absoluteFill}
                    pointerEvents="none"
                >
                    {screenSegments.map((segment, index) => (
                        <React.Fragment key={`segment-${index}`}>
                            {/* A casing stroke under the route keeps it legible
                                over busy map detail in both themes. The colours
                                are the vector map's, so a route looks the same
                                whichever map drew it. */}
                            <Polyline
                                points={segment}
                                fill="none"
                                stroke={ROUTE_CASING_COLOR}
                                strokeWidth={7}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                opacity={0.9}
                            />
                            <Polyline
                                points={segment}
                                fill="none"
                                stroke={ROUTE_COLOR}
                                strokeWidth={4}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            />
                        </React.Fragment>
                    ))}

                    {startScreen ? (
                        <>
                            <Circle
                                cx={startScreen.x}
                                cy={startScreen.y}
                                r={7}
                                fill={colors.background}
                            />
                            <Circle
                                cx={startScreen.x}
                                cy={startScreen.y}
                                r={5}
                                fill={colors.success}
                            />
                        </>
                    ) : null}

                    {endScreen ? (
                        <>
                            <Circle
                                cx={endScreen.x}
                                cy={endScreen.y}
                                r={7}
                                fill={colors.background}
                            />
                            <Circle
                                cx={endScreen.x}
                                cy={endScreen.y}
                                r={5}
                                fill={colors.danger}
                            />
                        </>
                    ) : null}

                    {currentScreen ? (
                        <>
                            <Circle
                                cx={currentScreen.x}
                                cy={currentScreen.y}
                                r={13}
                                fill={colors.accentSecondary}
                                opacity={0.22}
                            />
                            <Circle
                                cx={currentScreen.x}
                                cy={currentScreen.y}
                                r={7}
                                fill={colors.background}
                            />
                            <Circle
                                cx={currentScreen.x}
                                cy={currentScreen.y}
                                r={5}
                                fill={colors.accentSecondary}
                            />
                        </>
                    ) : null}
                </Svg>
            ) : null}
        </Animated.View>
    );

    return (
        <View
            style={[styles.container, { height }, style]}
            onLayout={(event) =>
                setLayout({
                    width: event.nativeEvent.layout.width,
                    height: event.nativeEvent.layout.height,
                })
            }
        >
            {interactive ? (
                // The app has no GestureHandlerRootView at its root -- it did
                // not need one until this map -- and without a gesture root the
                // detector below silently receives nothing on Android. Nesting
                // one around just this subtree is the documented way to scope a
                // gesture root, and it keeps the change off the app shell.
                <GestureHandlerRootView style={StyleSheet.absoluteFill}>
                    <GestureDetector gesture={composedGesture}>
                        <View style={StyleSheet.absoluteFill}>{mapBody}</View>
                    </GestureDetector>
                </GestureHandlerRootView>
            ) : (
                mapBody
            )}

            {points.length === 0 && !currentPoint ? (
                <View style={styles.emptyState} pointerEvents="none">
                    <Ionicons
                        name="navigate-outline"
                        size={22}
                        color={colors.textMuted}
                    />
                    <Text style={styles.emptyText}>Waiting for GPS</Text>
                </View>
            ) : null}

            {tilesDisabled && !hideTiles ? (
                <View style={styles.tileNotice} pointerEvents="none">
                    <Text style={styles.tileNoticeText}>
                        Map tiles unavailable — showing route only
                    </Text>
                </View>
            ) : null}

            {interactive ? (
                <>
                    <View style={styles.zoomControls}>
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Zoom in"
                            style={styles.controlButton}
                            onPress={() => stepZoom(1)}
                        >
                            <Ionicons name="add" size={22} color={colors.text} />
                        </TouchableOpacity>
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Zoom out"
                            style={styles.controlButton}
                            onPress={() => stepZoom(-1)}
                        >
                            <Ionicons name="remove" size={22} color={colors.text} />
                        </TouchableOpacity>
                    </View>
                    <View
                        style={[
                            styles.locateControl,
                            controlsBottomOffset !== undefined
                                ? { bottom: controlsBottomOffset }
                                : null,
                        ]}
                    >
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Recentre on route"
                            style={styles.controlButton}
                            onPress={recenter}
                        >
                            <Ionicons name="locate" size={20} color={colors.text} />
                        </TouchableOpacity>
                    </View>
                </>
            ) : null}

            {!tilesDisabled ? (
                <Text style={styles.attribution} pointerEvents="none">
                    © OpenStreetMap
                </Text>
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
    tileNotice: {
        position: "absolute",
        top: spacing.sm,
        left: spacing.sm,
        right: spacing.sm,
        alignItems: "center",
    },
    tileNoticeText: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 11,
        backgroundColor: colors.surfaceMuted,
        paddingHorizontal: spacing.sm,
        paddingVertical: 3,
        borderRadius: radii.pill,
        overflow: "hidden",
    },
    zoomControls: {
        position: "absolute",
        right: spacing.sm,
        top: spacing.sm,
        gap: spacing.sm,
    },
    locateControl: {
        position: "absolute",
        right: spacing.sm,
        bottom: spacing.md,
    },
    controlButton: {
        // Deliberately large: this is read and tapped outdoors, often moving.
        width: 44,
        height: 44,
        borderRadius: radii.button,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        ...Platform.select({
            android: { elevation: 2 },
            default: {},
        }),
    },
    attribution: {
        position: "absolute",
        left: 6,
        bottom: 4,
        fontSize: 9,
        fontFamily: fonts.body,
        color: colors.textMuted,
    },
}));
