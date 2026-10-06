import { Ionicons } from "@expo/vector-icons";
import React, { useMemo } from "react";
import { Text, TouchableOpacity, View } from "react-native";

import RoutePreview from "../map/RoutePreview";
import type { Activity } from "../../api/activity";
import {
    formatDistanceKm,
    formatDurationCompact,
    formatPaceFromSeconds,
    formatSpeedKph,
} from "../../services/activity/activityMath";
import { getActivityRouteSegments } from "../../services/activity/activityRoute";
import { isPendingActivityId } from "../../db/offlineActivity";
import { colors, createThemedStyles, fonts, radii, spacing } from "../../styling/theme";

export type ActivityHistoryCardProps = {
    activity: Activity;
    onPress: () => void;
    /** Opens the share sheet for this activity without leaving the list. */
    onSharePress: () => void;
};

const PREVIEW_WIDTH = 76;
const PREVIEW_HEIGHT = 60;

const formatDate = (value: string) =>
    new Date(value).toLocaleDateString(undefined, {
        weekday: "short",
        day: "numeric",
        month: "short",
    });

/**
 * One row of activity history: a run or a ride.
 *
 * Carries a small route drawing when there is a route to draw, and falls back
 * to the type icon when there is not -- rather than a blank box implying a
 * route that was never recorded.
 */
export default function ActivityHistoryCard({
    activity,
    onPress,
    onSharePress,
}: ActivityHistoryCardProps) {
    const routeSegments = useMemo(
        () => getActivityRouteSegments(activity),
        [activity]
    );

    const isRun = activity.type === "run";
    const tempo = isRun
        ? formatPaceFromSeconds(activity.averagePaceSecondsPerKm)
        : activity.averageSpeed > 0
            ? formatSpeedKph(activity.averageSpeed)
            : null;
    const isPending = isPendingActivityId(activity.id);

    return (
        <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`${isRun ? "Run" : "Ride"}, ${formatDistanceKm(activity.distanceMeters)} kilometres, ${formatDate(activity.startedAt)}`}
            activeOpacity={0.85}
            style={styles.card}
            onPress={onPress}
        >
            {routeSegments.length > 0 && routeSegments[0]!.length > 1 ? (
                <View style={styles.preview}>
                    <RoutePreview
                        segments={routeSegments}
                        width={PREVIEW_WIDTH}
                        height={PREVIEW_HEIGHT}
                        strokeColor={colors.accentSecondary}
                        strokeWidth={2.5}
                        padding={8}
                    />
                </View>
            ) : (
                <View style={styles.iconBox}>
                    <Ionicons
                        name={isRun ? "walk" : "bicycle"}
                        size={22}
                        color={colors.accentSecondary}
                    />
                </View>
            )}

            <View style={styles.body}>
                <View style={styles.headerRow}>
                    <Text style={styles.typeLabel}>{isRun ? "Run" : "Ride"}</Text>
                    <Text style={styles.date}>{formatDate(activity.startedAt)}</Text>
                </View>

                <View style={styles.titleRow}>
                    <Text style={styles.title} numberOfLines={1}>
                        {formatDistanceKm(activity.distanceMeters)} km
                    </Text>
                    {isPending ? (
                        <View style={styles.pendingTag}>
                            <Ionicons
                                name="cloud-upload-outline"
                                size={10}
                                color={colors.warning}
                            />
                            <Text style={styles.pendingText}>Uploading</Text>
                        </View>
                    ) : null}
                </View>

                <View style={styles.metricRow}>
                    <Metric
                        value={formatDurationCompact(activity.movingSeconds)}
                        label="time"
                    />
                    {tempo ? (
                        <Metric value={tempo} label={isRun ? "/km" : "km/h"} />
                    ) : null}
                    {activity.calories > 0 ? (
                        <Metric
                            value={String(Math.round(activity.calories))}
                            label="kcal"
                        />
                    ) : null}
                </View>
            </View>

            <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Share this ${isRun ? "run" : "ride"}`}
                activeOpacity={0.82}
                hitSlop={8}
                style={styles.shareButton}
                onPress={onSharePress}
            >
                <Ionicons name="share-social-outline" size={18} color={colors.text} />
            </TouchableOpacity>
        </TouchableOpacity>
    );
}

function Metric({ value, label }: { value: string; label: string }) {
    return (
        <View style={styles.metric}>
            <Text style={styles.metricValue}>{value}</Text>
            <Text style={styles.metricLabel}>{label}</Text>
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    shareButton: {
        width: 36,
        height: 36,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },
    card: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        padding: spacing.md,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
    },
    preview: {
        width: PREVIEW_WIDTH,
        height: PREVIEW_HEIGHT,
        borderRadius: radii.small,
        overflow: "hidden",
        backgroundColor: colors.surface,
        alignItems: "center",
        justifyContent: "center",
    },
    iconBox: {
        width: PREVIEW_WIDTH,
        height: PREVIEW_HEIGHT,
        borderRadius: radii.small,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
    },
    body: {
        flex: 1,
        minWidth: 0,
    },
    headerRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: spacing.sm,
    },
    typeLabel: {
        color: colors.accentSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        letterSpacing: 0.9,
        textTransform: "uppercase",
    },
    date: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 11,
    },
    titleRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
    },
    title: {
        marginTop: 2,
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
        lineHeight: 24,
        flexShrink: 1,
    },
    pendingTag: {
        flexDirection: "row",
        alignItems: "center",
        gap: 3,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: radii.pill,
        backgroundColor: colors.warningSoft,
        borderWidth: 1,
        borderColor: colors.warningBorder,
    },
    pendingText: {
        color: colors.warning,
        fontFamily: fonts.labelStrong,
        fontSize: 9,
    },
    metricRow: {
        marginTop: 6,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.lg,
    },
    metric: {
        flexDirection: "row",
        alignItems: "baseline",
        gap: 3,
    },
    metricValue: {
        color: colors.textSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
    },
    metricLabel: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 11,
    },
}));
