import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useMemo, useState } from "react";
import { RefreshControl, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import ActivityHistoryCard from "../../components/activity/ActivityHistoryCard";
import ActivityStatTile from "../../components/activity/ActivityStatTile";
import ShareSheet from "../../components/share/ShareSheet";
import { buildActivitySharePayload } from "../../components/share/sharePayloads";
import { ROUTE_STICKER_TEMPLATE } from "../../components/share/shareTemplates";
import type { SharePayload } from "../../components/share/shareTypes";
import TopToast from "../../components/TopToast";
import { SkeletonBlock, SkeletonPulse } from "../../components/ui/Skeleton";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import {
    useActivitiesQuery,
    useActivitySummaryQuery,
} from "../../hooks/queries/useActivityQuery";
import {
    formatDistanceKm,
    formatDurationCompact,
    formatPaceFromSeconds,
    formatSpeedKph,
} from "../../services/activity/activityMath";
import { colors, createThemedStyles, fonts, radii, spacing } from "../../styling/theme";
import type { RootStackParamList } from "../../types/types";

type NavigationProp = NativeStackNavigationProp<
    RootStackParamList,
    "ActivityHistoryScreen"
>;

type HistoryFilter = "all" | "run" | "ride";

const HISTORY_FILTERS: Array<{ key: HistoryFilter; label: string }> = [
    { key: "all", label: "All" },
    { key: "run", label: "Runs" },
    { key: "ride", label: "Rides" },
];

const HISTORY_PAGE_SIZE = 15;

export default function ActivityHistoryScreen() {
    const navigation = useNavigation<NavigationProp>();
    const [historyFilter, setHistoryFilter] = useState<HistoryFilter>("all");
    const [visibleCount, setVisibleCount] = useState(HISTORY_PAGE_SIZE);
    const [sharePayload, setSharePayload] = useState<SharePayload | null>(null);
    const [toast, setToast] = useState<string | null>(null);

    const activitiesQuery = useActivitiesQuery();
    const summaryQuery = useActivitySummaryQuery();

    const activities = useMemo(
        () => activitiesQuery.data?.activities ?? [],
        [activitiesQuery.data?.activities]
    );

    const summary = summaryQuery.data?.summary ?? null;

    const historyEntries = useMemo(() => {
        if (historyFilter === "all") return activities;
        return activities.filter((a) => a.type === historyFilter);
    }, [activities, historyFilter]);

    const visibleEntries = useMemo(
        () => historyEntries.slice(0, visibleCount),
        [historyEntries, visibleCount]
    );

    const handleRefresh = useCallback(() => {
        void Promise.all([activitiesQuery.refetch(), summaryQuery.refetch()]);
    }, [activitiesQuery, summaryQuery]);

    // Compute aggregate summary numbers across filters
    const totals = useMemo(() => {
        if (!summary) return null;
        if (historyFilter === "run") return summary.run;
        if (historyFilter === "ride") return summary.ride;

        const totalDist = summary.run.totalDistanceMeters + summary.ride.totalDistanceMeters;
        const totalMoving = summary.run.totalMovingSeconds + summary.ride.totalMovingSeconds;
        const totalCount = summary.run.count + summary.ride.count;

        return {
            count: totalCount,
            totalDistanceMeters: totalDist,
            totalMovingSeconds: totalMoving,
        };
    }, [historyFilter, summary]);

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
                <Text style={styles.headerTitle}>Activity History</Text>
                <View style={styles.headerButton} />
            </View>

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
                {/* Stats Summary */}
                {totals && totals.count > 0 ? (
                    <View style={styles.statRow}>
                        <ActivityStatTile
                            label="Total"
                            value={formatDistanceKm(totals.totalDistanceMeters)}
                            unit="km"
                        />
                        <ActivityStatTile
                            label="Time"
                            value={formatDurationCompact(totals.totalMovingSeconds)}
                        />
                        <ActivityStatTile
                            label="Activities"
                            value={String(totals.count)}
                        />
                    </View>
                ) : null}

                {/* Filter chips */}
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
                                onPress={() => {
                                    setHistoryFilter(filter.key);
                                    setVisibleCount(HISTORY_PAGE_SIZE);
                                }}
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

                {/* Activity List */}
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
                                size={32}
                                color={colors.accent}
                            />
                        </View>
                        <Text style={styles.emptyTitle}>No activities recorded</Text>
                        <Text style={styles.emptyCopy}>
                            Start a run or a ride and it will appear here with
                            its route, distance, and pace.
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
                                    onSharePress={() =>
                                        setSharePayload({
                                            ...buildActivitySharePayload({ activity }),
                                            templates: [ROUTE_STICKER_TEMPLATE],
                                            defaultTemplateId: ROUTE_STICKER_TEMPLATE.id,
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
                                <Text style={styles.loadMoreText}>Show more</Text>
                            </TouchableOpacity>
                        ) : null}
                    </>
                )}
            </SmoothScrollView>

            <ShareSheet
                visible={sharePayload !== null}
                onClose={() => setSharePayload(null)}
                payload={sharePayload}
                downloadOnly
                onSaved={(medium) =>
                    setToast(
                        medium === "gif"
                            ? "GIF saved to your photos"
                            : "Image saved to your photos"
                    )
                }
                onError={setToast}
            />
        </SafeAreaView>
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
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        backgroundColor: colors.background,
    },
    headerButton: {
        width: 40,
        height: 40,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
    },
    headerTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
    },
    content: {
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.md,
        paddingBottom: spacing.giant,
        gap: spacing.lg,
    },
    statRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: spacing.sm,
    },
    filterRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: spacing.sm,
    },
    filterChip: {
        paddingHorizontal: spacing.md,
        paddingVertical: 6,
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
    },
    filterChipActive: {
        borderColor: colors.accent,
        backgroundColor: colors.accentSoft,
    },
    filterLabel: {
        color: colors.textMuted,
        fontFamily: fonts.label,
        fontSize: 12,
    },
    filterLabelActive: {
        color: colors.accentSecondary,
    },
    historyList: {
        gap: spacing.sm,
    },
    historySkeleton: {
        width: "100%",
        height: 78,
    },
    loadMoreButton: {
        alignSelf: "center",
        paddingHorizontal: spacing.xxl,
        minHeight: 44,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
    },
    loadMoreText: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 14,
    },
    emptyCard: {
        alignItems: "center",
        paddingVertical: spacing.xxxl,
        paddingHorizontal: spacing.lg,
        gap: spacing.sm,
        borderRadius: radii.large,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        marginTop: spacing.md,
    },
    emptyIcon: {
        width: 60,
        height: 60,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
        marginBottom: spacing.xs,
    },
    emptyTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 16,
    },
    emptyCopy: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 13,
        lineHeight: 18,
        textAlign: "center",
        maxWidth: 260,
    },
}));
