import { RouteProp, useNavigation, useRoute } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useCallback, useMemo, useState } from "react";

import CompletionLayout, {
    type CompletionAction,
    type CompletionHighlight,
    type CompletionStat,
} from "../../components/completion/CompletionLayout";
import ShareSheet from "../../components/share/ShareSheet";
import { buildWorkoutSharePayload } from "../../components/share/sharePayloads";
import TopToast from "../../components/TopToast";
import type { CompletedWorkoutSession } from "../../api/workout";
import { useWorkoutHistoryQuery } from "../../hooks/queries/useWorkoutQuery";
import { getCachedCompletedWorkouts } from "../../db/offlineWorkout";
import { useAuthStore } from "../../store/authStore";
import { useThemeStore } from "../../store/themeStore";
import type { RootStackParamList } from "../../types/types";
import {
    calculateStreakStatus,
    findSessionPersonalRecords,
    formatRecordLine,
    getBestSetLine,
} from "../../utils/workoutStats";

type NavigationProp = NativeStackNavigationProp<
    RootStackParamList,
    "WorkoutCompleteScreen"
>;

/**
 * The Aurax workout celebration.
 *
 * "SESSION SEALED" rather than "Workout Completed": the app's own currency is
 * already called Aura, so anything built on that word here would read as an
 * Aura reward rather than as a finished session.
 *
 * The session is read from the history cache the finish flow has already
 * written, so this screen renders instantly and correctly even when the upload
 * has not left the device yet.
 */
export default function WorkoutCompleteScreen() {
    useThemeStore((state) => state.scheme);
    const navigation = useNavigation<NavigationProp>();
    const route = useRoute<RouteProp<RootStackParamList, "WorkoutCompleteScreen">>();
    const userId = useAuthStore((state) => state.user?.id ?? null);
    const historyQuery = useWorkoutHistoryQuery();

    const [cachedSessions, setCachedSessions] = useState<CompletedWorkoutSession[]>([]);
    const [isShareOpen, setIsShareOpen] = useState(false);
    const [toast, setToast] = useState<string | null>(null);

    const sessionId = route.params?.sessionId ?? null;

    // The query's own cache is normally enough, but a completion that happened
    // while offline lives only in AsyncStorage until the next successful fetch.
    React.useEffect(() => {
        let active = true;

        if (!userId) {
            return;
        }

        void getCachedCompletedWorkouts(userId).then((sessions) => {
            if (active) setCachedSessions(sessions);
        });

        return () => {
            active = false;
        };
    }, [userId]);

    const sessions = useMemo(() => {
        const fromQuery = historyQuery.data?.sessions ?? [];
        if (fromQuery.length > 0) {
            return fromQuery;
        }
        return cachedSessions;
    }, [cachedSessions, historyQuery.data?.sessions]);

    const session = useMemo(
        () => sessions.find((item) => item.id === sessionId) ?? sessions[0] ?? null,
        [sessionId, sessions]
    );

    const streak = useMemo(
        () => calculateStreakStatus(sessions).streak,
        [sessions]
    );

    const records = useMemo(
        () => (session ? findSessionPersonalRecords(session, sessions) : []),
        [session, sessions]
    );

    const stats: CompletionStat[] = useMemo(() => {
        if (!session) {
            return [];
        }

        const snapshot = session.snapshot;
        const collected: CompletionStat[] = [
            {
                id: "duration",
                value: session.durationMinutes,
                format: (value) => String(Math.round(value)),
                unit: "min",
                label: "Duration",
            },
        ];

        if (session.caloriesBurned > 0) {
            collected.push({
                id: "calories",
                value: session.caloriesBurned,
                format: (value) => String(Math.round(value)),
                unit: "kcal",
                label: "Calories",
            });
        }

        if (snapshot) {
            collected.push({
                id: "exercises",
                value: snapshot.exercises.length,
                label: "Exercises",
            });

            if (snapshot.totalSets > 0) {
                collected.push({
                    id: "sets",
                    value: snapshot.totalSets,
                    label: "Sets",
                });
            }

            if (snapshot.totalReps > 0) {
                collected.push({
                    id: "reps",
                    value: snapshot.totalReps,
                    label: "Reps",
                });
            }
        }

        if (session.totalVolume > 0) {
            collected.push({
                id: "volume",
                value: session.totalVolume,
                format: (value) =>
                    value >= 1000
                        ? `${(value / 1000).toFixed(1)}k`
                        : String(Math.round(value)),
                unit: "kg",
                label: "Volume",
            });
        }

        return collected;
    }, [session]);

    const highlights: CompletionHighlight[] = useMemo(() => {
        const collected: CompletionHighlight[] = [];

        records.slice(0, 3).forEach((record, index) => {
            collected.push({
                id: `record-${index}`,
                kicker: record.previousBest === null ? "First time logged" : "New PR",
                title: formatRecordLine(record),
                subtitle:
                    record.previousBest === null
                        ? "Your first recorded set of this lift."
                        : `Up from ${record.previousBest} kg.`,
                icon: "trophy",
                tone: "accent",
            });
        });

        if (streak > 0) {
            collected.push({
                id: "streak",
                kicker: "Workout streak",
                title: `${streak} day${streak === 1 ? "" : "s"} running`,
                subtitle: "Rest days inside the window keep it alive.",
                icon: "flame",
                tone: "warning",
            });
        }

        return collected;
    }, [records, streak]);

    const sharePayload = useMemo(() => {
        if (!session) return null;

        return buildWorkoutSharePayload({
            session,
            streakDays: streak > 0 ? streak : null,
            recordLine: records[0]
                ? formatRecordLine(records[0])
                : getBestSetLine(session),
        });
    }, [records, session, streak]);

    const goToBreakdown = useCallback(() => {
        navigation.replace("WorkoutBreakdownScreen", {
            completedSessionId: session?.id,
        });
    }, [navigation, session?.id]);

    const goHome = useCallback(() => {
        // `replace` rather than `goBack`: the screen behind this one is the
        // workout that was just finished, and returning to it would offer to
        // finish it a second time.
        navigation.replace("Main", { initialTab: "Workout" });
    }, [navigation]);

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
                id: "breakdown",
                label: "View breakdown",
                icon: "stats-chart-outline",
                variant: "secondary",
                onPress: goToBreakdown,
            },
            {
                id: "done",
                label: "Done",
                variant: "ghost",
                onPress: goHome,
            },
        ],
        [goHome, goToBreakdown, sharePayload]
    );

    const completedAt = session
        ? new Date(session.finishedAt ?? session.startedAt)
        : new Date();

    return (
        <>
            <TopToast message={toast} onHide={() => setToast(null)} />

            <CompletionLayout
                kicker="SESSION SEALED"
                message="You showed up. You put in the work."
                title={session?.snapshot?.title ?? "Workout complete"}
                subtitle={completedAt.toLocaleDateString(undefined, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                })}
                stats={stats}
                highlights={highlights}
                actions={actions}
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
