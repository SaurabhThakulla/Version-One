import { RouteProp, useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useMemo, useState } from "react";
import { View } from "react-native";

import CompletionLayout, {
    type CompletionAction,
    type CompletionHighlight,
    type CompletionStat,
} from "../../components/completion/CompletionLayout";
import RouteMap from "../../components/map/RouteMap";
import { buildPaceStops } from "../../components/map/routeGeometry";
import ShareSheet from "../../components/share/ShareSheet";
import { buildActivitySharePayload } from "../../components/share/sharePayloads";
import TopToast from "../../components/TopToast";
import {
    useActivitiesQuery,
    useActivityQuery,
} from "../../hooks/queries/useActivityQuery";
import { resolveLocalAchievements } from "../../services/activity/activityAchievements";
import {
    formatDistanceKm,
    formatPaceFromSeconds,
    formatSpeedKph,
    type GeoPoint,
} from "../../services/activity/activityMath";
import { getActivityRouteSegments } from "../../services/activity/activityRoute";
import type { ActivitySplit } from "../../api/activity";
import { createThemedStyles } from "../../styling/theme";
import { useThemeStore } from "../../store/themeStore";
import type { RootStackParamList } from "../../types/types";

type NavigationProp = NativeStackNavigationProp<
    RootStackParamList,
    "ActivityCompleteScreen"
>;

const PREVIEW_HEIGHT = 190;

/**
 * The Aurax celebration for a finished run or ride.
 *
 * Shares the completion layout with workouts so the two feel like one system,
 * but the headline is activity-specific: "MILES CONQUERED" for a run, "ROAD
 * CONQUERED" for a ride, rather than a generic "Activity finished".
 */
