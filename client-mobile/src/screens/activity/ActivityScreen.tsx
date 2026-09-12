import { Ionicons } from "@expo/vector-icons";
import axios from "axios";
import { RouteProp, useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import ActivityHistoryCard from "../../components/activity/ActivityHistoryCard";
import ActivityStatTile from "../../components/activity/ActivityStatTile";
import ActivityStartCostSheet from "../../components/activity/ActivityStartCostSheet";
import RouteMap from "../../components/map/RouteMap";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import { useBottomSafeInset } from "../../utils/safeArea";
import { SkeletonBlock, SkeletonPulse } from "../../components/ui/Skeleton";
import StepCounterScreen from "../HomeScreen/StepCounterScreen";
import type { Activity, ActivityTypeSummary } from "../../api/activity";
import {
    useActivitiesQuery,
    useActivityStartGateQuery,
    useActivitySummaryQuery,
    useChargeActivityStartMutation,
} from "../../hooks/queries/useActivityQuery";
import {
    useClaimAdRewardMutation,
    useCreateAdRewardSessionMutation,
} from "../../hooks/mutations/useShopMutation";
import { useShopQuery } from "../../hooks/queries/useShopQuery";
import type { AdRewardVerificationMode } from "../../api/shop";
import { OPEN_ACTIVITY_START_GATE } from "../../api/activity";
import { useRewardedAd } from "../../components/ads/useRewardedAd";
import TopToast from "../../components/TopToast";
import {
    formatDistanceKm,
    formatDurationCompact,
    formatPaceFromSeconds,
    formatSpeedKph,
    type GeoPoint,
} from "../../services/activity/activityMath";
import { getActivityRouteSegments } from "../../services/activity/activityRoute";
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
    const insets = useSafeAreaInsets();
    const bottomInset = useBottomSafeInset();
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

    // The initial state above only runs on mount, so arriving here from the
    // quick-action sheet while the hub is already in the stack would land on
    // whichever tab was last open. Following the param covers that; it is keyed
    // on the value, so it never fights a tab the user picked by hand.
    const requestedMode = route.params?.initialMode;
    useEffect(() => {
        if (requestedMode) {
            setMode(requestedMode);
        }
    }, [requestedMode]);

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
     * A fresh fix: an explicit ask -- pull to refresh, the map's recentre
     * button -- or the arrival path below when there was no cached fix to show.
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

        if (session !== locationSessionRef.current) {
            return;
        }

        if (cached) {
            setLocation(cached);
            return;
        }

        // Nothing remembered and nothing recent enough from the OS. That is the
        // ordinary state on a fresh launch -- the process-level cache starts
        // empty and getLastKnownPositionAsync only looks two minutes back -- so
        // treating it as "no location" left the map blank until the user
        // thought to tap recentre. Acquiring here costs the radio exactly once,
        // and only when there was genuinely nothing to draw.
        await refreshLocation();
    }, [refreshLocation]);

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

        return getActivityRouteSegments(latest);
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

    const gate = startGateQuery.data ?? OPEN_ACTIVITY_START_GATE;
    const requiresAd = gate.requiresAd;
    const coinCost = gate.coinCost;

    /*
     * The coin toll.
     *
     * Which activity the sheet is open for, rather than a boolean, because the
     * sheet names the activity and has to keep naming the same one after the
     * user goes off to watch an ad and comes back.
     */
    const [costSheetFor, setCostSheetFor] = useState<"run" | "ride" | null>(null);
    const [chargeError, setChargeError] = useState<string | null>(null);
    const [isCreditingAd, setIsCreditingAd] = useState(false);
    const chargeMutation = useChargeActivityStartMutation();

    // Only for what the ad button needs to say, and only once the sheet is up:
    // the hub should not pull the whole shop on every visit to show a map.
    const shopQuery = useShopQuery(costSheetFor !== null);
    const createAdSessionMutation = useCreateAdRewardSessionMutation();
    const claimAdRewardMutation = useClaimAdRewardMutation();

    /**
     * Pays the toll, then starts.
     *
     * In that order deliberately. Starting first and charging afterwards would
     * mean either letting an unpayable run through or killing a run already in
     * progress, and both are worse than one extra second before the map moves.
     */
    const payAndStart = useCallback(
        async (type: "run" | "ride") => {
            setChargeError(null);

            try {
                await chargeMutation.mutateAsync(type);
                setCostSheetFor(null);
                openTracking(type);
            } catch (error) {
                // A refusal and an unreachable server are not the same thing.
                //
                // "Not enough coins" is an answer, and the sheet stays up with
                // the refreshed balance and both ways out still on it. No answer
                // at all -- no signal at the trailhead, the API down -- is not,
                // and recording is the one thing this app has to do without a
                // network: the route is written to SQLite and the finished
                // activity uploads from a queue whenever the signal returns.
                //
                // So an uncollected toll loses a few coins and a blocked start
                // loses the run. The gate on the server fails open for exactly
                // this reason, and so does this.
                const unreachable =
                    axios.isAxiosError(error) &&
                    (!error.response || error.response.status >= 500);

                if (unreachable) {
                    setCostSheetFor(null);
                    openTracking(type);
                    return;
                }

                setChargeError(
                    axios.isAxiosError<{ message?: string }>(error)
                        ? error.response?.data?.message ??
                              "Could not start this activity. Please try again."
                        : "Could not start this activity. Please try again."
                );
                void startGateQuery.refetch();
            }
        },
        [chargeMutation, openTracking, startGateQuery]
    );

    /**
     * Turns a watched ad into coins, then waits for the wallet to show them.
     *
     * Both verification modes end at the same question -- has the balance moved
     * -- so both are answered by re-reading the gate rather than by trusting the
     * ad. Client mode has to ask for the credit first; server-side verification
     * credits out of band and only needs waiting for.
     */
    const handleAdRewardEarned = useCallback(
        async (mode: AdRewardVerificationMode) => {
            setIsCreditingAd(true);
            setChargeError(null);

            try {
                if (mode === "client") {
                    await claimAdRewardMutation.mutateAsync(
                        `activity-ad:${Date.now()}:${Math.random().toString(36).slice(2)}`
                    );
                }

                // Backing off rather than hammering: SSV lands when AdMob's
                // callback does, which is usually fast and occasionally not.
                for (const delayMs of [600, 1200, 2400, 4000]) {
                    await new Promise((resolve) => setTimeout(resolve, delayMs));

                    const refreshed = await startGateQuery.refetch();
                    if (refreshed.data?.canAfford) {
                        return;
                    }
                }

                setChargeError(
                    "Your coins have not arrived yet. Give it a moment and try again."
                );
            } catch (error) {
                setChargeError(
                    axios.isAxiosError<{ message?: string }>(error)
                        ? error.response?.data?.message ??
                              "Could not add your coins. Please try again."
                        : "Could not add your coins. Please try again."
                );
            } finally {
                setIsCreditingAd(false);
            }
        },
        [claimAdRewardMutation, startGateQuery]
    );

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
            // The toll is shown before it is taken. One more tap, in exchange
            // for never having coins disappear from a button that did not say
            // it would spend them.
            if (coinCost > 0) {
                setChargeError(null);
                setCostSheetFor(type);
                return;
            }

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
        [coinCost, openTracking, requiresAd, rewardedAd]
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

    /*
     * The chrome, built once and placed by whichever layout runs below.
     *
     * Steps mode hands the screen to another screen entirely and keeps the
     * ordinary stacked layout; run and ride put the map behind everything and
     * float the same controls on top of it. Sharing the markup is what stops
     * the two drifting into different headers.
     */
    const header = (
        <View style={styles.header} pointerEvents="box-none">
            <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Go back"
                style={styles.headerButton}
                onPress={() => navigation.goBack()}
            >
                <Ionicons name="arrow-back" size={20} color={colors.text} />
            </TouchableOpacity>
            {gpsMode ? <View style={styles.headerButton} /> : (
                <Text style={styles.headerTitle}>Activity</Text>
            )}
            {gpsMode ? (
                <View
                    accessible
                    accessibilityRole="image"
                    accessibilityLabel="Activity"
                    style={styles.activityIcon}
                >
                    <Ionicons name="pulse" size={22} color={colors.onAccent} />
                </View>
            ) : <View style={styles.headerButton} />}
        </View>
    );

    const resumeBanner = isRecordingActive(recordingStatus) ? (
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
    ) : null;

    /* Pinned rather than scrolled away: in steps mode the content below belongs
       to another screen entirely, and switching back must never require
       scrolling to the top of it first. */
    const modeSelector = (
        <View style={styles.modeSelectorWrap} pointerEvents="box-none">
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
    );

    if (!gpsMode) {
        return (
            <SafeAreaView style={styles.root} edges={["top", "left", "right"]}>
                {/* Ad load failures surface here rather than blocking the screen. */}
                <TopToast message={adMessage} onHide={() => setAdMessage(null)} />
                {header}
                {resumeBanner}
                {modeSelector}

                {/* The original step counter, whole: its own chart, ranges,
                    calendar and goal editing, with only its header suppressed
                    because this screen already draws one. */}
                <StepCounterScreen embedded />
            </SafeAreaView>
        );
    }

    return (
        <View style={styles.root}>
            <View style={[styles.systemBar, { height: insets.top }]} />

            <View style={styles.body}>
                {/* The map is the screen. Where you are is the reason to be
                    here, so it gets the whole of it and everything else floats
                    over. */}
                <View style={styles.mapLayer}>
                    <RouteMap
                        segments={lastRouteSegments}
                        currentPoint={currentPoint}
                        interactive
                        followCurrent
                        height={0}
                        style={styles.map}
                        // Tapping recentre is the user asking to be found, which
                        // is the one moment worth spending a GPS acquisition on.
                        onRecenter={() => void refreshLocation()}
                    />
                </View>

                {/* box-none throughout: the gaps between the floating controls
                    belong to the map underneath, or it would be a map nobody
                    can pan. */}
                <View style={styles.overlay} pointerEvents="box-none">
                    {header}
                    <View style={styles.overlaySpacer} pointerEvents="none" />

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
                        <View style={styles.permissionCard}>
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

                    <View style={styles.sheet}>
                        {/* Reads as something that could be pulled up, and is: the
                            list below it scrolls inside the sheet while the map
                            stays where the user left it. */}
                        <View style={styles.sheetHandle} />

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
                                            : coinCost > 0
                                                ? `START ${mode === "run" ? "RUN" : "RIDE"} · ${coinCost} COINS`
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
                            ) : coinCost > 0 ? (
                                <Text style={styles.adGateNote}>
                                    Free plan · {coinCost} coins per {mode}, and you
                                    have {gate.coinBalance}. A coin pass removes the
                                    cost.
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
                    </View>
                </View>
            </View>

            <View style={[styles.systemBar, { height: bottomInset }]} />

            {costSheetFor ? (
                <ActivityStartCostSheet
                    visible
                    activityType={costSheetFor}
                    coinCost={coinCost}
                    coinBalance={gate.coinBalance}
                    isCharging={chargeMutation.isPending}
                    error={chargeError}
                    adRewardCoins={shopQuery.data?.shop.adReward.rewardCoins ?? null}
                    adRewardsLeftToday={
                        shopQuery.data?.shop.adReward.remainingToday ?? null
                    }
                    isAdRewardPending={isCreditingAd}
                    createRewardSession={() =>
                        createAdSessionMutation.mutateAsync()
                    }
                    onRewardEarned={handleAdRewardEarned}
                    onAdMessage={setAdMessage}
                    onClose={() => setCostSheetFor(null)}
                    onStart={() => void payAndStart(costSheetFor)}
                    onOpenShop={() => {
                        setCostSheetFor(null);
                        // The shop is a tab, not a screen of its own, so this
                        // asks the shell to open on it rather than pushing.
                        navigation.navigate("Main", { initialTab: "Shop" });
                    }}
                />
            ) : null}

            {/* Ad load failures surface here rather than blocking the screen,
                and over the floating chrome rather than under it. */}
            <TopToast message={adMessage} onHide={() => setAdMessage(null)} />
        </View>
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
    activityIcon: {
        width: 40,
        height: 40,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radii.pill,
        backgroundColor: colors.accent,
    },
    headerTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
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
    map: {
        flex: 1,
        height: "100%",
        // Edge to edge: a radius here would show the screen background through
        // the corners of a map that is meant to be the screen.
        borderRadius: 0,
    },
    overlay: {
        ...StyleSheet.absoluteFill,
    },
    overlaySpacer: {
        flex: 1,
    },
    /**
     * What makes a control readable on top of a map.
     *
     * The map is dark but it is not a flat colour -- a label sitting on a pale
     * road reads as a smudge without its own ground under it.
     */
    floatingControl: {
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
    },
    floatingPill: {
        paddingHorizontal: spacing.md,
        paddingVertical: 4,
        overflow: "hidden",
        borderRadius: radii.pill,
        backgroundColor: colors.card,
    },
    // The map is now the screen. This wrapper only anchors the start action.
    sheet: {
        backgroundColor: "transparent",
    },
    sheetHandle: {
        display: "none",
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
        paddingBottom: spacing.lg,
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
    gpsChip: {
        display: "none",
        alignSelf: "flex-start",
        marginLeft: spacing.lg,
        marginBottom: spacing.sm,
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
    /* Floats over the map rather than covering it. Without permission the map
       has nothing of yours on it, but it is still a map, and hiding it to
       explain that leaves the screen emptier than it needs to be. */
    permissionCard: {
        marginHorizontal: spacing.lg,
        marginBottom: spacing.sm,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: spacing.xl,
        paddingVertical: spacing.lg,
        borderRadius: radii.card,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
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
        display: "none",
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
        display: "none",
        marginTop: -spacing.sm,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 17,
        textAlign: "center",
    },
    historyHeader: {
        display: "none",
        marginTop: spacing.sm,
    },
    sectionTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 17,
    },
    filterRow: {
        display: "none",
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
        display: "none",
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
        display: "none",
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
        display: "none",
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
