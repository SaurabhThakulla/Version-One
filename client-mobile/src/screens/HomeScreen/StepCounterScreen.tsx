import React, { useCallback, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    RefreshControl,
    ScrollView,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { Svg, Circle } from "react-native-svg";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Pedometer } from "expo-sensors";

import { styles } from "../../styling/Page/stepsStyles";
import { colors, fonts, radii, spacing } from "../../styling/theme";
import { RootStackParamList } from "../../types/types";

type NavigationProp = NativeStackNavigationProp<
    RootStackParamList,
    "StepCounterScreen"
>;

type WeekStepRecord = {
    day: string;
    dateKey: string;
    steps: number;
    type: "done" | "low" | "today";
};

const DEFAULT_STEP_GOAL = 10000;
const MIN_STEP_GOAL = 1000;
const MAX_STEP_GOAL = 50000;
const STEP_GOAL_STORAGE_KEY = "aura_step_goal";
const STEP_HISTORY_STORAGE_PREFIX = "aura_steps_";
const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const radius = 84;
const circumference = 2 * Math.PI * radius;

function startOfLocalDay(date: Date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number) {
    const next = new Date(date);
    next.setDate(next.getDate() + days);
    return next;
}

function isSameLocalDay(first: Date, second: Date) {
    return startOfLocalDay(first).getTime() === startOfLocalDay(second).getTime();
}