export default function ActivityCompleteScreen() {
    useThemeStore((state) => state.scheme);
    const navigation = useNavigation<NavigationProp>();
    const route = useRoute<RouteProp<RootStackParamList, "ActivityCompleteScreen">>();

    const activityId = route.params.activityId;
    const activityQuery = useActivityQuery(activityId);
    const historyQuery = useActivitiesQuery();

    const [isShareOpen, setIsShareOpen] = useState(false);
    const [toast, setToast] = useState<string | null>(null);

    const activity = activityQuery.data?.activity ?? null;
    const history = useMemo(
        () => historyQuery.data?.activities ?? [],
        [historyQuery.data?.activities]
    );

    const isRun = activity?.type === "run";

    // Split at the recording gaps, so a run the OS interrupted shows the break
    // instead of a straight line across whatever the phone missed.
    const routeSegments = useMemo(
        () => getActivityRouteSegments(activity),
        [activity]
    );

    const achievements = useMemo(
        () => (activity ? resolveLocalAchievements(activity, history) : []),
        [activity, history]
    );

    const stats: CompletionStat[] = useMemo(() => {
        if (!activity) {
            return [];
        }

        const collected: CompletionStat[] = [
            {
                id: "distance",
                value: activity.distanceMeters / 1000,
                format: (value) => (value < 10 ? value.toFixed(2) : value.toFixed(1)),
                unit: "km",
                label: "Distance",
            },
            {
                id: "duration",
                value: Math.round(activity.movingSeconds / 60),
                unit: "min",
                label: "Moving time",
            },
        ];

        const tempo = isRun
            ? formatPaceFromSeconds(activity.averagePaceSecondsPerKm)
            : activity.averageSpeed > 0
                ? formatSpeedKph(activity.averageSpeed)
                : null;

        // Left out entirely when there is no distance or no moving time to
        // derive it from -- a pace of "0:00 /km" would be a fabricated number.
        if (tempo) {
            collected.push({
                id: "tempo",
                value: tempo,
                unit: isRun ? "/km" : "km/h",
                label: isRun ? "Avg pace" : "Avg speed",
            });
        }

        if (activity.calories > 0) {
            collected.push({
                id: "calories",
                value: activity.calories,
                unit: "kcal",
                label: "Calories",
            });
        }

        // Only when the device actually reported altitude.
        if (
            activity.elevationGainMeters !== null &&
            activity.elevationGainMeters > 0
        ) {
            collected.push({
                id: "elevation",
                value: activity.elevationGainMeters,
                unit: "m",
                label: "Elevation",
            });
        }

        if (activity.maxSpeed > 0) {
            collected.push({
                id: "max_speed",
                value: activity.maxSpeed * 3.6,
                format: (value) => value.toFixed(1),
                unit: "km/h",
                label: "Max speed",
            });
        }

        return collected;
    }, [activity, isRun]);

    const highlights: CompletionHighlight[] = useMemo(
        () =>
            achievements.map((achievement) => ({
                id: achievement.key,
                kicker: "Achievement",
                title: achievement.label,
                subtitle: achievement.description,
                icon: achievement.key.includes("first")
                    ? ("sparkles" as const)
                    : ("trophy" as const),
                tone: "accent" as const,
            })),
        [achievements]
    );

    const sharePayload = useMemo(
        () =>
            activity
                ? buildActivitySharePayload({ activity, segments: routeSegments })
                : null,
        [activity, routeSegments]
    );

    const goToDetail = useCallback(() => {
        navigation.replace("ActivityDetailScreen", { activityId });
    }, [activityId, navigation]);

    const goToHub = useCallback(() => {
        // `replace` rather than `goBack`: the screen behind is the live tracker
        // for an activity that has already finished.
        navigation.replace("ActivityScreen", {
            initialMode: isRun ? "run" : "ride",
        });
    }, [isRun, navigation]);

    const actions: CompletionAction[] = useMemo(
        () => [
            {
                id: "share",
                label: "Share",
                icon: "share-social-outline",
                variant: "primary",
                onPress: () => setIsShareOpen(true),
                disabled: !sharePayload,
            },
            {
                id: "detail",
                label: "View activity",
                icon: "map-outline",
                variant: "secondary",
                onPress: goToDetail,
            },
            {
                id: "done",
                label: "Done",
                variant: "ghost",
                onPress: goToHub,
            },
        ],
        [goToDetail, goToHub, sharePayload]
    );

    const kicker = isRun ? "MILES CONQUERED" : "ROAD CONQUERED";
    const message = isRun
        ? "Every kilometre was yours. Nice work."
        : "You put the road behind you. Nice work.";

    const startedAt = activity ? new Date(activity.startedAt) : new Date();

    return (
        <>
            <TopToast message={toast} onHide={() => setToast(null)} />

            <CompletionLayout
                kicker={activity ? kicker : "ACTIVITY SEALED"}
                message={message}
                title={
                    activity
                        ? `${formatDistanceKm(activity.distanceMeters)} km ${isRun ? "run" : "ride"}`
                        : "Saving your activity"
                }
                subtitle={startedAt.toLocaleString(undefined, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    hour: "numeric",
                    minute: "2-digit",
                })}
                stats={stats}
                highlights={highlights}
                actions={actions}
                hero={
                    routeSegments[0] && routeSegments[0].length > 1 ? (
                        <RouteHero
                            segments={routeSegments}
                            splits={activity?.splits ?? []}
                            startPoint={activity?.startCoordinate ?? null}
                            endPoint={activity?.endCoordinate ?? null}
                        />
                    ) : null
                }
            />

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
        </>
    );
}

/**
 * The finished route, drawing itself on.
 *
 * Not interactive: this screen is a celebration the user reads and then leaves,
 * and a map that pans under a thumb here mostly gets moved by accident. The
 * detail screen behind it is where the route is explored.
 */
function RouteHero({
    segments,
    splits,
    startPoint,
    endPoint,
}: {
    segments: GeoPoint[][];
    splits: ActivitySplit[];
    startPoint: GeoPoint | null;
    endPoint: GeoPoint | null;
}) {
    // Flattened on purpose: the splits run along the whole route in order, so
    // the pace colouring is indexed against every point, not just the first
    // segment's. Reading `segments[0]` left every kilometre after a recording
    // gap uncoloured.
    const paceStops = useMemo(
        () => buildPaceStops(segments.flat(), splits),
        [segments, splits]
    );

    return (
        <RouteMap
            segments={segments}
            startPoint={startPoint}
            endPoint={endPoint}
            paceStops={paceStops}
            animateDraw
            height={PREVIEW_HEIGHT}
            style={styles.routeHero}
        />
    );
}

const styles = createThemedStyles(() => ({
    routeHero: {
        width: "100%",
    },
}));
