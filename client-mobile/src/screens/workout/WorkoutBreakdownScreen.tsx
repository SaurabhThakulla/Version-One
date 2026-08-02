import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { RouteProp, useNavigation, useRoute } from "@react-navigation/native";
import { useQueryClient } from "@tanstack/react-query";
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    Animated,
    RefreshControl,
    Share,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, {
    Circle,
    Path,
} from "react-native-svg";

import {
    CompletedWorkoutSession,
    WorkoutExercise,
} from "../../api/workout";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import { useAuthStore } from "../../store/authStore";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import { useWorkoutHistoryQuery } from "../../hooks/queries/useWorkoutQuery";
import styles from "../../styling/workout/ExerciseBreakdownScreen.styles";
import { colors } from "../../styling/theme";
import { useThemeStore } from "../../store/themeStore";
import WorkoutShareModal from "../../components/workout/WorkoutShareModal";
import TopToast from "../../components/TopToast";
import { shareWorkoutToFeed } from "../../api/posts";
import type { CreateActionImage } from "../../components/ui/CreateActionCard";
import type { RootStackParamList } from "../../types/types";
import { queryKeys } from "../../hooks/queries/queryKeys";
import { useAdEligibility } from "../../hooks/useAdEligibility";

type Timeframe = "Today" | "Weekly" | "Monthly" | "Yearly";

type Bucket = {
    label: string;
    sessions: CompletedWorkoutSession[];
};

type PersonalRecord = {
    name: string;
    muscle: string;
    maxWeight: number;
    volume: number;
};

