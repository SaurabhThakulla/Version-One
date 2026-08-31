import { Ionicons } from "@expo/vector-icons";
import { RouteProp, useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import ActivityHistoryCard from "../../components/activity/ActivityHistoryCard";
import ActivityStatTile from "../../components/activity/ActivityStatTile";
import RouteMap from "../../components/map/RouteMap";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import { SkeletonBlock, SkeletonPulse } from "../../components/ui/Skeleton";
import StepCounterScreen from "../HomeScreen/StepCounterScreen";
import type { Activity, ActivityTypeSummary } from "../../api/activity";
import {
    useActivitiesQuery,
    useActivityStartGateQuery,
    useActivitySummaryQuery,
} from "../../hooks/queries/useActivityQuery";
import { useRewardedAd } from "../../components/ads/useRewardedAd";
import TopToast from "../../components/TopToast";
import {
    decodePolyline,
    formatDistanceKm,
    formatDurationCompact,
    formatPaceFromSeconds,
    formatSpeedKph,
    type GeoPoint,
} from "../../services/activity/activityMath";
import {
    getCurrentLocation,
    getDisplayLocation,
    getLocationReadiness,
    getReadinessCopy,
    openAppSettings,
    promptToEnableLocationServices,
    requestBackgroundLocation,
    requestForegroundLocation,
    type CurrentLocation,
    type LocationReadiness,
} from "../../services/activity/locationPermissions";
import { restoreRecording } from "../../services/activity/activityRecorder";
import {
    isRecordingActive,
    useActivityRecordingStore,
} from "../../store/activityRecordingStore";
import { useAuthStore } from "../../store/authStore";
import { useThemeStore } from "../../store/themeStore";
import { colors, createThemedStyles, fonts, radii, spacing } from "../../styling/theme";
import type { ActivityMode, RootStackParamList } from "../../types/types";

type NavigationProp = NativeStackNavigationProp<RootStackParamList, "ActivityScreen">;

const MODES: Array<{ key: ActivityMode; label: string; icon: React.ComponentProps<typeof Ionicons>["name"] }> = [
    { key: "steps", label: "STEPS", icon: "footsteps" },
    { key: "run", label: "RUN", icon: "walk" },
    { key: "ride", label: "RIDE", icon: "bicycle" },
];

/** Runs and rides only. Workouts have their own history and do not belong here. */
type HistoryFilter = "all" | "run" | "ride";

const HISTORY_FILTERS: Array<{ key: HistoryFilter; label: string }> = [
    { key: "all", label: "All" },
    { key: "run", label: "Runs" },
    { key: "ride", label: "Rides" },
];

const HISTORY_PAGE_SIZE = 12;
const MAP_HEIGHT = 260;

/**
 * The Activity hub.
 *
 * The three modes are navigation and nothing else: STEPS hands the whole screen
 * to the original step counter, and RUN and RIDE each get a live map of where
 * you are with the start button under it. Nothing is summarised twice.
 */
export default function ActivityScreen() {
    useThemeStore((state) => state.scheme);
    const navigation = useNavigation<NavigationProp>();
    const route = useRoute<RouteProp<RootStackParamList, "ActivityScreen">>();
    const userId = useAuthStore((state) => state.user?.id ?? null);

    const [mode, setMode] = useState<ActivityMode>(
        route.params?.initialMode ?? "steps"
    );
    const [historyFilter, setHistoryFilter] = useState<HistoryFilter>("all");
    const [visibleCount, setVisibleCount] = useState(HISTORY_PAGE_SIZE);
    const [readiness, setReadiness] = useState<LocationReadiness | null>(null);
    const [isRequestingPermission, setIsRequestingPermission] = useState(false);
    const [location, setLocation] = useState<CurrentLocation | null>(null);
    const [isLocating, setIsLocating] = useState(false);

    // Guards against a slow fix from an earlier request landing on top of a
    // newer one -- the precise call can take several seconds indoors.
    const locationSessionRef = useRef(0);

    const recordingStatus = useActivityRecordingStore((state) => state.status);
    const recordingType = useActivityRecordingStore((state) => state.type);

    const activitiesQuery = useActivitiesQuery();
    const summaryQuery = useActivitySummaryQuery();
    const startGateQuery = useActivityStartGateQuery();

    const activities = useMemo(
        () => activitiesQuery.data?.activities ?? [],
        [activitiesQuery.data?.activities]
    );

    const gpsMode = mode === "run" || mode === "ride";

    /* -------------------- location -------------------- */

    const refreshReadiness = useCallback(async () => {
        setReadiness(await getLocationReadiness());
    }, []);

    /**
     * What the map shows on arrival: a remembered or OS-cached fix, no GPS.
     *
     * Opening the hub used to acquire a fresh high-accuracy fix every time,
     * which spins the radio for several seconds and re-frames the map under the
     * user for a position that had not meaningfully changed.
     */
    const loadCachedLocation = useCallback(async () => {
        const session = ++locationSessionRef.current;
        const cached = await getDisplayLocation();

        if (session === locationSessionRef.current && cached) {
            setLocation(cached);
        }
    }, []);

    /**
     * A fresh fix. Only ever from an explicit ask -- pull to refresh, or the
     * map's recentre button.
     */
    const refreshLocation = useCallback(async () => {
        const session = ++locationSessionRef.current;
        setIsLocating(true);

        const precise = await getCurrentLocation();
        if (session !== locationSessionRef.current) {
            return;
        }

        if (precise) {
            setLocation(precise);
        }
        setIsLocating(false);
    }, []);

    useFocusEffect(
        useCallback(() => {
            void refreshReadiness();
        }, [refreshReadiness])
    );

    // A run that outlived the app is picked up here so the banner can offer to
    // return to it, rather than the user finding out it never stopped.
    useEffect(() => {
        if (!userId) {
            return;
        }
        void restoreRecording(userId).catch(() => undefined);
    }, [userId]);

    useEffect(() => {
        if (!gpsMode || readiness?.status !== "ready") {
            return;
        }

        void loadCachedLocation();
    }, [gpsMode, loadCachedLocation, readiness?.status]);

    const handlePermissionAction = useCallback(async () => {
        if (!readiness || isRequestingPermission) {
            return;
        }

        setIsRequestingPermission(true);

        try {
            if (readiness.status === "undetermined") {
                const next = await requestForegroundLocation();
                setReadiness(next);

                if (next.status === "ready" && !next.background) {
                    // Asked second on purpose: both platforms require the
                    // foreground grant first.
                    await requestBackgroundLocation();
                    await refreshReadiness();
                }
                return;
            }

            if (readiness.status === "denied") {
                if (readiness.canAskAgain) {
                    setReadiness(await requestForegroundLocation());
                } else {
                    await openAppSettings();
                }
                return;
            }

            if (readiness.status === "services_disabled") {
                await promptToEnableLocationServices();
                await refreshReadiness();
            }
        } finally {
            setIsRequestingPermission(false);
        }
    }, [isRequestingPermission, readiness, refreshReadiness]);

    /* -------------------- map -------------------- */

    const currentPoint: GeoPoint | null = useMemo(
        () =>
            location
                ? { latitude: location.latitude, longitude: location.longitude }
                : null,
        [location]
    );

    /**
     * The most recent route of the mode being viewed, drawn faintly under the
     * live position so the map is not an empty grid before the first run.
     */
    const lastRouteSegments = useMemo(() => {
        if (!gpsMode) {
            return [];
        }

        const latest = activities
            .filter((activity) => activity.type === mode && activity.routePolyline)
            .sort(
                (left, right) =>
                    Date.parse(right.startedAt) - Date.parse(left.startedAt)
            )[0];

        if (!latest) {
            return [];
        }

        const points = decodePolyline(latest.routePolyline);
        return points.length > 1 ? [points] : [];
    }, [activities, gpsMode, mode]);

    /* -------------------- history -------------------- */

    const historyEntries: Activity[] = useMemo(
        () =>
            activities
                .filter((activity) =>
                    historyFilter === "all"
                        ? activity.type === "run" || activity.type === "ride"
                        : activity.type === historyFilter
                )
                .sort(
                    (left, right) =>
                        Date.parse(right.startedAt) - Date.parse(left.startedAt)
                ),
        [activities, historyFilter]
    );

    const visibleEntries = historyEntries.slice(0, visibleCount);

    useEffect(() => {
        setVisibleCount(HISTORY_PAGE_SIZE);
    }, [historyFilter]);

    const handleRefresh = useCallback(() => {
        void activitiesQuery.refetch();
        void summaryQuery.refetch();
        void refreshLocation();
    }, [activitiesQuery, refreshLocation, summaryQuery]);

    const [adMessage, setAdMessage] = useState<string | null>(null);

    const openTracking = useCallback(
        (type: "run" | "ride") => {
            navigation.navigate("ActivityTrackingScreen", { type });
        },
        [navigation]
    );

    // Held so the ad's reward callback knows which activity the user asked for:
    // the ad takes over the screen, and the callback fires long after the tap.
    const pendingStartRef = useRef<"run" | "ride" | null>(null);

    const requiresAd = startGateQuery.data?.requiresAd ?? false;

    const rewardedAd = useRewardedAd({
        // No reward session: nothing is credited server-side, so there is
        // nothing for AdMob's verification callback to confirm. The payout is
        // the run itself.
        onRewardEarned: () => {
            const type = pendingStartRef.current ?? "run";
            pendingStartRef.current = null;
            openTracking(type);
        },
        onMessage: setAdMessage,
    });

    const handleStart = useCallback(
        (type: "run" | "ride") => {
            if (!requiresAd) {
                openTracking(type);
                return;
            }

            // A build that can never show an ad must not be able to lock the
            // user out of recording. Failing open costs an impression; failing
            // closed costs the activity.
            if (rewardedAd.isBlocked) {
                openTracking(type);
                return;
            }

            pendingStartRef.current = type;
            rewardedAd.request();
        },
        [openTracking, requiresAd, rewardedAd]
    );

    const typeSummary: ActivityTypeSummary | null = gpsMode
        ? summaryQuery.data?.summary[mode] ?? null
        : null;
    const readinessCopy = readiness ? getReadinessCopy(readiness) : null;
    const canStart = readiness?.status === "ready";
    // Only advertise the gate once it is known to apply and an ad could
    // actually run: promising "watch an ad" on a build with no ad unit would be
    // a button that cannot do what it says.
    const showAdGate = requiresAd && !rewardedAd.isBlocked;

    return (
        <SafeAreaView style={styles.root} edges={["top", "left", "right"]}>
            {/* Ad load failures surface here rather than blocking the screen. */}
            <TopToast message={adMessage} onHide={() => setAdMessage(null)} />

            <View style={styles.header}>
                <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                    style={styles.headerButton}
                    onPress={() => navigation.goBack()}
                >
                    <Ionicons name="arrow-back" size={20} color={colors.text} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Activity</Text>
                <View style={styles.headerButton} />
            </View>

            {isRecordingActive(recordingStatus) ? (
                <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Return to the activity in progress"
                    activeOpacity={0.88}
                    style={styles.resumeBanner}
                    onPress={() =>
                        navigation.navigate("ActivityTrackingScreen", {
                            type: recordingType,
                        })
                    }
                >
                    <Ionicons name="radio-button-on" size={16} color={colors.onAccent} />
                    <Text style={styles.resumeText}>
                        {recordingStatus === "paused"
                            ? `${recordingType === "run" ? "Run" : "Ride"} paused — tap to resume`
                            : `Recording your ${recordingType} — tap to open`}
                    </Text>
                </TouchableOpacity>
            ) : null}

            {/* Pinned rather than scrolled away: in steps mode the content
                below belongs to another screen entirely, and switching back
                must never require scrolling to the top of it first. */}
            <View style={styles.modeSelectorWrap}>
                <View style={styles.modeSelector}>
                    {MODES.map((option) => {
                        const isActive = option.key === mode;

                        return (
                            <TouchableOpacity
                                key={option.key}
                                accessibilityRole="tab"
                                accessibilityState={{ selected: isActive }}
                                accessibilityLabel={option.label}
                                activeOpacity={0.85}
                                style={[
                                    styles.modeOption,
                                    isActive && styles.modeOptionActive,
                                ]}
                                onPress={() => setMode(option.key)}
                            >
                                <Ionicons
                                    name={option.icon}
                                    size={16}
                                    color={isActive ? colors.onAccent : colors.textMuted}
                                />
                                <Text
                                    style={[
                                        styles.modeLabel,
                                        isActive && styles.modeLabelActive,
                                    ]}
                                >
                                    {option.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>
            </View>

            {mode === "steps" ? (
                /* The original step counter, whole: its own chart, ranges,
                   calendar and goal editing, with only its header suppressed
                   because this screen already draws one. */
                <StepCounterScreen embedded />
            ) : (
                <SmoothScrollView
                    contentContainerStyle={styles.content}
                    refreshControl={
                        <RefreshControl
                            refreshing={activitiesQuery.isRefetching}
                            onRefresh={handleRefresh}
                            tintColor={colors.accent}
                            colors={[colors.accent]}
                        />
                    }
                >
                    <View style={styles.mapCard}>
                        <RouteMap
                            segments={lastRouteSegments}
                            currentPoint={currentPoint}
                            interactive
                            followCurrent
                            height={MAP_HEIGHT}
                            // Tapping recentre is the user asking to be found,
                            // which is the one moment worth spending a GPS
                            // acquisition on.
                            onRecenter={() => void refreshLocation()}
                        />

                        {canStart ? (
                            <View style={styles.gpsChip} pointerEvents="none">
                                <Ionicons
                                    name={location ? "location" : "location-outline"}
                                    size={12}
                                    color={location ? colors.success : colors.textMuted}
                                />
                                <Text style={styles.gpsChipText}>
                                    {location
                                        ? `±${Math.max(1, Math.round(location.accuracy ?? 0))} m`
                                        : isLocating
                                            ? "Locating…"
                                            : "No fix yet"}
                                </Text>
                            </View>
                        ) : null}

                        {!canStart && readinessCopy ? (
                            <View style={styles.mapCover}>
                                <View style={styles.permissionIcon}>
                                    <Ionicons
                                        name="location-outline"
                                        size={20}
                                        color={colors.warning}
                                    />
                                </View>
                                <Text style={styles.permissionTitle}>
                                    {readinessCopy.title}
                                </Text>
                                <Text style={styles.permissionBody}>
                                    {readinessCopy.body}
                                </Text>
                                {readinessCopy.actionLabel ? (
                                    <TouchableOpacity
                                        accessibilityRole="button"
                                        activeOpacity={0.86}
                                        disabled={isRequestingPermission}
                                        style={styles.permissionButton}
                                        onPress={() => void handlePermissionAction()}
                                    >
                                        <Text style={styles.permissionButtonText}>
                                            {isRequestingPermission
                                                ? "Please wait…"
                                                : readinessCopy.actionLabel}
                                        </Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                        ) : null}
                    </View>

                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={
                            showAdGate
                                ? `Watch an ad to start a ${mode}`
                                : mode === "run"
                                    ? "Start a run"
                                    : "Start a ride"
                        }
                        activeOpacity={0.88}
                        disabled={!canStart || rewardedAd.isShowing}
                        style={[styles.startButton, !canStart && styles.startButtonDisabled]}
                        onPress={() => handleStart(mode)}
                    >
                        {rewardedAd.isBusy ? (
                            <ActivityIndicator size="small" color={colors.onAccent} />
                        ) : (
                            <Ionicons
                                name={
                                    showAdGate
                                        ? "play-circle"
                                        : mode === "run"
                                            ? "walk"
                                            : "bicycle"
                                }
                                size={20}
                                color={colors.onAccent}
                            />
                        )}
                        <Text style={styles.startButtonText}>
                            {rewardedAd.isBusy
                                ? "LOADING AD…"
                                : showAdGate
                                    ? `WATCH AD TO ${mode === "run" ? "RUN" : "RIDE"}`
                                    : mode === "run"
                                        ? "START RUN"
                                        : "START RIDE"}
                        </Text>
                    </TouchableOpacity>

                    {showAdGate ? (
                        <Text style={styles.adGateNote}>
                            Free plan · one short ad unlocks this {mode}. Members
                            start straight away.
                        </Text>
                    ) : null}

                    <SummaryRow
                        mode={mode}
                        summary={typeSummary}
                        isLoading={summaryQuery.isLoading}
                    />

                    <View style={styles.historyHeader}>
                        <Text style={styles.sectionTitle}>Activity history</Text>
                    </View>

                    <View style={styles.filterRow}>
                        {HISTORY_FILTERS.map((filter) => {
                            const isActive = filter.key === historyFilter;

                            return (
                                <TouchableOpacity
                                    key={filter.key}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected: isActive }}
                                    activeOpacity={0.85}
                                    style={[
                                        styles.filterChip,
                                        isActive && styles.filterChipActive,
                                    ]}
                                    onPress={() => setHistoryFilter(filter.key)}
                                >
                                    <Text
                                        style={[
                                            styles.filterLabel,
                                            isActive && styles.filterLabelActive,
                                        ]}
                                    >
                                        {filter.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    {activitiesQuery.isLoading ? (
                        <SkeletonPulse style={styles.historyList}>
                            <SkeletonBlock style={styles.historySkeleton} radius={radii.card} />
                            <SkeletonBlock style={styles.historySkeleton} radius={radii.card} />
                            <SkeletonBlock style={styles.historySkeleton} radius={radii.card} />
                        </SkeletonPulse>
                    ) : visibleEntries.length === 0 ? (
                        <View style={styles.emptyCard}>
                            <View style={styles.emptyIcon}>
                                <Ionicons
                                    name="map-outline"
                                    size={28}
                                    color={colors.accent}
                                />
                            </View>
                            <Text style={styles.emptyTitle}>Nothing here yet</Text>
                            <Text style={styles.emptyCopy}>
                                Start a run or a ride and it will appear here with
                                its route, distance and pace.
                            </Text>
                        </View>
                    ) : (
                        <>
                            <View style={styles.historyList}>
                                {visibleEntries.map((activity) => (
                                    <ActivityHistoryCard
                                        key={activity.id}
                                        activity={activity}
                                        onPress={() =>
                                            navigation.navigate("ActivityDetailScreen", {
                                                activityId: activity.id,
                                            })
                                        }
                                    />
                                ))}
                            </View>

                            {visibleEntries.length < historyEntries.length ? (
                                <TouchableOpacity
                                    accessibilityRole="button"
                                    activeOpacity={0.85}
                                    style={styles.loadMoreButton}
                                    onPress={() =>
                                        setVisibleCount(
                                            (current) => current + HISTORY_PAGE_SIZE
                                        )
                                    }
                                >
                                    <Text style={styles.loadMoreText}>
                                        Show more
                                    </Text>
                                </TouchableOpacity>
                            ) : null}
                        </>
                    )}
                </SmoothScrollView>
            )}
        </SafeAreaView>
    );
}

/** Lifetime totals for the mode on screen. Hidden until there is one. */
function SummaryRow({
    mode,
    summary,
    isLoading,
}: {
    mode: "run" | "ride";
    summary: ActivityTypeSummary | null;
    isLoading: boolean;
}) {
    const isRun = mode === "run";

    if (isLoading) {
        return (
            <SkeletonPulse style={styles.statRow}>
                <SkeletonBlock style={styles.statSkeleton} radius={radii.card} />
            </SkeletonPulse>
        );
    }

    if (!summary || summary.count === 0) {
        return null;
    }

    const best = isRun
        ? formatPaceFromSeconds(summary.bestPaceSecondsPerKm)
        : summary.bestAverageSpeed > 0
            ? formatSpeedKph(summary.bestAverageSpeed)
            : null;

    return (
        <View style={styles.statRow}>
            <ActivityStatTile
                label="Total"
                value={formatDistanceKm(summary.totalDistanceMeters)}
                unit="km"
            />
            <ActivityStatTile
                label="Time"
                value={formatDurationCompact(summary.totalMovingSeconds)}
            />
            <ActivityStatTile
                label={isRun ? "Best pace" : "Best speed"}
                value={best ?? "—"}
                {...(best ? { unit: isRun ? "/km" : "km/h" } : {})}
            />
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    root: {
        flex: 1,
        backgroundColor: colors.background,
    },
    header: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm,
    },
    headerButton: {
        width: 40,
        height: 40,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
    },
    headerTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
    },
    resumeBanner: {
        marginHorizontal: spacing.lg,
        marginBottom: spacing.sm,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        minHeight: 48,
        borderRadius: radii.card,
        backgroundColor: colors.accent,
    },
    resumeText: {
        flex: 1,
        color: colors.onAccent,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
    },
    content: {
        paddingHorizontal: spacing.lg,
        paddingBottom: spacing.giant,
        gap: spacing.lg,
    },
    modeSelectorWrap: {
        paddingHorizontal: spacing.lg,
        paddingBottom: spacing.md,
    },
    modeSelector: {
        flexDirection: "row",
        gap: spacing.xs,
        padding: spacing.xs,
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
    },
    modeOption: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        // Comfortably tappable while moving.
        minHeight: 44,
        borderRadius: radii.pill,
    },
    modeOptionActive: {
        backgroundColor: colors.accent,
    },
    modeLabel: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        letterSpacing: 1,
    },
    modeLabelActive: {
        color: colors.onAccent,
    },
    mapCard: {
        borderRadius: radii.card,
        overflow: "hidden",
    },
    gpsChip: {
        position: "absolute",
        left: spacing.sm,
        bottom: spacing.sm,
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        paddingHorizontal: spacing.sm,
        paddingVertical: 5,
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
    },
    gpsChipText: {
        color: colors.textSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
    },
    /* Covers the map rather than sitting above it: with no permission there is
       no map to look at, so the space is spent explaining why. */
    mapCover: {
        ...StyleSheet.absoluteFillObject,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: spacing.xl,
        borderRadius: radii.card,
        backgroundColor: colors.card,
    },
    permissionIcon: {
        width: 44,
        height: 44,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
        marginBottom: spacing.sm,
        backgroundColor: colors.warningSoft,
        borderWidth: 1,
        borderColor: colors.warningBorder,
    },
    permissionTitle: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 14,
        textAlign: "center",
    },
    permissionBody: {
        marginTop: 3,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 17,
        textAlign: "center",
    },
    permissionButton: {
        marginTop: spacing.md,
        paddingHorizontal: spacing.lg,
        minHeight: 40,
        justifyContent: "center",
        borderRadius: radii.button,
        backgroundColor: colors.warning,
    },
    permissionButtonText: {
        color: colors.inverseText,
        fontFamily: fonts.button,
        fontSize: 13,
    },
    statRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: spacing.sm,
    },
    startButton: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        // The primary action of the whole screen, and pressed outdoors.
        minHeight: 58,
        borderRadius: radii.button,
        backgroundColor: colors.accent,
    },
    startButtonDisabled: {
        opacity: 0.45,
    },
    startButtonText: {
        color: colors.onAccent,
        fontFamily: fonts.display,
        fontSize: 16,
        letterSpacing: 1.6,
    },
    adGateNote: {
        marginTop: -spacing.sm,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 17,
        textAlign: "center",
    },
    historyHeader: {
        marginTop: spacing.sm,
    },
    sectionTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 17,
    },
    filterRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: spacing.sm,
    },
    filterChip: {
        paddingHorizontal: spacing.lg,
        minHeight: 38,
        justifyContent: "center",
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
    },
    filterChipActive: {
        borderColor: colors.accent,
        backgroundColor: colors.accentSoft,
    },
    filterLabel: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
    },
    filterLabelActive: {
        color: colors.accentSecondary,
    },
    historyList: {
        gap: spacing.sm,
    },
    historySkeleton: {
        height: 92,
    },
    statSkeleton: {
        flex: 1,
        height: 78,
    },
    loadMoreButton: {
        alignSelf: "center",
        paddingHorizontal: spacing.xxl,
        minHeight: 44,
        justifyContent: "center",
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
    },
    loadMoreText: {
        color: colors.text,
        fontFamily: fonts.button,
        fontSize: 14,
    },
    emptyCard: {
        alignItems: "center",
        paddingVertical: spacing.xxxl,
        paddingHorizontal: spacing.lg,
        borderRadius: radii.large,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
    },
    emptyIcon: {
        width: 60,
        height: 60,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
        marginBottom: spacing.md,
    },
    emptyTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 17,
    },
    emptyCopy: {
        marginTop: spacing.xs,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 13,
        lineHeight: 19,
        textAlign: "center",
        maxWidth: 300,
    },
}));