function getDateKey(date: Date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function getStepStorageKey(date: Date) {
    return `${STEP_HISTORY_STORAGE_PREFIX}${getDateKey(date)}`;
}

function formatNumber(value: number) {
    return Math.max(0, Math.round(value)).toLocaleString("en-IN");
}

function clampProgress(value: number) {
    if (!Number.isFinite(value)) {
        return 0;
    }

    return Math.min(100, Math.max(0, value));
}

function getRecordType(date: Date, steps: number, goal: number): WeekStepRecord["type"] {
    if (isSameLocalDay(date, new Date())) {
        return "today";
    }

    return steps >= goal ? "done" : "low";
}

function estimateCalories(steps: number) {
    return Math.round(steps * 0.045);
}

function estimateDistanceKm(steps: number) {
    return Number((steps * 0.0007).toFixed(1));
}

function estimateActiveMinutes(steps: number) {
    return Math.round(steps / 110);
}

function getStepDeltaText(todaySteps: number, yesterdaySteps: number) {
    if (yesterdaySteps <= 0) {
        return "No yesterday data yet";
    }

    const diff = todaySteps - yesterdaySteps;
    const sign = diff >= 0 ? "+" : "";

    return `${sign}${formatNumber(diff)} vs yesterday`;
}

function getNumericDeltaText(todayValue: number, yesterdayValue: number, unit: string) {
    if (yesterdayValue <= 0) {
        return "No yesterday data yet";
    }

    const diff = Number((todayValue - yesterdayValue).toFixed(1));
    const sign = diff >= 0 ? "+" : "";

    return `${sign}${diff}${unit} vs yesterday`;
}

async function readStoredStepsForDay(date: Date) {
    const storedValue = await AsyncStorage.getItem(getStepStorageKey(date));
    const parsedValue = Number(storedValue);

    if (!Number.isFinite(parsedValue)) {
        return 0;
    }

    return Math.max(0, Math.round(parsedValue));
}

async function readStepsForDay(date: Date, canReadPedometer: boolean) {
    if (!canReadPedometer) {
        return readStoredStepsForDay(date);
    }

    try {
        const start = startOfLocalDay(date);
        const end = isSameLocalDay(date, new Date()) ? new Date() : addDays(start, 1);

        const result = await Pedometer.getStepCountAsync(start, end);
        const steps = Math.max(0, Math.round(result.steps ?? 0));

        await AsyncStorage.setItem(getStepStorageKey(date), String(steps));

        return steps;
    } catch (error) {
        console.warn("Unable to read pedometer steps for day:", error);
        return readStoredStepsForDay(date);
    }
}

function getLastSevenDates() {
    const today = startOfLocalDay(new Date());

    return Array.from({ length: 7 }, function (_item, index) {
        return addDays(today, index - 6);
    });
}

export default function StepCounterScreen() {
    const navigation = useNavigation<NavigationProp>();
    const subscriptionRef = useRef<{ remove: () => void } | null>(null);
    const baseStepsRef = useRef(0);
    const stepGoalRef = useRef(DEFAULT_STEP_GOAL);

    const [stepGoal, setStepGoal] = useState(DEFAULT_STEP_GOAL);
    const [goalDraft, setGoalDraft] = useState(String(DEFAULT_STEP_GOAL));
    const [todaySteps, setTodaySteps] = useState(0);
    const [weekData, setWeekData] = useState<WeekStepRecord[]>([]);
    const [isAvailable, setIsAvailable] = useState<boolean | null>(null);
    const [permissionGranted, setPermissionGranted] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [statusMessage, setStatusMessage] = useState<string | null>(null);

    const loadStepGoal = useCallback(async () => {
        const storedGoal = await AsyncStorage.getItem(STEP_GOAL_STORAGE_KEY);
        const parsedGoal = Number(storedGoal);
        const nextGoal = Number.isFinite(parsedGoal)
            ? Math.min(MAX_STEP_GOAL, Math.max(MIN_STEP_GOAL, Math.round(parsedGoal)))
            : DEFAULT_STEP_GOAL;

        stepGoalRef.current = nextGoal;
        setStepGoal(nextGoal);
        setGoalDraft(String(nextGoal));

        return nextGoal;
    }, []);

    const refreshStepData = useCallback(async (showLoading = true, goal = stepGoalRef.current) => {
        if (showLoading) {
            setIsLoading(true);
        }

        try {
            const available = await Pedometer.isAvailableAsync();
            setIsAvailable(available);

            let canReadPedometer = false;

            if (available) {
                const currentPermission = await Pedometer.getPermissionsAsync();
                const finalPermission = currentPermission.granted
                    ? currentPermission
                    : await Pedometer.requestPermissionsAsync();

                canReadPedometer = finalPermission.granted;
                setPermissionGranted(canReadPedometer);
            } else {
                setPermissionGranted(false);
            }

            const dates = getLastSevenDates();
            const records = await Promise.all(
                dates.map(async function (date) {
                    const steps = await readStepsForDay(date, canReadPedometer);

                    return {
                        day: DAY_LABELS[date.getDay()],
                        dateKey: getDateKey(date),
                        steps,
                        type: getRecordType(date, steps, goal),
                    } satisfies WeekStepRecord;
                })
            );

            const todayRecord = records[records.length - 1];
            const nextTodaySteps = todayRecord?.steps ?? 0;

            baseStepsRef.current = nextTodaySteps;
            setTodaySteps(nextTodaySteps);
            setWeekData(records);

            if (!available) {
                setStatusMessage("Step counter is not available on this device.");
            } else if (!canReadPedometer) {
                setStatusMessage("Allow Motion/Fitness permission to track real-time steps.");
            } else {
                setStatusMessage(null);
            }
        } catch (error) {
            console.warn("Unable to refresh step data:", error);
            setStatusMessage("Unable to sync steps right now. Pull down to try again.");
        } finally {
            setIsLoading(false);
        }
    }, []);

    const startLiveStepWatcher = useCallback(async () => {
        subscriptionRef.current?.remove();
        subscriptionRef.current = null;

        try {
            const available = await Pedometer.isAvailableAsync();
            if (!available) {
                return;
            }

            const permission = await Pedometer.getPermissionsAsync();
            if (!permission.granted) {
                return;
            }

            subscriptionRef.current = Pedometer.watchStepCount(function (result) {
                const liveSteps = Math.max(0, Math.round(result.steps ?? 0));
                const nextSteps = baseStepsRef.current + liveSteps;
                const todayKey = getDateKey(new Date());

                setTodaySteps(nextSteps);
                setWeekData(function (currentRecords) {
                    return currentRecords.map(function (record) {
                        if (record.dateKey !== todayKey) {
                            return record;
                        }

                        return {
                            ...record,
                            steps: nextSteps,
                            type: getRecordType(new Date(), nextSteps, stepGoalRef.current),
                        };
                    });
                });

                void AsyncStorage.setItem(getStepStorageKey(new Date()), String(nextSteps));
            });
        } catch (error) {
            console.warn("Unable to start live step watcher:", error);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            let isMounted = true;

            async function bootstrapStepCounter() {
                const loadedGoal = await loadStepGoal();
                if (!isMounted) {
                    return;
                }

                await refreshStepData(true, loadedGoal);
                if (!isMounted) {
                    return;
                }

                await startLiveStepWatcher();
            }

            void bootstrapStepCounter();

            return function cleanupStepCounter() {
                isMounted = false;
                subscriptionRef.current?.remove();
                subscriptionRef.current = null;
            };
        }, [loadStepGoal, refreshStepData, startLiveStepWatcher])
    );

    const handleRefresh = useCallback(async () => {
        setIsRefreshing(true);
        try {
            await refreshStepData(false, stepGoalRef.current);
            await startLiveStepWatcher();
        } finally {
            setIsRefreshing(false);
        }
    }, [refreshStepData, startLiveStepWatcher]);

    const saveGoal = useCallback(async () => {
        const parsedGoal = Number(goalDraft.replace(/[^0-9]/g, ""));

        if (!Number.isFinite(parsedGoal) || parsedGoal <= 0) {
            setStatusMessage("Enter a valid daily step goal.");
            return;
        }

        const normalizedGoal = Math.min(
            MAX_STEP_GOAL,
            Math.max(MIN_STEP_GOAL, Math.round(parsedGoal))
        );

        await AsyncStorage.setItem(STEP_GOAL_STORAGE_KEY, String(normalizedGoal));
        stepGoalRef.current = normalizedGoal;
        setStepGoal(normalizedGoal);
        setGoalDraft(String(normalizedGoal));
        setStatusMessage("Daily step goal updated.");
        await refreshStepData(false, normalizedGoal);
    }, [goalDraft, refreshStepData]);

    const progressPercent = clampProgress((todaySteps / stepGoal) * 100);
    const strokeDashoffset = circumference - (circumference * progressPercent) / 100;
    const maxSteps = Math.max(stepGoal, ...weekData.map((item) => item.steps), 1);
    const yesterdaySteps = weekData.length >= 2 ? weekData[weekData.length - 2].steps : 0;
    const weeklyAverage = weekData.length > 0
        ? Math.round(
              weekData.reduce(function (total, item) {
                  return total + item.steps;
              }, 0) / weekData.length
          )
        : 0;

    const caloriesBurned = estimateCalories(todaySteps);
    const distanceWalked = estimateDistanceKm(todaySteps);
    const activeMinutes = estimateActiveMinutes(todaySteps);
    const yesterdayCalories = estimateCalories(yesterdaySteps);
    const yesterdayDistance = estimateDistanceKm(yesterdaySteps);
    const remainingSteps = Math.max(stepGoal - todaySteps, 0);

    const activeStreak = useMemo(() => {
        let streak = 0;

        for (let index = weekData.length - 1; index >= 0; index -= 1) {
            if (weekData[index].steps >= stepGoal) {
                streak += 1;
            } else {
                break;
            }
        }

        return streak;
    }, [stepGoal, weekData]);

    const achievementTitle = todaySteps >= stepGoal ? "Goal completed" : "Today's target";
    const achievementBadge = todaySteps >= stepGoal
        ? `${Math.max(activeStreak, 1)}-day streak`
        : `${formatNumber(remainingSteps)} steps left`;
    const achievementMessage = todaySteps >= stepGoal
        ? "You've hit today's goal. Keep moving to extend the streak."
        : `Walk ${formatNumber(remainingSteps)} more steps to complete today's goal.`;

    return (
        <SafeAreaView style={styles.container}>
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl
                        refreshing={isRefreshing}
                        onRefresh={handleRefresh}
                        tintColor={colors.accent}
                        colors={[colors.accent]}
                    />
                }
            >
                <View style={{
                    flexDirection: "row",
                    alignItems: "center",
                    paddingHorizontal: 0,
                    paddingVertical: 12,
                    marginBottom: 8,
                }}>
                    <TouchableOpacity
                        onPress={() => navigation.goBack()}
                        style={{
                            width: 40,
                            height: 40,
                            alignItems: "center",
                            justifyContent: "center",
                            borderRadius: 8,
                            backgroundColor: "#0F1620",
                        }}
                    >
                        <Ionicons name="arrow-back" size={20} color="#F5F7FF" />
                    </TouchableOpacity>
                    <Text style={{
                        color: "#F5F7FF",
                        fontSize: 18,
                        fontWeight: "700",
                        marginLeft: 12,
                        flex: 1,
                    }}>
                        Steps Details
                    </Text>
                </View>

                {statusMessage && (
                    <View style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: spacing.sm,
                        padding: spacing.md,
                        marginBottom: spacing.lg,
                        borderRadius: radii.card,
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: colors.card,
                    }}>
                        <Ionicons name="information-circle" size={18} color={colors.accent} />
                        <Text style={{
                            flex: 1,
                            color: colors.textSecondary,
                            fontFamily: fonts.body,
                            fontSize: 12,
                            lineHeight: 18,
                        }}>
                            {statusMessage}
                        </Text>
                    </View>
                )}

                <View style={styles.ringSection}>
                    <View style={styles.ringContainer}>
                        <View style={styles.ringGlow} />

                        <Svg
                            width={200}
                            height={200}
                            style={styles.svg}
                        >
                            <Circle
                                cx="100"
                                cy="100"
                                r={radius}
                                stroke={colors.border}
                                strokeWidth="3"
                                fill="none"
                            />

                            <Circle
                                cx="100"
                                cy="100"
                                r={radius}
                                stroke={colors.accent}
                                strokeWidth="3"
                                strokeLinecap="round"
                                strokeDasharray={circumference}
                                strokeDashoffset={strokeDashoffset}
                                fill="none"
                            />
                        </Svg>

                        <View style={styles.ringInner}>
                            {isLoading ? (
                                <ActivityIndicator color={colors.accent} />
                            ) : (
                                <Text style={styles.ringSteps}>
                                    {formatNumber(todaySteps)}
                                </Text>
                            )}

                            <Text style={styles.ringLabel}>
                                steps today
                            </Text>

                            <Text style={styles.ringGoal}>
                                Goal: {formatNumber(stepGoal)}
                            </Text>
                        </View>
                    </View>

                    <View style={{
                        width: "100%",
                        flexDirection: "row",
                        alignItems: "center",
                        gap: spacing.sm,
                        marginTop: spacing.lg,
                        padding: spacing.md,
                        borderRadius: radii.card,
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: colors.card,
                    }}>
                        <View style={{ flex: 1 }}>
                            <Text style={{
                                color: colors.textTertiary,
                                fontFamily: fonts.label,
                                fontSize: 11,
                                marginBottom: spacing.xs,
                            }}>
                                Daily goal
                            </Text>
                            <TextInput
                                value={goalDraft}
                                onChangeText={setGoalDraft}
                                keyboardType="number-pad"
                                placeholder="10000"
                                placeholderTextColor={colors.textTertiary}
                                style={{
                                    height: 42,
                                    borderRadius: radii.input,
                                    borderWidth: 1,
                                    borderColor: colors.border,
                                    paddingHorizontal: spacing.md,
                                    color: colors.text,
                                    fontFamily: fonts.bodyStrong,
                                    backgroundColor: colors.background,
                                }}
                            />
                        </View>

                        <TouchableOpacity
                            onPress={saveGoal}
                            style={{
                                height: 42,
                                marginTop: 18,
                                paddingHorizontal: spacing.lg,
                                borderRadius: radii.input,
                                alignItems: "center",
                                justifyContent: "center",
                                backgroundColor: colors.accent,
                            }}
                        >
                            <Text style={{
                                color: colors.background,
                                fontFamily: fonts.labelStrong,
                                fontSize: 13,
                            }}>
                                Save
                            </Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.progressPill}>
                        <Text style={styles.progressText}>
                            Progress
                        </Text>

                        <View style={styles.progressTrack}>
                            <View
                                style={[
                                    styles.progressFill,
                                    { width: `${progressPercent}%` },
                                ]}
                            />
                        </View>

                        <Text style={styles.progressPct}>
                            {progressPercent.toFixed(1)}%
                        </Text>
                    </View>
                </View>

                <Text style={styles.sectionLabel}>
                    Activity stats
                </Text>

                <View style={styles.statsGrid}>
                    <View style={[styles.statCard, styles.greenCard]}>
                        <View style={[styles.statIcon, styles.greenIcon]}>
                            <Ionicons
                                name="flame"
                                size={18}
                                color={colors.accent}
                            />
                        </View>

                        <Text style={styles.statValue}>
                            {formatNumber(caloriesBurned)}
                            <Text style={styles.greenUnit}>
                                kcal
                            </Text>
                        </Text>

                        <Text style={styles.statLabel}>
                            Calories burned
                        </Text>

                        <Text style={styles.statDelta}>
                            {getNumericDeltaText(caloriesBurned, yesterdayCalories, "kcal")}
                        </Text>
                    </View>

                    <View style={[styles.statCard, styles.blueCard]}>
                        <View style={[styles.statIcon, styles.blueIcon]}>
                            <Ionicons
                                name="location"
                                size={18}
                                color={colors.accent}
                            />
                        </View>

                        <Text style={styles.statValue}>
                            {distanceWalked}
                            <Text style={styles.blueUnit}>
                                km
                            </Text>
                        </Text>

                        <Text style={styles.statLabel}>
                            Distance walked
                        </Text>

                        <Text style={styles.statDelta}>
                            {getNumericDeltaText(distanceWalked, yesterdayDistance, "km")}
                        </Text>
                    </View>

                    <View style={[styles.statCard, styles.purpleCard]}>
                        <View style={[styles.statIcon, styles.purpleIcon]}>
                            <Ionicons
                                name="time"
                                size={18}
                                color={colors.accent}
                            />
                        </View>

                        <Text style={styles.statValue}>
                            {formatNumber(activeMinutes)}
                            <Text style={styles.purpleUnit}>
                                min
                            </Text>
                        </Text>

                        <Text style={styles.statLabel}>
                            Active minutes
                        </Text>

                        <Text style={styles.statDelta}>
                            {getStepDeltaText(todaySteps, yesterdaySteps)}
                        </Text>
                    </View>

                    <View style={[styles.statCard, styles.orangeCard]}>
                        <View style={[styles.statIcon, styles.orangeIcon]}>
                            <Ionicons
                                name="flash"
                                size={18}
                                color={colors.accent}
                            />
                        </View>

                        <Text style={styles.statValue}>
                            {formatNumber(activeStreak)}
                            <Text style={styles.orangeUnit}>
                                {" "}days
                            </Text>
                        </Text>

                        <Text style={styles.statLabel}>
                            Active streak
                        </Text>

                        <Text style={styles.statDelta}>
                            {todaySteps >= stepGoal
                                ? "Goal completed today"
                                : `${formatNumber(remainingSteps)} left today`}
                        </Text>
                    </View>
                </View>

                <View style={styles.chartCard}>
                    <View style={styles.chartHeader}>
                        <Text style={styles.chartTitle}>
                            Weekly steps
                        </Text>

                        <Text style={styles.chartAvg}>
                            Avg: {" "}
                            <Text style={styles.chartAvgHighlight}>
                                {formatNumber(weeklyAverage)}
                            </Text>
                            /day
                        </Text>
                    </View>

                    <View style={styles.barsWrap}>
                        {weekData.map(function (item) {
                            const height = item.steps <= 0
                                ? 4
                                : Math.max(6, (item.steps / maxSteps) * 100);

                            return (
                                <View
                                    key={item.dateKey}
                                    style={styles.barCol}
                                >
                                    <View style={styles.barOuter}>
                                        <View
                                            style={[
                                                styles.barFill,
                                                item.type === "today" &&
                                                styles.todayBar,
                                                item.type === "done" &&
                                                styles.doneBar,
                                                item.type === "low" &&
                                                styles.lowBar,
                                                {
                                                    height: `${height}%`,
                                                },
                                            ]}
                                        />
                                    </View>

                                    <Text
                                        style={[
                                            styles.barDay,
                                            item.type === "today" &&
                                            styles.todayBarDay,
                                        ]}
                                    >
                                        {item.day}
                                    </Text>
                                </View>
                            );
                        })}
                    </View>
                </View>

                <View style={styles.achievementCard}>
                    <View style={styles.achievementIcon}>
                        <Ionicons
                            name={todaySteps >= stepGoal ? "trophy" : "walk"}
                            size={24}
                            color={colors.accent}
                        />
                    </View>

                    <View style={{ flex: 1 }}>
                        <Text style={styles.achievementTitle}>
                            {achievementTitle}
                        </Text>

                        <View style={styles.badge}>
                            <Ionicons
                                name="flash"
                                size={11}
                                color={colors.accent}
                            />

                            <Text style={styles.badgeText}>
                                {achievementBadge}
                            </Text>
                        </View>

                        <Text style={styles.achievementMsg}>
                            {achievementMessage}
                        </Text>
                    </View>
                </View>

                <View style={styles.motiveCard}>
                    <View style={styles.motiveIcon}>
                        <MaterialCommunityIcons
                            name="format-quote-close"
                            size={20}
                            color={colors.accent}
                        />
                    </View>

                    <Text style={styles.motiveText}>
                        {permissionGranted && isAvailable
                            ? "Your step count updates from your device sensor while this screen is open."
                            : "Enable Motion/Fitness permission to let AURA track steps automatically."}
                    </Text>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}