const TIMEFRAMES: Timeframe[] = ["Today", "Weekly", "Monthly", "Yearly"];
const CACHE_PREFIX = "aura_completed_workouts";
const WORKOUT_FREE_DAYS_PER_WEEK = 2;
const DAYS_PER_WEEK = 7;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const formatCompact = (value: number) => {
    if (value >= 1000) {
        return `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
    }
    return `${Math.round(value)}`;
};

const formatDuration = (minutes: number) => {
    if (minutes < 60) return `${minutes} min`;
    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;
    return remainder ? `${hours}h ${remainder}m` : `${hours}h`;
};

const getCompletedAt = (session: CompletedWorkoutSession) =>
    new Date(session.finishedAt ?? session.startedAt);

const getStartOfDay = (date: Date) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate());

const getDayNumber = (date: Date) =>
    Math.floor(getStartOfDay(date).getTime() / MS_PER_DAY);

const getStartOfWeek = (date: Date) => {
    const d = getStartOfDay(date);
    const day = d.getDay();
    const diff = (day + 6) % 7; // make Monday the first day
    d.setDate(d.getDate() - diff);
    return d;
};

const buildBuckets = (sessions: CompletedWorkoutSession[], timeframe: Timeframe): Bucket[] => {
    const now = new Date();

    if (timeframe === "Today") {
        const from = getStartOfDay(now);
        const to = new Date(from);
        to.setDate(from.getDate() + 1);

        return [{
            label: "Today",
            sessions: sessions.filter((session) => {
                const date = getCompletedAt(session);
                return date >= from && date < to;
            }),
        }];
    }

    if (timeframe === "Weekly") {
        const start = getStartOfDay(now);
        start.setDate(start.getDate() - 6);
        return Array.from({ length: 7 }, (_, index) => {
            const from = new Date(start);
            from.setDate(start.getDate() + index);
            const to = new Date(from);
            to.setDate(from.getDate() + 1);
            return {
                label: from.toLocaleDateString(undefined, { weekday: "narrow" }),
                sessions: sessions.filter((session) => {
                    const date = getCompletedAt(session);
                    return date >= from && date < to;
                }),
            };
        });
    }

    if (timeframe === "Monthly") {
        const end = new Date(now);
        const start = getStartOfDay(end);
        start.setDate(start.getDate() - 27);
        return Array.from({ length: 4 }, (_, index) => {
            const from = new Date(start);
            from.setDate(start.getDate() + index * 7);
            const to = new Date(from);
            to.setDate(from.getDate() + 7);
            return {
                label: `W${index + 1}`,
                sessions: sessions.filter((session) => {
                    const date = getCompletedAt(session);
                    return date >= from && date < to;
                }),
            };
        });
    }

    const firstMonth = new Date(now.getFullYear(), now.getMonth() - 11, 1);
    return Array.from({ length: 12 }, (_, index) => {
        const from = new Date(firstMonth.getFullYear(), firstMonth.getMonth() + index, 1);
        const to = new Date(from.getFullYear(), from.getMonth() + 1, 1);
        return {
            label: from.toLocaleDateString(undefined, { month: "narrow" }),
            sessions: sessions.filter((session) => {
                const date = getCompletedAt(session);
                return date >= from && date < to;
            }),
        };
    });
};

const calculateStreakStatus = (sessions: CompletedWorkoutSession[]) => {
    // Workout streaks are daily, but up to two rest days preserve each 7-day streak window.
    const workoutDays = Array.from(
        new Set(
            sessions.map((session) => getDayNumber(getCompletedAt(session)))
        )
    )
        .sort((left, right) => right - left);

    const latestWorkoutDay = workoutDays[0];

    if (latestWorkoutDay === undefined) {
        return { streak: 0, restDaysRemaining: 0 };
    }

    const today = getDayNumber(new Date());
    const restDaysUsedSinceLatestWorkout = Math.max(0, today - latestWorkoutDay);

    if (restDaysUsedSinceLatestWorkout > WORKOUT_FREE_DAYS_PER_WEEK) {
        return { streak: 0, restDaysRemaining: 0 };
    }

    const workoutDaySet = new Set(workoutDays);
    const earliestWorkoutDay = workoutDays[workoutDays.length - 1] as number;
    let streakDays = 0;
    let daysInWindow = 0;
    let freeDaysUsed = 0;

    for (let day = latestWorkoutDay; day >= earliestWorkoutDay; day -= 1) {
        if (!workoutDaySet.has(day)) {
            freeDaysUsed += 1;

            if (freeDaysUsed > WORKOUT_FREE_DAYS_PER_WEEK) {
                break;
            }
        }

        streakDays += 1;
        daysInWindow += 1;

        if (daysInWindow === DAYS_PER_WEEK) {
            daysInWindow = 0;
            freeDaysUsed = 0;
        }
    }

    return {
        streak: streakDays,
        restDaysRemaining: Math.max(
            0,
            WORKOUT_FREE_DAYS_PER_WEEK - restDaysUsedSinceLatestWorkout
        ),
    };
};

function ProgressRing({ progress, count }: { progress: number; count: number }) {
    const reveal = useRef(new Animated.Value(0)).current;
    const size = 118;
    const stroke = 3;
    const radius = (size - stroke) / 2;
    const circumference = Math.PI * 2 * radius;

    useEffect(() => {
        reveal.setValue(0);
        Animated.timing(reveal, {
            toValue: progress,
            duration: 650,
            useNativeDriver: false,
        }).start();
    }, [progress, reveal]);

    const offset = reveal.interpolate({
        inputRange: [0, 1],
        outputRange: [circumference, 0],
    });

    return (
        <View style={styles.ringWrap}>
            <Svg width={size} height={size}>
                <Circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke={colors.border}
                    strokeWidth={stroke}
                    fill="none"
                />
                <AnimatedCircle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke={colors.accent}
                    strokeWidth={stroke}
                    fill="none"
                    strokeDasharray={`${circumference} ${circumference}`}
                    strokeDashoffset={offset}
                    strokeLinecap="round"
                    rotation="-90"
                    origin={`${size / 2}, ${size / 2}`}
                />
            </Svg>
            <View style={styles.ringCenter}>
                <Text style={styles.ringValue}>{count}</Text>
                <Text style={styles.ringLabel}>sessions</Text>
            </View>
        </View>
    );
}

function AnimatedBarChart({
    title,
    subtitle,
    buckets,
    valueForBucket,
    accent,
}: {
    title: string;
    subtitle: string;
    buckets: Bucket[];
    valueForBucket: (bucket: Bucket) => number;
    accent: string;
}) {
    const progress = useRef(new Animated.Value(0)).current;
    const values = buckets.map(valueForBucket);
    const max = Math.max(...values, 1);
    const signature = values.join("-");

    useEffect(() => {
        progress.setValue(0);
        Animated.timing(progress, {
            toValue: 1,
            duration: 560,
            useNativeDriver: false,
        }).start();
    }, [progress, signature]);

    return (
        <View style={styles.chartCard}>
            <View style={styles.chartHeader}>
                <Text style={styles.chartTitle}>{title}</Text>
                <Text style={styles.chartSubtitle}>{subtitle}</Text>
            </View>
            <View style={styles.barChart}>
                {values.map((value, index) => (
                    <View key={`${buckets[index]?.label}-${index}`} style={styles.barColumn}>
                        <Text style={styles.barValue}>{value ? formatCompact(value) : ""}</Text>
                        <View style={styles.barTrack}>
                            <Animated.View
                                style={[
                                    styles.barFill,
                                    {
                                        backgroundColor: accent,
                                        height: progress.interpolate({
                                            inputRange: [0, 1],
                                            outputRange: [3, Math.max(5, (value / max) * 82)],
                                        }),
                                    },
                                ]}
                            />
                        </View>
                        <Text style={styles.barLabel}>{buckets[index]?.label}</Text>
                    </View>
                ))}
            </View>
        </View>
    );
}

function VolumeChart({ buckets }: { buckets: Bucket[] }) {
    const fade = useRef(new Animated.Value(0)).current;
    const values = buckets.map((bucket) =>
        bucket.sessions.reduce((sum, session) => sum + session.totalVolume, 0)
    );
    const max = Math.max(...values, 1);
    const width = 300;
    const height = 98;
    const step = values.length > 1 ? width / (values.length - 1) : width;
    const points = values.map((value, index) => ({
        x: index * step,
        y: height - (value / max) * 72 - 12,
    }));
    const path = points
        .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
        .join(" ");
    const signature = values.join("-");

    useEffect(() => {
        fade.setValue(0);
        Animated.timing(fade, {
            toValue: 1,
            duration: 600,
            useNativeDriver: true,
        }).start();
    }, [fade, signature]);

    return (
        <View style={styles.chartCard}>
            <View style={styles.chartHeader}>
                <Text style={styles.chartTitle}>Volume Progression</Text>
                <Text style={styles.chartSubtitle}>kg lifted</Text>
            </View>
            <Animated.View style={{ opacity: fade }}>
                <Svg width="100%" height={height + 22} viewBox={`0 0 ${width} ${height + 22}`}>
                    <Path d={path || "M 0 86 L 300 86"} stroke={colors.accent} strokeWidth={3} fill="none" />
                    {points.map((point, index) => (
                        <Circle key={index} cx={point.x} cy={point.y} r={4} fill={colors.accent} />
                    ))}
                </Svg>
            </Animated.View>
            <View style={styles.lineLabels}>
                {buckets.map((bucket, index) => (
                    <Text key={`${bucket.label}-${index}`} style={styles.barLabel}>{bucket.label}</Text>
                ))}
            </View>
        </View>
    );
}

function MuscleDistribution({
    muscles,
}: {
    muscles: Array<{ name: string; sets: number; volume: number }>;
}) {
    const progress = useRef(new Animated.Value(0)).current;
    const maxVolume = Math.max(...muscles.map((muscle) => muscle.volume), 1);
    const signature = muscles.map((muscle) => `${muscle.name}-${muscle.volume}`).join("-");

    useEffect(() => {
        progress.setValue(0);
        Animated.timing(progress, {
            toValue: 1,
            duration: 560,
            useNativeDriver: false,
        }).start();
    }, [progress, signature]);

    return (
        <View style={styles.card}>
            {muscles.length === 0 ? (
                <Text style={styles.mutedText}>No muscle distribution recorded for this timeframe.</Text>
            ) : (
                muscles.map((muscle) => (
                    <View key={muscle.name} style={styles.muscleRow}>
                        <View style={styles.muscleHeader}>
                            <Text style={styles.muscleName}>{muscle.name}</Text>
                            <Text style={styles.muscleValue}>{muscle.sets} sets</Text>
                        </View>
                        <View style={styles.muscleTrack}>
                            <Animated.View
                                style={[
                                    styles.muscleFill,
                                    {
                                        width: progress.interpolate({
                                            inputRange: [0, 1],
                                            outputRange: ["0%", `${(muscle.volume / maxVolume) * 100}%`],
                                        }),
                                    },
                                ]}
                            />
                        </View>
                    </View>
                ))
            )}
        </View>
    );
}

const ExerciseCard = memo(function ExerciseCard({ exercise }: { exercise: WorkoutExercise }) {
    useThemeStore((state) => state.scheme);
    const volume = exercise.sets.reduce((sum, set) => sum + set.reps * set.weight, 0);
    const reps = exercise.sets.reduce((sum, set) => sum + set.reps, 0);
    const maxWeight = Math.max(...exercise.sets.map((set) => set.weight), 0);
    const repScheme = exercise.sets.map((set) => set.reps).join(" / ");

    return (
        <View style={styles.exerciseCard}>
            <View style={styles.exerciseIconBox}>
                <Ionicons name="barbell-outline" color={colors.accent} size={22} />
            </View>
            <View style={styles.exerciseInfo}>
                <Text style={styles.exerciseMuscle}>{exercise.targetMuscle || "Unassigned"}</Text>
                <Text style={styles.exerciseName}>{exercise.title}</Text>
                <Text style={styles.exerciseDetail}>
                    {exercise.sets.length} sets ({repScheme}) | {maxWeight} kg max | {reps} reps
                </Text>
            </View>
            <View style={styles.exerciseVolume}>
                <Text style={styles.volumeValue}>{formatCompact(volume)}</Text>
                <Text style={styles.volumeUnit}>kg vol</Text>
            </View>
        </View>
    );
});

function SkeletonState() {
    const shimmer = useRef(new Animated.Value(0.45)).current;

    useEffect(() => {
        const animation = Animated.loop(
            Animated.sequence([
                Animated.timing(shimmer, { toValue: 1, duration: 650, useNativeDriver: true }),
                Animated.timing(shimmer, { toValue: 0.45, duration: 650, useNativeDriver: true }),
            ])
        );
        animation.start();
        return () => animation.stop();
    }, [shimmer]);

    return (
        <Animated.View style={{ opacity: shimmer }}>
            <View style={[styles.skeleton, styles.skeletonHero]} />
            <View style={styles.skeletonRow}>
                <View style={[styles.skeleton, styles.skeletonSmall]} />
                <View style={[styles.skeleton, styles.skeletonSmall]} />
            </View>
            <View style={[styles.skeleton, styles.skeletonChart]} />
        </Animated.View>
    );
}

export default function WorkoutBreakdownScreen() {
    const navigation = useNavigation<any>();
    const { isPremiumUser, hasRevenueCatStarterAccess } = useAdEligibility();
    const hasStarterAccess = isPremiumUser || hasRevenueCatStarterAccess;
    const route = useRoute<RouteProp<RootStackParamList, "WorkoutBreakdownScreen">>();
    const queryClient = useQueryClient();
    const token = useAuthStore((state) => state.accessToken);
    const user = useAuthStore((state) => state.user);
    const historyQuery = useWorkoutHistoryQuery();
    const [timeframe, setTimeframe] = useState<Timeframe>("Today");
    const [sessions, setSessions] = useState<CompletedWorkoutSession[]>([]);
    const [usingCache, setUsingCache] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [savedMessage, setSavedMessage] = useState<string | null>(null);
    const [shareSession, setShareSession] = useState<CompletedWorkoutSession | null>(null);
    const [sharingToFeed, setSharingToFeed] = useState(false);
    const [shareError, setShareError] = useState<string | null>(null);
    const promptedSessionRef = useRef<string | null>(null);
    const cacheKey = `${CACHE_PREFIX}_${user?.id ?? "current"}`;
    const loading = historyQuery.isLoading && sessions.length === 0;
    const refreshing = historyQuery.isRefetching;

    useEffect(() => {
        const lostStarterAccess = timeframe === "Monthly" && !hasStarterAccess;
        const lostPremiumAccess = timeframe === "Yearly" && !isPremiumUser;
        if (!lostStarterAccess && !lostPremiumAccess) {
            return;
        }

        setTimeframe("Weekly");
        setSavedMessage("Your paid workout-history access has ended.");
    }, [hasStarterAccess, isPremiumUser, timeframe]);

    const refreshHistory = useCallback(async () => {
        const result = await historyQuery.refetch();
        const response = result.data;

        if (response?.success) {
            setSessions(response.sessions);
            setUsingCache(false);
            setError(null);
            await AsyncStorage.setItem(cacheKey, JSON.stringify(response.sessions));
            return;
        }

        if (result.error) {
            setError(result.error instanceof Error ? result.error.message : "Could not refresh workout history");
        }
    }, [cacheKey, historyQuery.refetch]);

    useEffect(() => {
        let active = true;

        const load = async () => {
            try {
                const cached = await AsyncStorage.getItem(cacheKey);
                if (cached && active) {
                    setSessions(JSON.parse(cached) as CompletedWorkoutSession[]);
                    setUsingCache(true);
                }
            } catch (cacheError) {
            }
        };

        void load();
        return () => {
            active = false;
        };
    }, [cacheKey]);

    useEffect(function () {
        const response = historyQuery.data;

        if (!response?.success) {
            return;
        }

        setSessions(response.sessions);
        setUsingCache(false);
        setError(null);
        void AsyncStorage.setItem(cacheKey, JSON.stringify(response.sessions));
    }, [cacheKey, historyQuery.data]);

    useEffect(function () {
        if (historyQuery.isError) {
            setError(historyQuery.error instanceof Error ? historyQuery.error.message : "Could not refresh workout history");
        }
    }, [historyQuery.error, historyQuery.isError]);

    useRefreshOnFocus(refreshHistory, Boolean(token));

    useEffect(() => {
        const completedSessionId = route.params?.completedSessionId;
        if (
            !route.params?.promptShare
            || !completedSessionId
            || promptedSessionRef.current === completedSessionId
        ) {
            return;
        }

        const completedSession = sessions.find((session) => session.id === completedSessionId);
        if (!completedSession) return;

        promptedSessionRef.current = completedSessionId;
        if (!completedSession.sharedPostId) {
            setShareError(null);
            setShareSession(completedSession);
        }
    }, [route.params?.completedSessionId, route.params?.promptShare, sessions]);

    const analytics = useMemo(() => {
        const buckets = buildBuckets(sessions, timeframe);
        const visibleSessions = buckets
            .flatMap((bucket) => bucket.sessions)
            .sort((left, right) => getCompletedAt(right).getTime() - getCompletedAt(left).getTime());
        const latest = visibleSessions[0] ?? null;
        const totalCalories = visibleSessions.reduce((sum, session) => sum + session.caloriesBurned, 0);
        const totalMinutes = visibleSessions.reduce((sum, session) => sum + session.durationMinutes, 0);
        const totalVolume = visibleSessions.reduce((sum, session) => sum + session.totalVolume, 0);
        const goals: Record<Timeframe, number> = { Today: 1, Weekly: 4, Monthly: 16, Yearly: 180 };
        const muscleMap = new Map<string, { sets: number; volume: number }>();
        const recordMap = new Map<string, PersonalRecord>();

        visibleSessions.forEach((session) => {
            session.snapshot?.exercises.forEach((exercise) => {
                const volume = exercise.sets.reduce((sum, set) => sum + set.reps * set.weight, 0);
                const maxWeight = Math.max(...exercise.sets.map((set) => set.weight), 0);
                const muscle = exercise.targetMuscle || "Unassigned";
                const muscleCurrent = muscleMap.get(muscle) ?? { sets: 0, volume: 0 };
                const currentRecord = recordMap.get(exercise.title);
                muscleMap.set(muscle, {
                    sets: muscleCurrent.sets + exercise.sets.length,
                    volume: muscleCurrent.volume + volume,
                });
                recordMap.set(exercise.title, {
                    name: exercise.title,
                    muscle,
                    maxWeight: Math.max(currentRecord?.maxWeight ?? 0, maxWeight),
                    volume: Math.max(currentRecord?.volume ?? 0, volume),
                });
            });
        });

        const muscles = Array.from(muscleMap, ([name, values]) => ({ name, ...values }))
            .sort((left, right) => right.volume - left.volume);
        const records = Array.from(recordMap.values())
            .sort((left, right) => right.maxWeight - left.maxWeight || right.volume - left.volume)
            .slice(0, 3);
        const lastDate = sessions[0] ? getCompletedAt(sessions[0]) : null;
        const recoveryHours = lastDate ? (Date.now() - lastDate.getTime()) / 3600000 : 72;
        const recoveryScore = Math.max(30, Math.min(100, Math.round(48 + recoveryHours * 1.2 - totalVolume / 2200)));
        const streakStatus = calculateStreakStatus(sessions);

        return {
            buckets,
            latest,
            visibleSessions,
            totalCalories,
            totalMinutes,
            totalVolume,
            muscles,
            records,
            streak: streakStatus.streak,
            restDaysRemaining: streakStatus.restDaysRemaining,
            recoveryScore,
            consistency: Math.min(1, visibleSessions.length / goals[timeframe]),
        };
    }, [sessions, timeframe]);

    const handleShare = useCallback(async () => {
        const latest = analytics.latest;
        const snapshot = latest?.snapshot;
        if (!latest || !snapshot) return;

        await Share.share({
            message: [
                `Aurax Fit workout: ${snapshot.title}`,
                `${formatDuration(latest.durationMinutes)} | ${latest.caloriesBurned} kcal`,
                `${formatCompact(latest.totalVolume)} kg total volume`,
            ].join("\n"),
        });
    }, [analytics.latest]);

    const openFeedShare = useCallback((session: CompletedWorkoutSession | null) => {
        if (!session) return;
        if (session.sharedPostId) {
            setSavedMessage("Workout already shared to your feed");
            setTimeout(() => setSavedMessage(null), 2200);
            return;
        }
        setShareError(null);
        setShareSession(session);
    }, []);

    const handleFeedShare = useCallback(async (
        caption: string,
        image: CreateActionImage | null
    ) => {
        if (!token || !shareSession || sharingToFeed) return;

        setSharingToFeed(true);
        setShareError(null);
        try {
            const response = await shareWorkoutToFeed(token, {
                sessionId: shareSession.id,
                caption,
                ...(image ? { image: image.base64, mimeType: image.mimeType } : {}),
            });
            if (!response.success || !response.postId) {
                setShareError(response.message || "Could not share workout");
                return;
            }

            const nextSessions = sessions.map((session) =>
                session.id === shareSession.id
                    ? { ...session, sharedPostId: response.postId }
                    : session
            );
            setSessions(nextSessions);
            await AsyncStorage.setItem(cacheKey, JSON.stringify(nextSessions));
            setShareSession(null);
            setSavedMessage(response.alreadyShared
                ? "Workout was already shared"
                : "Workout shared to your feed");
            setTimeout(() => setSavedMessage(null), 2400);
            void queryClient.invalidateQueries({ queryKey: queryKeys.posts });
            void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
            void queryClient.invalidateQueries({ queryKey: queryKeys.workouts.history });
        } catch (shareFailure) {
            setShareError(shareFailure instanceof Error
                ? shareFailure.message
                : "Could not share workout");
        } finally {
            setSharingToFeed(false);
        }
    }, [cacheKey, queryClient, sessions, shareSession, sharingToFeed, token]);

    const handleSaveToHistory = useCallback(async () => {
        await AsyncStorage.setItem(cacheKey, JSON.stringify(sessions));
        setSavedMessage("History available offline");
        setTimeout(() => setSavedMessage(null), 2200);
    }, [cacheKey, sessions]);

    return (
        <SafeAreaView style={styles.root}>
            <TopToast
                message={savedMessage}
                onHide={() => setSavedMessage(null)}
            />
            <View style={styles.backgroundGlowTop} />
            <View style={styles.backgroundGlowBottom} />
            <View style={styles.header}>
                <TouchableOpacity style={styles.headerButton} onPress={() => navigation.goBack()}>
                    <Ionicons name="arrow-back" size={20} color={colors.text} />
                </TouchableOpacity>
                <View>
                    <Text style={styles.headerTitle}>Workout Breakdown</Text>
                </View>
            </View>

            <SmoothScrollView
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => void refreshHistory()}
                        tintColor={colors.accent}
                        colors={[colors.accent]}
                    />
                }
            >
                <View style={styles.timeframeTabs}>
                    {TIMEFRAMES.map((option) => {
                        const requiredTier = option === "Monthly"
                            ? "starter"
                            : option === "Yearly"
                                ? "premium"
                                : null;
                        const isLocked =
                            (requiredTier === "starter" && !hasStarterAccess) ||
                            (requiredTier === "premium" && !isPremiumUser);
                        return (
                            <TouchableOpacity
                                key={option}
                                accessibilityLabel={
                                    isLocked
                                        ? `${option}, ${requiredTier} plan required`
                                        : option
                                }
                                accessibilityHint={
                                    isLocked
                                        ? "Opens Rewards to view paid access options."
                                        : undefined
                                }
                                style={[
                                    styles.timeframeTab,
                                    option === timeframe && styles.timeframeTabActive,
                                    isLocked && styles.timeframeTabLocked,
                                ]}
                                onPress={() => {
                                    if (isLocked) {
                                        navigation.navigate("Main", { initialTab: "Shop" });
                                        return;
                                    }
                                    setTimeframe(option);
                                }}
                            >
                                <View style={styles.timeframeTabContent}>
                                    <Text style={[styles.timeframeText, option === timeframe && styles.timeframeTextActive]}>
                                        {option}
                                    </Text>
                                    {isLocked && <Ionicons name="lock-closed" size={10} color={colors.warning} />}
                                </View>
                            </TouchableOpacity>
                        );
                    })}
                </View>

                {usingCache && (
                    <View style={styles.statusPill}>
                        <Ionicons name="cloud-offline-outline" size={14} color={colors.accent} />
                        <Text style={styles.statusText}>Showing offline workout history</Text>
                    </View>
                )}
                {error && sessions.length > 0 && (
                    <Text style={styles.inlineError}>Refresh unavailable. Cached history is still visible.</Text>
                )}
                {loading ? (
                    <SkeletonState />
                ) : sessions.length === 0 ? (
                    <View style={styles.emptyCard}>
                        <View style={styles.emptyIcon}>
                            <Ionicons name="barbell-outline" size={32} color={colors.accent} />
                        </View>
                        <Text style={styles.emptyTitle}>No completed workouts yet</Text>
                        <Text style={styles.emptyCopy}>
                            Finish a workout session and your volume, calories, records, and recovery insights will appear here.
                        </Text>
                    </View>
                ) : (
                    <>
                        <View style={styles.heroCard}>
                            <View style={styles.heroTopRow}>
                                <View style={styles.heroPill}>
                                    <Text style={styles.heroPillText}>{analytics.latest?.snapshot?.category ?? "Workout"}</Text>
                                </View>
                                <Text style={styles.heroDate}>
                                    {analytics.latest
                                        ? getCompletedAt(analytics.latest).toLocaleString(undefined, {
                                              month: "short",
                                              day: "numeric",
                                              hour: "numeric",
                                              minute: "2-digit",
                                          })
                                        : "No workout in range"}
                                </Text>
                            </View>
                            <Text style={styles.heroTitle}>
                                {analytics.latest?.snapshot?.title ?? `No ${timeframe.toLowerCase()} sessions`}
                            </Text>
                            <Text style={styles.heroSubtitle}>Most recent completed workout in this view</Text>
                            {analytics.latest && (
                                <View style={styles.heroMetrics}>
                                    <Text style={styles.heroMetric}>{formatDuration(analytics.latest.durationMinutes)}</Text>
                                    <Text style={styles.heroDot}>|</Text>
                                    <Text style={styles.heroMetric}>{analytics.latest.caloriesBurned} kcal</Text>
                                    <Text style={styles.heroDot}>|</Text>
                                    <Text style={styles.heroMetric}>{formatCompact(analytics.latest.totalVolume)} kg</Text>
                                </View>
                            )}
                            <View style={styles.actionRow}>
                                <TouchableOpacity style={styles.primaryAction} onPress={() => void handleShare()}>
                                    <Ionicons name="share-social-outline" size={16} color={colors.onAccent} />
                                    <Text style={styles.primaryActionText}>Share Workout</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={styles.secondaryAction} onPress={() => void handleSaveToHistory()}>
                                    <Ionicons name="bookmark-outline" size={16} color={colors.text} />
                                    <Text style={styles.secondaryActionText}>Save History</Text>
                                </TouchableOpacity>
                            </View>
                            <TouchableOpacity
                                style={styles.feedShareAction}
                                disabled={!analytics.latest}
                                onPress={() => openFeedShare(analytics.latest)}
                            >
                                <Ionicons
                                    name={analytics.latest?.sharedPostId ? "checkmark-circle-outline" : "people-outline"}
                                    size={17}
                                    color={colors.accent}
                                />
                                <Text style={styles.feedShareActionText}>
                                    {analytics.latest?.sharedPostId ? "Shared to Feed" : "Share to Feed"}
                                </Text>
                            </TouchableOpacity>
                        </View>

                        <View style={styles.summaryCard}>
                            <ProgressRing
                                progress={analytics.consistency}
                                count={analytics.visibleSessions.length}
                            />
                            <View style={styles.summaryMetrics}>
                                <View style={styles.summaryMetric}>
                                    <Text style={styles.summaryValue}>{formatCompact(analytics.totalVolume)}</Text>
                                    <Text style={styles.summaryLabel}>KG VOLUME</Text>
                                </View>
                                <View style={styles.summaryMetric}>
                                    <Text style={styles.summaryValue}>{analytics.totalCalories}</Text>
                                    <Text style={styles.summaryLabel}>KCAL</Text>
                                </View>
                                <View style={styles.summaryMetric}>
                                    <Text style={styles.summaryValue}>{formatDuration(analytics.totalMinutes)}</Text>
                                    <Text style={styles.summaryLabel}>DURATION</Text>
                                </View>
                            </View>
                        </View>

                        <View style={styles.miniStatsRow}>
                            <View style={styles.miniStatCard}>
                                <Ionicons name="flame-outline" size={20} color={colors.danger} />
                                <Text style={styles.miniStatValue}>{analytics.streak}</Text>
                                <Text style={styles.miniStatLabel}>Daily Workout Streak</Text>
                            </View>
                            <View style={styles.miniStatCard}>
                                <Ionicons name="heart-outline" size={20} color={colors.accent} />
                                <Text style={styles.miniStatValue}>{analytics.recoveryScore}%</Text>
                                <Text style={styles.miniStatLabel}>Recovery Score</Text>
                            </View>
                            <View style={styles.miniStatCard}>
                                <Ionicons name="pause-circle-outline" size={20} color={colors.warning} />
                                <Text style={styles.miniStatValue}>{analytics.restDaysRemaining}</Text>
                                <Text style={styles.miniStatLabel}>Rest Days Left</Text>
                            </View>
                        </View>

                                {timeframe !== "Today" && timeframe !== "Weekly" && (
                            <>
                                <AnimatedBarChart
                                    title="Workout Consistency"
                                    subtitle="sessions"
                                    buckets={analytics.buckets}
                                    valueForBucket={(bucket) => bucket.sessions.length}
                                    accent={colors.accent}
                                />
                                <AnimatedBarChart
                                    title="Calories Burned"
                                    subtitle="estimated kcal"
                                    buckets={analytics.buckets}
                                    valueForBucket={(bucket) =>
                                        bucket.sessions.reduce((sum, session) => sum + session.caloriesBurned, 0)
                                    }
                                    accent={colors.danger}
                                />
                                <VolumeChart buckets={analytics.buckets} />
                            </>
                                )}
                                {timeframe == "Weekly" && (  
                                    <>
                                <AnimatedBarChart
                                    title="Calories Burned"
                                    subtitle="estimated kcal"
                                    buckets={analytics.buckets}
                                    valueForBucket={(bucket) =>
                                        bucket.sessions.reduce((sum, session) => sum + session.caloriesBurned, 0)
                                    }
                                    accent={colors.danger}
                                    />
                                     <VolumeChart buckets={analytics.buckets} />
                                    </>
                                )}

                        <Text style={styles.sectionTitle}>Personal Records</Text>
                        <View style={styles.card}>
                            {analytics.records.length === 0 ? (
                                <Text style={styles.mutedText}>Complete weighted sets to unlock personal records.</Text>
                            ) : (
                                analytics.records.map((record, index) => (
                                    <View key={record.name} style={styles.recordRow}>
                                        <Text style={styles.recordRank}>0{index + 1}</Text>
                                        <View style={styles.recordInfo}>
                                            <Text style={styles.recordName}>{record.name}</Text>
                                            <Text style={styles.recordMuscle}>{record.muscle}</Text>
                                        </View>
                                        <Text style={styles.recordWeight}>{record.maxWeight} kg</Text>
                                    </View>
                                ))
                            )}
                        </View>

                        <Text style={styles.sectionTitle}>Workout History Timeline</Text>
                        <View style={styles.card}>
                            {analytics.visibleSessions.slice(0, 20).map((session, index) => (
                                <View key={session.id} style={styles.timelineRow}>
                                    <View style={styles.timelineRail}>
                                        <View style={styles.timelineDot} />
                                        {index < Math.min(analytics.visibleSessions.length, 20) - 1 && (
                                            <View style={styles.timelineLine} />
                                        )}
                                    </View>
                                    <View style={styles.timelineBody}>
                                        <Text style={styles.timelineTitle}>{session.snapshot?.title ?? "Completed Workout"}</Text>
                                        <Text style={styles.timelineMeta}>
                                            {getCompletedAt(session).toLocaleDateString()} | {formatDuration(session.durationMinutes)} | {formatCompact(session.totalVolume)} kg
                                        </Text>
                                    </View>
                                    <TouchableOpacity
                                        style={styles.timelineShareButton}
                                        accessibilityRole="button"
                                        accessibilityLabel={session.sharedPostId ? "Workout shared" : "Share workout to feed"}
                                        onPress={() => openFeedShare(session)}
                                    >
                                        <Ionicons
                                            name={session.sharedPostId ? "checkmark-circle" : "paper-plane-outline"}
                                            size={18}
                                            color={session.sharedPostId ? colors.success : colors.accent}
                                        />
                                    </TouchableOpacity>
                                </View>
                            ))}
                            {analytics.visibleSessions.length === 0 && (
                                <Text style={styles.mutedText}>No workouts completed during this timeframe.</Text>
                            )}
                        </View>

                        <View style={styles.insightsCard}>
                            <Text style={styles.insightsKicker}>{timeframe} Progress Insight</Text>
                            <Text style={styles.insightsTitle}>
                                {analytics.visibleSessions.length > 0
                                    ? `${analytics.visibleSessions.length} sessions and ${formatCompact(analytics.totalVolume)} kg moved.`
                                    : "Your next session starts this trend."}
                            </Text>
                            <Text style={styles.insightsCopy}>
                                {analytics.recoveryScore >= 70
                                    ? "Recovery looks strong based on your recent training load and rest window."
                                    : "Your recent load is high. Consider a recovery-focused session before pushing volume."}
                            </Text>
                        </View>
                    </>
                )}
            </SmoothScrollView>
            <WorkoutShareModal
                visible={Boolean(shareSession)}
                session={shareSession}
                loading={sharingToFeed}
                error={shareError}
                onClose={() => {
                    if (sharingToFeed) return;
                    setShareSession(null);
                    setShareError(null);
                }}
                onShare={handleFeedShare}
            />
        </SafeAreaView>
    );
}
