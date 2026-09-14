import { Ionicons } from "@expo/vector-icons";
import { RouteProp, useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import * as Haptics from "expo-haptics";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    AppState,
    BackHandler,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import RouteMap from "../../components/map/RouteMap";
import SequencedBottomSheetModal from "../../components/ui/SequencedBottomSheetModal";
import TopToast from "../../components/TopToast";
import { useBottomSafeInset } from "../../utils/safeArea";
import {
    clearFinishedRecording,
    discardRecording,
    finishRecording,
    getRenderableSegments,
    pauseRecording,
    restoreRecording,
    resumeRecording,
    startRecording,
} from "../../services/activity/activityRecorder";
import {
    getLocationReadiness,
    requestBackgroundLocation,
    requestForegroundLocation,
} from "../../services/activity/locationPermissions";
import {
    formatDistanceKm,
    formatDuration,
    formatPace,
    formatSpeedKph,
} from "../../services/activity/activityMath";
import {
    getElapsedSeconds,
    isRecordingActive,
    useActivityRecordingStore,
} from "../../store/activityRecordingStore";
import { useSaveActivityMutation } from "../../hooks/mutations/useActivityMutation";
import { useAuthStore } from "../../store/authStore";
import { useThemeStore } from "../../store/themeStore";
import { colors, createThemedStyles, fonts, radii, spacing } from "../../styling/theme";
import type { RootStackParamList } from "../../types/types";

type NavigationProp = NativeStackNavigationProp<
    RootStackParamList,
    "ActivityTrackingScreen"
>;

const GPS_QUALITY_COPY = {
    good: { label: "GPS strong", tone: "success" as const },
    fair: { label: "GPS fair", tone: "warning" as const },
    poor: { label: "GPS weak", tone: "danger" as const },
    unknown: { label: "Finding GPS", tone: "muted" as const },
};

/**
 * Live run and ride recording.
 *
 * Map first, numbers underneath, three large controls. Built to be read at
 * arm's length in sunlight while moving, which is why the type is oversized and
 * every touch target is well past the platform minimum.
 */
export default function ActivityTrackingScreen() {
    useThemeStore((state) => state.scheme);
    const navigation = useNavigation<NavigationProp>();
    const route = useRoute<RouteProp<RootStackParamList, "ActivityTrackingScreen">>();
    const userId = useAuthStore((state) => state.user?.id ?? null);
    const saveActivity = useSaveActivityMutation();
    const bottomInset = useBottomSafeInset();
    const insets = useSafeAreaInsets();

    const type = route.params.type;

    const status = useActivityRecordingStore((state) => state.status);
    const totals = useActivityRecordingStore((state) => state.totals);
    const segments = useActivityRecordingStore((state) => state.segments);
    const lastPoint = useActivityRecordingStore((state) => state.lastPoint);
    const gpsQuality = useActivityRecordingStore((state) => state.gpsQuality);
    const hasFix = useActivityRecordingStore((state) => state.hasFix);
    const hasSignal = useActivityRecordingStore((state) => state.hasSignal);
    const lastSeenPoint = useActivityRecordingStore((state) => state.lastSeenPoint);
    const lastAccuracy = useActivityRecordingStore((state) => state.lastAccuracy);
    const backgroundTracking = useActivityRecordingStore(
        (state) => state.backgroundTracking
    );
    const trackingStalled = useActivityRecordingStore(
        (state) => state.trackingStalled
    );
    const startedAtMs = useActivityRecordingStore((state) => state.startedAtMs);
    const pausedTotalMs = useActivityRecordingStore((state) => state.pausedTotalMs);
    const pausedAtMs = useActivityRecordingStore((state) => state.pausedAtMs);

    const [elapsedSeconds, setElapsedSeconds] = useState(0);
    const [isStarting, setIsStarting] = useState(false);
    const [isBusy, setIsBusy] = useState(false);
    const [toast, setToast] = useState<string | null>(null);
    const [panelHeight, setPanelHeight] = useState<number>(240);
    const [confirmDiscard, setConfirmDiscard] = useState(false);
    // Bumped when a restore hands back a route the map has not drawn yet, so the
    // camera frames the whole run instead of the metre the app reopened on.
    const [frameRouteToken, setFrameRouteToken] = useState(0);
    const startAttemptedRef = useRef(false);

    const isActive = isRecordingActive(status);

    /* -------------------- start / restore -------------------- */

    useEffect(() => {
        if (!userId || startAttemptedRef.current) {
            return;
        }
        startAttemptedRef.current = true;

        const begin = async () => {
            // An activity may already be running: the user could have come back
            // to this screen from the hub, or the app could have been relaunched
            // mid-run. Never start a second one over the top of it.
            // A restore that *failed* is not the same as one that found nothing,
            // and the two must not share a branch: starting an activity deletes
            // whatever recording row already exists (createRecording keeps one
            // per user), so letting a transient SQLite error fall through to
            // startRecording destroys a ride that is still in progress.
            let restored: Awaited<ReturnType<typeof restoreRecording>> = null;
            let restoreFailed = false;
            try {
                restored = await restoreRecording(userId);
            } catch {
                restoreFailed = true;
            }

            if (restored && isRecordingActive(restored.status)) {
                // A relaunch mid-run rebuilds the route from SQLite in one go.
                // `followCurrent` would otherwise keep the camera on the newest
                // fix and leave that route off-screen.
                if (restored.segments.some((segment) => segment.length > 1)) {
                    setFrameRouteToken((token) => token + 1);
                }
                return;
            }

            if (restoreFailed) {
                setToast(
                    "Could not read your last activity. Reopen this screen to try again."
                );
                navigation.goBack();
                return;
            }

            setIsStarting(true);
            try {
                let readiness = await getLocationReadiness();

                if (readiness.status === "undetermined") {
                    readiness = await requestForegroundLocation();
                }

                if (readiness.status !== "ready") {
                    setToast(
                        "Location is not available. Check permissions in the Activity screen."
                    );
                    navigation.goBack();
                    return;
                }

                // Ask for background once foreground is granted. A refusal is
                // fine: recording continues, just only while the app is open.
                let allowBackground = readiness.background;
                if (!allowBackground) {
                    allowBackground =
                        (await requestBackgroundLocation()) === "granted";
                }

                const result = await startRecording({
                    userId,
                    type,
                    allowBackground,
                });

                if (!result.ok) {
                    setToast("Could not start location updates. Please try again.");
                    navigation.goBack();
                    return;
                }

                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

                if (!result.backgroundTracking) {
                    setToast(
                        "Recording while the app is open. Allow location \"all the time\" to keep tracking with the screen off."
                    );
                }
            } finally {
                setIsStarting(false);
            }
        };

        void begin();
    }, [navigation, type, userId]);

    /* -------------------- clock -------------------- */

    useEffect(() => {
        const tick = () =>
            setElapsedSeconds(
                getElapsedSeconds({ startedAtMs, pausedTotalMs, pausedAtMs, status })
            );

        tick();

        if (status !== "recording") {
            return;
        }

        const interval = setInterval(tick, 1000);
        return () => clearInterval(interval);
    }, [pausedAtMs, pausedTotalMs, startedAtMs, status]);

    // Coming back from the background: the elapsed clock and the route have
    // both moved on without this screen, so re-read them rather than animating
    // up from a stale value.
    useEffect(() => {
        const subscription = AppState.addEventListener("change", (nextState) => {
            if (nextState !== "active" || !userId) {
                return;
            }

            setElapsedSeconds(
                getElapsedSeconds({ startedAtMs, pausedTotalMs, pausedAtMs, status })
            );
            void restoreRecording(userId).catch(() => undefined);
        });

        return () => subscription.remove();
    }, [pausedAtMs, pausedTotalMs, startedAtMs, status, userId]);

    /* -------------------- controls -------------------- */

    const handlePause = useCallback(async () => {
        if (isBusy) return;
        setIsBusy(true);
        try {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            await pauseRecording();
        } finally {
            setIsBusy(false);
        }
    }, [isBusy]);

    const handleResume = useCallback(async () => {
        if (isBusy) return;
        setIsBusy(true);
        try {
            const readiness = await getLocationReadiness();
            if (readiness.status !== "ready") {
                setToast("Location is unavailable. Check your device settings.");
                return;
            }

            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            const resumed = await resumeRecording({
                allowBackground: readiness.background,
            });

            if (!resumed) {
                setToast("Could not restart location updates.");
            }
        } finally {
            setIsBusy(false);
        }
    }, [isBusy]);

    const handleFinish = useCallback(async () => {
        if (isBusy) return;
        setIsBusy(true);

        try {
            const draft = await finishRecording();

            if (!draft) {
                setToast("Nothing was recorded for this activity.");
                navigation.goBack();
                return;
            }

            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

            const saved = await saveActivity.mutateAsync({
                type: draft.type,
                startedAt: draft.startedAt,
                endedAt: draft.endedAt,
                elapsedSeconds: draft.elapsedSeconds,
                movingSeconds: draft.movingSeconds,
                distanceMeters: draft.distanceMeters,
                calories: draft.calories,
                maxSpeed: draft.maxSpeed,
                elevationGainMeters: draft.elevationGainMeters,
                elevationLossMeters: draft.elevationLossMeters,
                startCoordinate: draft.startCoordinate,
                endCoordinate: draft.endCoordinate,
                routePolyline: draft.routePolyline,
                routePointCount: draft.routePointCount,
                sampleCount: draft.sampleCount,
                bounds: draft.bounds,
                splits: draft.splits,
                metadata: draft.metadata,
            });

            // Only now is the local recording safe to delete: the activity has
            // been written to the upload queue, so nothing can lose it.
            await clearFinishedRecording(draft.recordingId);

            navigation.replace("ActivityCompleteScreen", {
                activityId: saved.localActivityId,
            });
        } catch (error) {
            setToast(
                error instanceof Error
                    ? error.message
                    : "Could not save this activity."
            );
        } finally {
            setIsBusy(false);
        }
    }, [isBusy, navigation, saveActivity]);

    const handleDiscard = useCallback(async () => {
        setConfirmDiscard(false);
        await discardRecording();
        navigation.goBack();
    }, [navigation]);

    // Android back must not silently abandon a run in progress.
    useEffect(() => {
        const subscription = BackHandler.addEventListener(
            "hardwareBackPress",
            () => {
                if (!isActive) {
                    return false;
                }
                setConfirmDiscard(true);
                return true;
            }
        );

        return () => subscription.remove();
    }, [isActive]);

    /* -------------------- derived display -------------------- */

    const renderSegments = useMemo(
        () => getRenderableSegments(segments),
        [segments]
    );

    const distanceLabel = formatDistanceKm(totals.distanceMeters);
    const tempo = useMemo(() => {
        if (type === "run") {
            const pace = formatPace(totals.distanceMeters, totals.movingSeconds);
            return { value: pace ?? "—:—", unit: "/km", label: "Pace" };
        }

        const speed =
            totals.movingSeconds > 0 && totals.distanceMeters > 0
                ? formatSpeedKph(totals.distanceMeters / totals.movingSeconds)
                : null;

        return { value: speed ?? "—", unit: "km/h", label: "Speed" };
    }, [totals.distanceMeters, totals.movingSeconds, type]);

    const quality = GPS_QUALITY_COPY[gpsQuality];
    const startPoint = segments[0]?.[0] ?? null;
    const poorFixCount =
        totals.rejected.poor_accuracy + totals.rejected.implausible_speed;

    return (
        <View style={styles.root}>
            <View style={[styles.systemBar, { height: insets.top }]} />

            <View style={styles.body}>
                {/* The map is the screen, not a panel on it: while you are
                    running, where you are is the content and everything else is
                    chrome laid over it. */}
                <View style={styles.mapLayer}>
                    <RouteMap
                        segments={renderSegments}
                        currentPoint={lastPoint ?? lastSeenPoint}
                        startPoint={startPoint}
                        interactive
                        followCurrent
                        frameRouteToken={frameRouteToken}
                        height={0}
                        style={styles.map}
                        controlsBottomOffset={panelHeight > 0 ? panelHeight + spacing.sm : undefined}
                    />
                </View>

                {/* box-none throughout: every gap between the floating controls
                    belongs to the map underneath, or a full-bleed map would be
                    one you cannot actually touch. */}
                <View style={styles.overlay} pointerEvents="box-none">
                    <View style={styles.header} pointerEvents="box-none">
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Discard this activity"
                            style={[styles.headerButton, styles.floatingControl]}
                            onPress={() => setConfirmDiscard(true)}
                        >
                            <Ionicons name="close" size={22} color={colors.text} />
                        </TouchableOpacity>

                        <View style={[styles.headerCenter, styles.floatingPill]}>
                            <View style={styles.statusRow}>
                                <View
                                    style={[
                                        styles.statusDot,
                                        quality.tone === "success" && styles.statusDotSuccess,
                                        quality.tone === "warning" && styles.statusDotWarning,
                                        quality.tone === "danger" && styles.statusDotDanger,
                                    ]}
                                />
                                <Text style={styles.statusText}>{quality.label}</Text>
                                {backgroundTracking ? (
                                    <Ionicons
                                        name="phone-portrait-outline"
                                        size={11}
                                        color={colors.textMuted}
                                    />
                                ) : null}
                            </View>
                        </View>

                        <View style={styles.headerButton} />
                    </View>

                    {/* Pushes the panel to the bottom and leaves the middle of the
                        map free to be panned. */}
                    <View style={styles.overlaySpacer} pointerEvents="none" />

                    {/* A stall is the one failure the user can still do
                        something about while it is happening -- reopening the
                        app re-arms the foreground watch, and the missing
                        stretch is lost for good once they finish. */}
                    {trackingStalled && status === "recording" ? (
                        <View style={styles.stalledBanner}>
                            <Ionicons
                                name="warning-outline"
                                size={14}
                                color={colors.warning}
                            />
                            <Text style={styles.stalledText}>
                                Location updates stopped. Keep Aurax open, or allow
                                location &quot;all the time&quot; and turn off battery
                                optimisation for Aurax.
                            </Text>
                        </View>
                    ) : null}

                    {isStarting || (!hasFix && status === "recording") ? (
                        <View style={styles.acquiringOverlay} pointerEvents="none">
                            <ActivityIndicator size="small" color={colors.accent} />
                            <Text style={styles.acquiringText}>
                                {isStarting
                                    ? "Starting your activity…"
                                    : hasSignal
                                        ? `Signal too weak to record${lastAccuracy ? ` (±${Math.round(lastAccuracy)} m)` : ""} — move into the open`
                                        : "Waiting for a GPS fix"}
                            </Text>
                        </View>
                    ) : null}

                    <View
                        style={styles.panel}
                        onLayout={(e) => {
                            const h = e.nativeEvent.layout.height;
                            if (h > 0 && Math.abs(h - panelHeight) > 1) {
                                setPanelHeight(h);
                            }
                        }}
                    >
                        <View style={styles.metrics}>
                            <View style={styles.primaryMetric}>
                                <Text style={styles.primaryValue}>{distanceLabel}</Text>
                                <Text style={styles.primaryUnit}>KM</Text>
                            </View>

                            <View style={styles.secondaryMetrics}>
                                <View style={styles.secondaryMetric}>
                                    <Text style={styles.secondaryValue}>
                                        {formatDuration(elapsedSeconds)}
                                    </Text>
                                    <Text style={styles.secondaryLabel}>Time</Text>
                                </View>
                                <View style={styles.metricDivider} />
                                <View style={styles.secondaryMetric}>
                                    <Text style={styles.secondaryValue}>{tempo.value}</Text>
                                    <Text style={styles.secondaryLabel}>
                                        {tempo.label} · {tempo.unit}
                                    </Text>
                                </View>
                                <View style={styles.metricDivider} />
                                <View style={styles.secondaryMetric}>
                                    <Text style={styles.secondaryValue}>
                                        {Math.round(totals.movingSeconds / 60)}
                                    </Text>
                                    <Text style={styles.secondaryLabel}>Moving · min</Text>
                                </View>
                            </View>

                            {poorFixCount > 5 ? (
                                <Text style={styles.qualityWarning}>
                                    {poorFixCount} weak GPS readings were skipped to keep your
                                    route accurate.
                                </Text>
                            ) : null}
                        </View>

                        {/* The app draws edge to edge, so the panel carries the
                            navigation bar inset itself or Android renders its own controls
                            straight over PAUSE and FINISH. */}
                        <View style={styles.controls}>
                            {status === "paused" ? (
                                <TouchableOpacity
                                    accessibilityRole="button"
                                    accessibilityLabel="Resume activity"
                                    activeOpacity={0.88}
                                    disabled={isBusy}
                                    style={[styles.controlButton, styles.resumeButton]}
                                    onPress={() => void handleResume()}
                                >
                                    <Ionicons name="play" size={24} color={colors.onAccent} />
                                    <Text style={styles.controlLabelPrimary}>RESUME</Text>
                                </TouchableOpacity>
                            ) : (
                                <TouchableOpacity
                                    accessibilityRole="button"
                                    accessibilityLabel="Pause activity"
                                    activeOpacity={0.88}
                                    disabled={isBusy || !isActive}
                                    style={[styles.controlButton, styles.pauseButton]}
                                    onPress={() => void handlePause()}
                                >
                                    <Ionicons name="pause" size={24} color={colors.text} />
                                    <Text style={styles.controlLabel}>PAUSE</Text>
                                </TouchableOpacity>
                            )}

                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel="Finish activity"
                                activeOpacity={0.88}
                                disabled={isBusy}
                                style={[styles.controlButton, styles.finishButton]}
                                onPress={() => void handleFinish()}
                            >
                                {isBusy ? (
                                    <ActivityIndicator size="small" color={colors.onAccent} />
                                ) : (
                                    <>
                                        <Ionicons
                                            name="flag"
                                            size={22}
                                            color={colors.onAccent}
                                        />
                                        <Text style={styles.controlLabelPrimary}>FINISH</Text>
                                    </>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </View>

            <View style={[styles.systemBar, { height: bottomInset }]} />

            {/* Over the floating chrome, not under it. */}
            <TopToast message={toast} onHide={() => setToast(null)} />

            <SequencedBottomSheetModal
                visible={confirmDiscard}
                onClose={() => setConfirmDiscard(false)}
                sheetStyle={styles.confirmSheet}
            >
                {(close) => (
                    <>
                        <View style={styles.confirmHandle} />
                        <Text style={styles.confirmTitle}>
                            Discard this {type}?
                        </Text>
                        <Text style={styles.confirmBody}>
                            {formatDistanceKm(totals.distanceMeters)} km and{" "}
                            {formatDuration(elapsedSeconds)} will be deleted. This
                            cannot be undone.
                        </Text>

                        <TouchableOpacity
                            accessibilityRole="button"
                            activeOpacity={0.88}
                            style={styles.confirmDiscardButton}
                            onPress={() => void handleDiscard()}
                        >
                            <Text style={styles.confirmDiscardText}>
                                Discard activity
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            accessibilityRole="button"
                            activeOpacity={0.88}
                            style={styles.confirmKeepButton}
                            onPress={close}
                        >
                            <Text style={styles.confirmKeepText}>
                                Keep recording
                            </Text>
                        </TouchableOpacity>
                    </>
                )}
            </SequencedBottomSheetModal>
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    root: {
        flex: 1,
        backgroundColor: colors.background,
    },
    /**
     * Solid ground behind the system bars.
     *
     * The map stops at them rather than running underneath. Edge to edge under a
     * clock and a set of navigation buttons reads as a bug -- white-on-map text
     * that is legible over parkland and invisible over a road, and a bottom
     * control the home gesture takes half of. Two painted strips cost a few
     * points of map and remove both problems.
     */
    systemBar: {
        backgroundColor: colors.background,
    },
    body: {
        flex: 1,
    },
    mapLayer: {
        ...StyleSheet.absoluteFill,
    },
    overlay: {
        ...StyleSheet.absoluteFill,
    },
    overlaySpacer: {
        flex: 1,
    },
    header: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
    },
    headerButton: {
        width: 44,
        height: 44,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
    },
    /**
     * What makes a control readable on top of a map.
     *
     * The map is dark but it is not a flat colour -- a control sitting on a pale
     * road or a label reads as a smudge without its own ground under it.
     */
    floatingControl: {
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
    },
    floatingPill: {
        paddingHorizontal: spacing.md,
        paddingVertical: 6,
        borderRadius: radii.pill,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
    },
    headerCenter: {
        alignItems: "center",
    },
    headerTitle: {
        color: colors.text,
        fontFamily: fonts.display,
        fontSize: 18,
        letterSpacing: 3,
    },
    statusRow: {
        marginTop: 2,
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
    },
    statusDot: {
        width: 7,
        height: 7,
        borderRadius: radii.pill,
        backgroundColor: colors.textMuted,
    },
    statusDotSuccess: {
        backgroundColor: colors.success,
    },
    statusDotWarning: {
        backgroundColor: colors.warning,
    },
    statusDotDanger: {
        backgroundColor: colors.danger,
    },
    statusText: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
    },
    map: {
        flex: 1,
        height: "100%",
        // Edge to edge: a radius here would show the screen background through
        // the corners of a map that is meant to be the screen.
        borderRadius: 0,
    },
    stalledBanner: {
        marginHorizontal: spacing.md,
        marginBottom: spacing.sm,
        flexDirection: "row",
        alignItems: "flex-start",
        gap: spacing.sm,
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.md,
        borderRadius: radii.card,
        backgroundColor: colors.warningSoft,
        borderWidth: 1,
        borderColor: colors.warningBorder,
    },
    stalledText: {
        flex: 1,
        color: colors.text,
        fontFamily: fonts.label,
        fontSize: 12,
        lineHeight: 17,
    },
    acquiringOverlay: {
        marginHorizontal: spacing.md,
        marginBottom: spacing.sm,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        paddingVertical: spacing.sm,
        borderRadius: radii.pill,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
    },
    acquiringText: {
        color: colors.textSecondary,
        fontFamily: fonts.label,
        fontSize: 12,
        textTransform: "none",
        letterSpacing: 0,
    },
    /**
     * The bottom panel: distance, pace and the two controls, over the map.
     *
     * Opaque rather than translucent. Blur is the obvious choice and the wrong
     * one here -- this is read at a glance, mid-stride, often in sunlight, and
     * a moving map behind the numbers is exactly the thing that makes them slow
     * to read.
     */
    panel: {
        borderTopLeftRadius: radii.large,
        borderTopRightRadius: radii.large,
        backgroundColor: colors.background,
        borderTopWidth: 1,
        borderColor: colors.border,
    },
    metrics: {
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.lg,
    },
    primaryMetric: {
        flexDirection: "row",
        alignItems: "baseline",
        justifyContent: "center",
        gap: spacing.sm,
    },
    primaryValue: {
        color: colors.text,
        fontFamily: fonts.display,
        // Big enough to read mid-stride without stopping, but it was 76/84,
        // which pushed the controls into the navigation bar and left the map a
        // letterbox. This still dominates the block; it no longer owns the
        // screen.
        fontSize: 56,
        lineHeight: 62,
    },
    primaryUnit: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 16,
        letterSpacing: 2,
    },
    secondaryMetrics: {
        marginTop: spacing.md,
        flexDirection: "row",
        alignItems: "center",
    },
    secondaryMetric: {
        flex: 1,
        alignItems: "center",
    },
    metricDivider: {
        width: 1,
        height: 34,
        backgroundColor: colors.border,
    },
    secondaryValue: {
        color: colors.text,
        fontFamily: fonts.display,
        fontSize: 22,
        lineHeight: 27,
    },
    secondaryLabel: {
        marginTop: 2,
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        letterSpacing: 0.8,
        textTransform: "uppercase",
    },
    qualityWarning: {
        marginTop: spacing.sm,
        color: colors.warning,
        fontFamily: fonts.body,
        fontSize: 11,
        textAlign: "center",
    },
    controls: {
        flexDirection: "row",
        gap: spacing.md,
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.lg,
        paddingBottom: spacing.lg,
        // The navigation bar is cleared by the painted strip under the map, so
        // this is ordinary breathing room and nothing more.
    },
    controlButton: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        // Very large: pressed while moving, often through a jacket sleeve.
        minHeight: 66,
        borderRadius: radii.large,
        borderWidth: 1,
    },
    pauseButton: {
        backgroundColor: colors.surface,
        borderColor: colors.border,
    },
    resumeButton: {
        backgroundColor: colors.success,
        borderColor: colors.success,
    },
    finishButton: {
        backgroundColor: colors.accent,
        borderColor: colors.accent,
    },
    controlLabel: {
        color: colors.text,
        fontFamily: fonts.display,
        fontSize: 16,
        letterSpacing: 1.6,
    },
    controlLabelPrimary: {
        color: colors.onAccent,
        fontFamily: fonts.display,
        fontSize: 16,
        letterSpacing: 1.6,
    },
    confirmSheet: {
        backgroundColor: colors.card,
        borderTopLeftRadius: radii.large,
        borderTopRightRadius: radii.large,
        borderWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.sm,
        paddingBottom: spacing.lg,
    },
    confirmHandle: {
        alignSelf: "center",
        width: 44,
        height: 4,
        borderRadius: radii.pill,
        backgroundColor: colors.borderStrong,
        marginBottom: spacing.lg,
    },
    confirmTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 20,
    },
    confirmBody: {
        marginTop: spacing.sm,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 14,
        lineHeight: 20,
    },
    confirmDiscardButton: {
        marginTop: spacing.xl,
        minHeight: 52,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radii.button,
        backgroundColor: colors.danger,
    },
    confirmDiscardText: {
        color: colors.onDanger,
        fontFamily: fonts.button,
        fontSize: 15,
    },
    confirmKeepButton: {
        marginTop: spacing.sm,
        minHeight: 52,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radii.button,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
    },
    confirmKeepText: {
        color: colors.text,
        fontFamily: fonts.button,
        fontSize: 15,
    },
}));
