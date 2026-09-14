import { Ionicons } from "@expo/vector-icons";
import { RouteProp, useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import ActivityStatTile from "../../components/activity/ActivityStatTile";
import RouteMap from "../../components/map/RouteMap";
import {
    buildPaceStops,
    buildSplitMarkers,
} from "../../components/map/routeGeometry";
import ShareSheet from "../../components/share/ShareSheet";
import { buildActivitySharePayload } from "../../components/share/sharePayloads";
import SequencedBottomSheetModal from "../../components/ui/SequencedBottomSheetModal";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import TopToast from "../../components/TopToast";
import type { ActivitySplit } from "../../api/activity";
import { isPendingActivityId } from "../../db/offlineActivity";
import { useActivityQuery } from "../../hooks/queries/useActivityQuery";
import { useDeleteActivityMutation } from "../../hooks/mutations/useActivityMutation";
import {
    formatDistanceKm,
    formatDuration,
    formatDurationCompact,
    formatPaceFromSeconds,
    formatSpeedKph,
} from "../../services/activity/activityMath";
import { getActivityRouteSegments } from "../../services/activity/activityRoute";
import { colors, createThemedStyles, fonts, radii, spacing } from "../../styling/theme";
import { useThemeStore } from "../../store/themeStore";
import type { RootStackParamList } from "../../types/types";

type NavigationProp = NativeStackNavigationProp<
    RootStackParamList,
    "ActivityDetailScreen"
>;

const MAP_HEIGHT = 300;

/**
 * A completed run or ride in full: route, metrics, and per-kilometre splits.
 *
 * Metrics the recording did not produce are omitted rather than zeroed. A phone
 * with no altitude fix gets no elevation card at all, because "0 m climbed" is
 * a measurement and "we did not measure it" is not.
 */
export default function ActivityDetailScreen() {
    useThemeStore((state) => state.scheme);
    const navigation = useNavigation<NavigationProp>();
    const route = useRoute<RouteProp<RootStackParamList, "ActivityDetailScreen">>();

    const activityId = route.params.activityId;
    const activityQuery = useActivityQuery(activityId);
    const deleteActivity = useDeleteActivityMutation();

    const [isShareOpen, setIsShareOpen] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [toast, setToast] = useState<string | null>(null);

    const activity = activityQuery.data?.activity ?? null;
    const isRun = activity?.type === "run";
    const isPending = isPendingActivityId(activityId);

    // Split at the recording gaps rather than drawn as one line: the straight
    // run between the last fix before a gap and the first one after it is not a
    // route anyone travelled, and drawing it puts the user on roads that do not
    // exist.
    const routeSegments = useMemo(
        () => getActivityRouteSegments(activity),
        [activity]
    );

    // The splits were measured along the whole route in order, so the pace
    // colouring and the numbered pins read it flattened -- the breaks matter to
    // what is drawn, not to how far in a given kilometre falls.
    const routePoints = useMemo(() => routeSegments.flat(), [routeSegments]);

    const hasRoute = routePoints.length > 1;

    // Both read the stored polyline against the stored splits, so they agree
    // with the numbers in the splits table further down the screen.
    const paceStops = useMemo(
        () => buildPaceStops(routePoints, activity?.splits ?? []),
        [activity?.splits, routePoints]
    );
    const splitMarkers = useMemo(
        () => buildSplitMarkers(routePoints, activity?.splits ?? []),
        [activity?.splits, routePoints]
    );

    const sharePayload = useMemo(
        () =>
            activity
                ? buildActivitySharePayload({ activity, segments: routeSegments })
                : null,
        [activity, routeSegments]
    );

    const handleDelete = useCallback(async () => {
        setConfirmDelete(false);
        try {
            await deleteActivity.mutateAsync(activityId);
            navigation.goBack();
        } catch (error) {
            setToast(
                error instanceof Error
                    ? error.message
                    : "Could not delete this activity."
            );
        }
    }, [activityId, deleteActivity, navigation]);

    if (activityQuery.isLoading) {
        return (
            <SafeAreaView style={styles.root} edges={["top", "left", "right"]}>
                <View style={styles.centered}>
                    <ActivityIndicator size="large" color={colors.accent} />
                </View>
            </SafeAreaView>
        );
    }

    if (!activity) {
        return (
            <SafeAreaView style={styles.root} edges={["top", "left", "right"]}>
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

                <View style={styles.centered}>
                    <Ionicons
                        name="alert-circle-outline"
                        size={32}
                        color={colors.textMuted}
                    />
                    <Text style={styles.emptyTitle}>Activity unavailable</Text>
                    <Text style={styles.emptyCopy}>
                        {activityQuery.isError
                            ? "We could not load this activity. Check your connection and try again."
                            : "This activity is no longer available."}
                    </Text>
                    <TouchableOpacity
                        accessibilityRole="button"
                        activeOpacity={0.86}
                        style={styles.retryButton}
                        onPress={() => void activityQuery.refetch()}
                    >
                        <Text style={styles.retryText}>Try again</Text>
                    </TouchableOpacity>
                </View>
            </SafeAreaView>
        );
    }

    const startedAt = new Date(activity.startedAt);
    const tempo = isRun
        ? formatPaceFromSeconds(activity.averagePaceSecondsPerKm)
        : activity.averageSpeed > 0
            ? formatSpeedKph(activity.averageSpeed)
            : null;

    return (
        <SafeAreaView style={styles.root} edges={["top", "left", "right"]}>
            <TopToast message={toast} onHide={() => setToast(null)} />

            <View style={styles.header}>
                <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                    style={styles.headerButton}
                    onPress={() => navigation.goBack()}
                >
                    <Ionicons name="arrow-back" size={20} color={colors.text} />
                </TouchableOpacity>

                <View style={styles.headerCenter}>
                    <Text style={styles.headerKicker}>
                        {isRun ? "RUN" : "RIDE"}
                    </Text>
                    <Text style={styles.headerDate}>
                        {startedAt.toLocaleDateString(undefined, {
                            weekday: "short",
                            day: "numeric",
                            month: "short",
                        })}
                    </Text>
                </View>

                <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Share this activity"
                    style={styles.headerButton}
                    onPress={() => setIsShareOpen(true)}
                >
                    <Ionicons
                        name="share-social-outline"
                        size={20}
                        color={colors.text}
                    />
                </TouchableOpacity>
            </View>

            <SmoothScrollView contentContainerStyle={styles.content}>
                {isPending ? (
                    <View style={styles.pendingBanner}>
                        <Ionicons
                            name="cloud-upload-outline"
                            size={16}
                            color={colors.warning}
                        />
                        <Text style={styles.pendingText}>
                            Saved on this device. It will sync when you are back
                            online.
                        </Text>
                    </View>
                ) : null}

                {hasRoute ? (
                    <RouteMap
                        segments={routeSegments}
                        startPoint={activity.startCoordinate}
                        endPoint={activity.endCoordinate}
                        initialBounds={activity.bounds}
                        paceStops={paceStops}
                        splitMarkers={splitMarkers}
                        animateDraw
                        interactive
                        height={MAP_HEIGHT}
                    />
                ) : (
                    <View style={styles.noRouteCard}>
                        <Ionicons
                            name="navigate-outline"
                            size={24}
                            color={colors.textMuted}
                        />
                        <Text style={styles.noRouteText}>
                            No route was recorded for this activity.
                        </Text>
                    </View>
                )}

                <View style={styles.heroRow}>
                    <ActivityStatTile
                        label="Distance"
                        value={formatDistanceKm(activity.distanceMeters)}
                        unit="km"
                        wide
                    />
                </View>

                <View style={styles.statRow}>
                    <ActivityStatTile
                        label="Moving time"
                        value={formatDuration(activity.movingSeconds)}
                    />
                    <ActivityStatTile
                        label="Elapsed"
                        value={formatDuration(activity.elapsedSeconds)}
                    />
                    {tempo ? (
                        <ActivityStatTile
                            label={isRun ? "Avg pace" : "Avg speed"}
                            value={tempo}
                            unit={isRun ? "/km" : "km/h"}
                        />
                    ) : null}
                    {activity.calories > 0 ? (
                        <ActivityStatTile
                            label="Calories"
                            value={String(Math.round(activity.calories))}
                            unit="kcal"
                            hint="Estimated from distance, time and body weight"
                        />
                    ) : null}
                    {activity.maxSpeed > 0 ? (
                        <ActivityStatTile
                            label="Max speed"
                            value={formatSpeedKph(activity.maxSpeed)}
                            unit="km/h"
                        />
                    ) : null}
                    {activity.elevationGainMeters !== null ? (
                        <ActivityStatTile
                            label="Elevation gain"
                            value={String(Math.round(activity.elevationGainMeters))}
                            unit="m"
                        />
                    ) : null}
                    {activity.elevationLossMeters !== null ? (
                        <ActivityStatTile
                            label="Elevation loss"
                            value={String(Math.round(activity.elevationLossMeters))}
                            unit="m"
                        />
                    ) : null}
                </View>

                <View style={styles.metaCard}>
                    <MetaRow
                        label="Started"
                        value={startedAt.toLocaleTimeString(undefined, {
                            hour: "numeric",
                            minute: "2-digit",
                        })}
                    />
                    <MetaRow
                        label="Finished"
                        value={new Date(activity.endedAt).toLocaleTimeString(
                            undefined,
                            { hour: "numeric", minute: "2-digit" }
                        )}
                    />
                    <MetaRow
                        label="Activity"
                        value={isRun ? "Run" : "Ride"}
                    />
                    {activity.sampleCount > 0 ? (
                        <MetaRow
                            label="GPS points"
                            value={`${activity.sampleCount.toLocaleString()} recorded`}
                        />
                    ) : null}
                </View>

                <SplitsSection splits={activity.splits} isRun={Boolean(isRun)} />

                {!isPending ? (
                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel="Delete this activity"
                        activeOpacity={0.86}
                        style={styles.deleteButton}
                        onPress={() => setConfirmDelete(true)}
                    >
                        <Ionicons
                            name="trash-outline"
                            size={16}
                            color={colors.danger}
                        />
                        <Text style={styles.deleteText}>Delete activity</Text>
                    </TouchableOpacity>
                ) : null}
            </SmoothScrollView>

            <ShareSheet
                visible={isShareOpen}
                onClose={() => setIsShareOpen(false)}
                payload={sharePayload}
                onShared={() => setToast("Shared from Aurax")}
                onSaved={(medium) =>
                    setToast(
                        medium === "gif"
                            ? "GIF saved to your photos"
                            : "Image saved to your photos"
                    )
                }
                onError={setToast}
            />

            <SequencedBottomSheetModal
                visible={confirmDelete}
                onClose={() => setConfirmDelete(false)}
                sheetStyle={styles.confirmSheet}
            >
                {(close) => (
                    <>
                        <View style={styles.confirmHandle} />
                        <Text style={styles.confirmTitle}>Delete this activity?</Text>
                        <Text style={styles.confirmBody}>
                            The route, splits and stats for this{" "}
                            {isRun ? "run" : "ride"} will be permanently removed.
                        </Text>

                        <TouchableOpacity
                            accessibilityRole="button"
                            activeOpacity={0.88}
                            disabled={deleteActivity.isPending}
                            style={styles.confirmDeleteButton}
                            onPress={() => void handleDelete()}
                        >
                            {deleteActivity.isPending ? (
                                <ActivityIndicator
                                    size="small"
                                    color={colors.onDanger}
                                />
                            ) : (
                                <Text style={styles.confirmDeleteText}>
                                    Delete
                                </Text>
                            )}
                        </TouchableOpacity>

                        <TouchableOpacity
                            accessibilityRole="button"
                            activeOpacity={0.88}
                            style={styles.confirmCancelButton}
                            onPress={close}
                        >
                            <Text style={styles.confirmCancelText}>Cancel</Text>
                        </TouchableOpacity>
                    </>
                )}
            </SequencedBottomSheetModal>
        </SafeAreaView>
    );
}

function MetaRow({ label, value }: { label: string; value: string }) {
    return (
        <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>{label}</Text>
            <Text style={styles.metaValue}>{value}</Text>
        </View>
    );
}

/**
 * Per-kilometre splits with a relative pace bar.
 *
 * Hidden entirely below one kilometre: a single partial split is not a
 * breakdown of anything, and a chart of one bar implies a comparison that does
 * not exist. The final partial split is labelled as partial so its faster-
 * looking pace is not mistaken for a finishing sprint.
 */
function SplitsSection({
    splits,
    isRun,
}: {
    splits: ActivitySplit[];
    isRun: boolean;
}) {
    const usable = splits.filter((split) => split.movingSeconds > 0);

    if (usable.length < 2) {
        return null;
    }

    const speeds = usable.map((split) => split.averageSpeed);
    const fastest = Math.max(...speeds);

    return (
        <View style={styles.splitsCard}>
            <Text style={styles.sectionTitle}>Splits</Text>
            <Text style={styles.sectionSubtitle}>
                {isRun ? "Pace per kilometre" : "Speed per kilometre"}
            </Text>

            {usable.map((split) => {
                const isPartial = split.distanceMeters < 990;
                const ratio =
                    fastest > 0 ? Math.max(0.08, split.averageSpeed / fastest) : 0;
                const value = isRun
                    ? formatPaceFromSeconds(split.paceSecondsPerKm)
                    : formatSpeedKph(split.averageSpeed);

                return (
                    <View key={split.splitIndex} style={styles.splitRow}>
                        <Text style={styles.splitIndex}>
                            {isPartial
                                ? `${(split.distanceMeters / 1000).toFixed(2)}`
                                : split.splitIndex}
                        </Text>

                        <View style={styles.splitBarTrack}>
                            <View
                                style={[
                                    styles.splitBarFill,
                                    { width: `${ratio * 100}%` },
                                    isPartial && styles.splitBarPartial,
                                ]}
                            />
                        </View>

                        <View style={styles.splitValues}>
                            <Text style={styles.splitValue}>
                                {value ?? "—"}
                            </Text>
                            <Text style={styles.splitMeta}>
                                {formatDurationCompact(split.movingSeconds)}
                                {isPartial ? " · partial" : ""}
                            </Text>
                        </View>
                    </View>
                );
            })}
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    root: {
        flex: 1,
        backgroundColor: colors.background,
    },
    centered: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: spacing.xl,
        gap: spacing.sm,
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
    headerCenter: {
        alignItems: "center",
    },
    headerKicker: {
        color: colors.accentSecondary,
        fontFamily: fonts.display,
        fontSize: 16,
        letterSpacing: 2.4,
    },
    headerDate: {
        marginTop: 1,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 12,
    },
    headerTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
    },
    content: {
        paddingHorizontal: spacing.lg,
        paddingBottom: spacing.giant,
        gap: spacing.lg,
    },
    pendingBanner: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.md,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.warningBorder,
        backgroundColor: colors.warningSoft,
    },
    pendingText: {
        flex: 1,
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 17,
    },
    noRouteCard: {
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        paddingVertical: spacing.xxxl,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
    },
    noRouteText: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 13,
    },
    heroRow: {
        flexDirection: "row",
    },
    statRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: spacing.sm,
    },
    metaCard: {
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        paddingHorizontal: spacing.md,
    },
    metaRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        minHeight: 48,
        borderBottomWidth: 1,
        borderBottomColor: colors.borderSoft,
    },
    metaLabel: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 13,
    },
    metaValue: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
    },
    splitsCard: {
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        padding: spacing.md,
        gap: spacing.sm,
    },
    sectionTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 17,
    },
    sectionSubtitle: {
        marginTop: -4,
        marginBottom: spacing.xs,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 12,
    },
    splitRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        minHeight: 44,
    },
    splitIndex: {
        width: 34,
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
    },
    splitBarTrack: {
        flex: 1,
        height: 10,
        borderRadius: radii.pill,
        backgroundColor: colors.surfaceMuted,
        overflow: "hidden",
    },
    splitBarFill: {
        height: "100%",
        borderRadius: radii.pill,
        backgroundColor: colors.accent,
    },
    splitBarPartial: {
        backgroundColor: colors.inactive,
    },
    splitValues: {
        width: 86,
        alignItems: "flex-end",
    },
    splitValue: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 14,
    },
    splitMeta: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 10,
    },
    deleteButton: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        minHeight: 48,
        borderRadius: radii.button,
        borderWidth: 1,
        borderColor: colors.dangerBorder,
        backgroundColor: colors.dangerSoft,
    },
    deleteText: {
        color: colors.danger,
        fontFamily: fonts.button,
        fontSize: 14,
    },
    emptyTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 17,
    },
    emptyCopy: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 13,
        lineHeight: 19,
        textAlign: "center",
    },
    retryButton: {
        marginTop: spacing.md,
        paddingHorizontal: spacing.xxl,
        minHeight: 46,
        justifyContent: "center",
        borderRadius: radii.button,
        backgroundColor: colors.accent,
    },
    retryText: {
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 14,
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
    confirmDeleteButton: {
        marginTop: spacing.xl,
        minHeight: 52,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radii.button,
        backgroundColor: colors.danger,
    },
    confirmDeleteText: {
        color: colors.onDanger,
        fontFamily: fonts.button,
        fontSize: 15,
    },
    confirmCancelButton: {
        marginTop: spacing.sm,
        minHeight: 52,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radii.button,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
    },
    confirmCancelText: {
        color: colors.text,
        fontFamily: fonts.button,
        fontSize: 15,
    },
}));
