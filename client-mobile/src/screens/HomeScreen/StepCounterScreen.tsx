import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    Platform,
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
import { Svg, Circle, Line, Polyline, Text as SvgText } from "react-native-svg";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Pedometer } from "expo-sensors";

import { styles } from "../../styling/Page/stepsStyles";
import AppCalendarModal from "../../components/ui/AppCalendarModal";
import { colors, fonts, radii, spacing } from "../../styling/theme";
import { RootStackParamList } from "../../types/types";
import {
    hasStepReadPermission,
    isHealthConnectAvailable,
    openHealthConnectApp,
    readStepsBetween,
    requestStepReadPermission,
} from "../../services/health/healthConnectSteps";
import {
    estimateStepCalories,
    getStepStorageKey as stepStorageKeyForDateKey,
    readStoredStepsForDateKey,
} from "../../services/health/stepHistory";
import { useProfileQuery } from "../../hooks/queries/useProfileQuery";
import { getLocalOnboardingPlan } from "../../store/onboardingPlanStore";

type NavigationProp = NativeStackNavigationProp<RootStackParamList, "StepCounterScreen">;
type StepRecord = { day: string; dateKey: string; steps: number; type: "done" | "low" | "today" };
type StepRangeKey = "week" | "month" | "threeMonths" | "year";
type StepRangeOption = { key: StepRangeKey; label: string; days: number; premium?: boolean };
// Where a day's step total is read from. iOS reads CoreMotion history on open;
// Android reads Health Connect so steps counted while the app was closed appear.
type StepHistorySource = "ios-pedometer" | "android-health-connect" | "stored";
type HealthConnectStatus = "unknown" | "unavailable" | "denied" | "granted";

const DEFAULT_STEP_GOAL = 10000;
const MIN_STEP_GOAL = 1000;
const MAX_STEP_GOAL = 50000;
const STEP_GOAL_STORAGE_KEY = "aura_step_goal";
const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const STEP_RANGE_OPTIONS: StepRangeOption[] = [
    { key: "week", label: "Week", days: 7 },
    { key: "month", label: "Month", days: 30, premium: true },
    { key: "threeMonths", label: "3 months", days: 90, premium: true },
    { key: "year", label: "Year", days: 365, premium: true },
];
const CHART_WIDTH = 320;
const CHART_HEIGHT = 132;
const CHART_LEFT_PADDING = 22;
const CHART_RIGHT_PADDING = 16;
const CHART_VERTICAL_PADDING = 14;
const CHART_TICK_RATIOS = [0, 0.25, 0.5, 0.75, 1] as const;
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
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function getStepStorageKey(date: Date) {
    return stepStorageKeyForDateKey(getDateKey(date));
}

function formatNumber(value: number) {
    return Math.max(0, Math.round(value)).toLocaleString("en-IN");
}

function formatStepAxisValue(value: number) {
    const steps = Math.max(0, Math.round(value));

    if (steps >= 1000) {
        const thousands = steps / 1000;
        const rounded =
            thousands >= 10 || Number.isInteger(thousands)
                ? Math.round(thousands).toString()
                : thousands.toFixed(1);

        return `${rounded}k`;
    }

    return steps.toString();
}

function getNiceStepCeiling(value: number) {
    const steps = Math.max(1, Math.ceil(value));
    const magnitude = 10 ** Math.floor(Math.log10(steps));
    const normalized = steps / magnitude;
    const niceNormalized =
        normalized <= 1
            ? 1
            : normalized <= 2
                ? 2
                : normalized <= 2.5
                    ? 2.5
                    : normalized <= 5
                        ? 5
                        : 10;

    return niceNormalized * magnitude;
}

function getChartMaxSteps(maxRecordSteps: number) {
    const paddedMax = Math.max(1000, maxRecordSteps * 1.15);

    return getNiceStepCeiling(paddedMax);
}

function getRecordType(date: Date, steps: number, goal: number): StepRecord["type"] {
    if (isSameLocalDay(date, new Date())) return "today";
    return steps >= goal ? "done" : "low";
}

function estimateCalories(steps: number) {
    return estimateStepCalories(steps);
}

function estimateDistanceKm(steps: number) {
    return Number((steps * 0.0007).toFixed(1));
}

function getRecentDates(days: number) {
    const today = startOfLocalDay(new Date());
    return Array.from({ length: days }, (_item, index) => addDays(today, index - days + 1));
}

function parseDateKey(dateKey: string) {
    const [year, month, day] = dateKey.split("-").map(Number);
    return new Date(year, month - 1, day);
}

async function readStoredStepsForDay(date: Date) {
    return readStoredStepsForDateKey(getDateKey(date));
}

function getDayBounds(date: Date) {
    const start = startOfLocalDay(date);
    const end = isSameLocalDay(date, new Date()) ? new Date() : addDays(start, 1);
    return { start, end };
}

function getStepRangeOption(key: StepRangeKey) {
    return STEP_RANGE_OPTIONS.find((option) => option.key === key) ?? STEP_RANGE_OPTIONS[0];
}

function formatDistance(value: number) {
    if (value >= 100) {
        return Math.round(value).toLocaleString("en-IN");
    }

    return value.toFixed(1);
}

function getRangeDateLabel(dateKey: string) {
    return parseDateKey(dateKey).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
    });
}

const shiftMonth = (date: Date, numberOfMonths: number) =>
    new Date(date.getFullYear(), date.getMonth() + numberOfMonths, 1);

const formatDateLabel = (dateKey: string) => {
    if (dateKey === getDateKey(new Date())) {
        return "Today";
    }

    return getRangeDateLabel(dateKey);
};

async function readStepsForDay(date: Date, source: StepHistorySource): Promise<number> {
    if (source === "ios-pedometer") {
        try {
            const { start, end } = getDayBounds(date);
            const result = await Pedometer.getStepCountAsync(start, end);
            const steps = Math.max(0, Math.round(result.steps ?? 0));
            await AsyncStorage.setItem(getStepStorageKey(date), String(steps));
            return steps;
        } catch (error) {
            return readStoredStepsForDay(date);
        }
    }

    if (source === "android-health-connect") {
        const { start, end } = getDayBounds(date);
        const healthConnectSteps = await readStepsBetween(start, end);
        const storedSteps = await readStoredStepsForDay(date);
        // Health Connect only holds steps once some app writes them, so keep
        // whichever is higher — that way the live steps we counted and cached
        // locally are never lost when no provider is feeding Health Connect.
        const steps = Math.max(healthConnectSteps ?? 0, storedSteps);
        await AsyncStorage.setItem(getStepStorageKey(date), String(steps));
        return steps;
    }

    return readStoredStepsForDay(date);
}

async function readStepRecordsForDates(
    dates: Date[],
    source: StepHistorySource,
    goal: number
): Promise<StepRecord[]> {
    return Promise.all(
        dates.map(async (date) => {
            const steps = await readStepsForDay(date, source);
            return {
                day: DAY_LABELS[date.getDay()],
                dateKey: getDateKey(date),
                steps,
                type: getRecordType(date, steps, goal),
            } satisfies StepRecord;
        })
    );
}

function getDeltaText(current: number, previous: number, suffix = "") {
    if (previous <= 0) return "No yesterday data yet";
    const diff = Number((current - previous).toFixed(1));
    return `${diff >= 0 ? "+" : ""}${diff}${suffix} vs yesterday`;
}

export default function StepCounterScreen() {
    const navigation = useNavigation<NavigationProp>();
    const profileQuery = useProfileQuery();
    const subscriptionRef = useRef<{ remove: () => void } | null>(null);
    const watcherSessionRef = useRef(0);
    const baseStepsRef = useRef(0);
    const stepGoalRef = useRef(DEFAULT_STEP_GOAL);
    const [stepGoal, setStepGoal] = useState(DEFAULT_STEP_GOAL);
    const [goalDraft, setGoalDraft] = useState(String(DEFAULT_STEP_GOAL));
    const [selectedDate, setSelectedDate] = useState(() => startOfLocalDay(new Date()));
    const [selectedDateSteps, setSelectedDateSteps] = useState(0);
    const [selectedPreviousDateSteps, setSelectedPreviousDateSteps] = useState(0);
    const [visibleCalendarMonth, setVisibleCalendarMonth] = useState(() =>
        startOfLocalDay(new Date())
    );
    const [isCalendarVisible, setIsCalendarVisible] = useState(false);
    const [calendarStepDateKeys, setCalendarStepDateKeys] = useState<string[]>([]);
    const [todaySteps, setTodaySteps] = useState(0);
    const [weekData, setWeekData] = useState<StepRecord[]>([]);
    const [rangeData, setRangeData] = useState<StepRecord[]>([]);
    const [selectedRangeKey, setSelectedRangeKey] = useState<StepRangeKey>("week");
    const [historySource, setHistorySource] = useState<StepHistorySource>("stored");
    const [isAvailable, setIsAvailable] = useState<boolean | null>(null);
    const [permissionGranted, setPermissionGranted] = useState(false);
    const [healthConnectStatus, setHealthConnectStatus] = useState<HealthConnectStatus>("unknown");
    const [isLoading, setIsLoading] = useState(true);
    const [isRangeLoading, setIsRangeLoading] = useState(false);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [statusMessage, setStatusMessage] = useState<string | null>(null);
    const canUsePremiumRanges = profileQuery.data?.profile.role === "premium"
        || profileQuery.data?.profile.role === "admin";
    const selectedDateKey = useMemo(() => getDateKey(selectedDate), [selectedDate]);
    const isSelectedDateToday = isSameLocalDay(selectedDate, new Date());

    const loadStepGoal = useCallback(async () => {
        const [storedGoal, localPlan] = await Promise.all([
            AsyncStorage.getItem(STEP_GOAL_STORAGE_KEY),
            getLocalOnboardingPlan(),
        ]);
        const parsedGoal = storedGoal === null ? NaN : Number(storedGoal);
        const planGoal = localPlan?.stepGoal ?? DEFAULT_STEP_GOAL;
        const nextGoal = Number.isFinite(parsedGoal)
            ? Math.min(MAX_STEP_GOAL, Math.max(MIN_STEP_GOAL, Math.round(parsedGoal)))
            : Math.min(MAX_STEP_GOAL, Math.max(MIN_STEP_GOAL, Math.round(planGoal)));

        stepGoalRef.current = nextGoal;
        setStepGoal(nextGoal);
        setGoalDraft(String(nextGoal));
        return nextGoal;
    }, []);

    const stopLiveStepWatcher = useCallback(() => {
        watcherSessionRef.current += 1;
        subscriptionRef.current?.remove();
        subscriptionRef.current = null;
    }, []);

    const loadRangeData = useCallback(async (
        rangeKey: StepRangeKey,
        source: StepHistorySource,
        goal: number,
    ) => {
        const range = getStepRangeOption(rangeKey);
        setIsRangeLoading(true);

        try {
            const records = await readStepRecordsForDates(getRecentDates(range.days), source, goal);
            setRangeData(records);

            if (rangeKey === "week") {
                setWeekData(records);
            }
        } catch (error) {
            setStatusMessage("Unable to load walking records right now.");
        } finally {
            setIsRangeLoading(false);
        }
    }, []);

    const refreshStepData = useCallback(async (
        showLoading = true,
        goal = stepGoalRef.current,
        allowPermissionRequest = true,
    ) => {
        if (showLoading) setIsLoading(true);

        try {
            const available = await Pedometer.isAvailableAsync();
            setIsAvailable(available);

            // Live, on-screen step updates come from the device pedometer on both
            // platforms; gate them on the motion / activity-recognition permission.
            let canTrackLive = false;
            if (available) {
                const currentPermission = await Pedometer.getPermissionsAsync();
                const finalPermission = currentPermission.granted
                    ? currentPermission
                    : allowPermissionRequest
                        ? await Pedometer.requestPermissionsAsync()
                        : currentPermission;
                canTrackLive = finalPermission.granted;
                setPermissionGranted(canTrackLive);
            } else {
                setPermissionGranted(false);
            }

            // Pick the day-by-day history source. Android uses Health Connect so
            // steps walked while AURA was closed are included.
            let source: StepHistorySource = "stored";
            let nextHealthConnectStatus: HealthConnectStatus = "unknown";

            if (Platform.OS === "ios") {
                if (canTrackLive) source = "ios-pedometer";
            } else if (Platform.OS === "android") {
                if (!(await isHealthConnectAvailable())) {
                    nextHealthConnectStatus = "unavailable";
                } else {
                    const granted = await hasStepReadPermission();
                    nextHealthConnectStatus = granted ? "granted" : "denied";
                    if (granted) source = "android-health-connect";
                }
            }

            setHealthConnectStatus(nextHealthConnectStatus);
            setHistorySource(source);

            const records = await readStepRecordsForDates(getRecentDates(7), source, goal);

            const nextTodaySteps = records[records.length - 1]?.steps ?? 0;
            baseStepsRef.current = nextTodaySteps;
            setTodaySteps(nextTodaySteps);
            setWeekData(records);
            if (selectedRangeKey === "week") {
                setRangeData(records);
            } else {
                void loadRangeData(selectedRangeKey, source, goal);
            }

            if (Platform.OS === "ios") {
                if (!available) {
                    setStatusMessage("Step counter is not available on this device.");
                } else if (!canTrackLive) {
                    setStatusMessage("Allow step permission to track your steps.");
                } else {
                    setStatusMessage(null);
                }
            } else if (nextHealthConnectStatus === "granted") {
                setStatusMessage(null);
            } else if (nextHealthConnectStatus === "unavailable") {
                setStatusMessage("Set up Health Connect to sync steps counted while Aurax.Fit is closed. Live steps still show while this screen is open.");
            } else if (nextHealthConnectStatus === "denied") {
                setStatusMessage("Open Health Connect and allow step access to include steps counted while Aurax.Fit is closed.");
            } else if (!canTrackLive) {
                setStatusMessage("Allow the physical activity permission to track your steps.");
            } else {
                setStatusMessage(null);
            }
        } catch (error) {
            setStatusMessage("Unable to sync steps right now. Pull down to try again.");
        } finally {
            setIsLoading(false);
        }
    }, [loadRangeData, selectedRangeKey]);

    const startLiveStepWatcher = useCallback(async (shouldStart: () => boolean = () => true) => {
        stopLiveStepWatcher();
        if (!shouldStart()) return;

        const sessionId = watcherSessionRef.current;

        try {
            const available = await Pedometer.isAvailableAsync();
            if (!shouldStart() || sessionId !== watcherSessionRef.current || !available) return;

            const permission = await Pedometer.getPermissionsAsync();
            if (!shouldStart() || sessionId !== watcherSessionRef.current || !permission.granted) return;

            let liveStepOffset: number | null = null;
            const subscription = Pedometer.watchStepCount((result) => {
                if (!shouldStart() || sessionId !== watcherSessionRef.current) return;

                const liveSteps = Math.max(0, Math.round(result.steps ?? 0));
                if (liveStepOffset === null) {
                    liveStepOffset = liveSteps;
                }

                const sessionSteps = Math.max(0, liveSteps - liveStepOffset);
                const nextSteps = baseStepsRef.current + sessionSteps;
                const todayKey = getDateKey(new Date());

                setTodaySteps(nextSteps);
                setWeekData((currentRecords) => currentRecords.map((record) => {
                    if (record.dateKey !== todayKey) return record;
                    return {
                        ...record,
                        steps: nextSteps,
                        type: getRecordType(new Date(), nextSteps, stepGoalRef.current),
                    };
                }));
                setRangeData((currentRecords) => currentRecords.map((record) => {
                    if (record.dateKey !== todayKey) return record;
                    return {
                        ...record,
                        steps: nextSteps,
                        type: getRecordType(new Date(), nextSteps, stepGoalRef.current),
                    };
                }));

                void AsyncStorage.setItem(getStepStorageKey(new Date()), String(nextSteps));
            });

            if (!shouldStart() || sessionId !== watcherSessionRef.current) {
                subscription.remove();
                return;
            }

            subscriptionRef.current = subscription;
        } catch (error) {
        }
    }, [stopLiveStepWatcher]);

    useFocusEffect(
        useCallback(() => {
            let isMounted = true;
            const shouldStart = () => isMounted;

            async function bootstrapStepCounter() {
                const loadedGoal = await loadStepGoal();
                if (!shouldStart()) return;
                await refreshStepData(true, loadedGoal);
                if (!shouldStart()) return;
                await startLiveStepWatcher(shouldStart);
            }

            void bootstrapStepCounter();

            return () => {
                isMounted = false;
                stopLiveStepWatcher();
            };
        }, [loadStepGoal, refreshStepData, startLiveStepWatcher])
    );

    useEffect(() => {
        let isMounted = true;
        const previousDate = addDays(selectedDate, -1);

        void Promise.all([
            readStepsForDay(selectedDate, historySource),
            readStepsForDay(previousDate, historySource),
        ]).then(([steps, previousSteps]) => {
            if (!isMounted) {
                return;
            }

            setSelectedDateSteps(steps);
            setSelectedPreviousDateSteps(previousSteps);
        });

        return () => {
            isMounted = false;
        };
    }, [historySource, selectedDate, selectedDateKey]);

    useEffect(() => {
        if (!isCalendarVisible) {
            return;
        }

        let isMounted = true;
        const year = visibleCalendarMonth.getFullYear();
        const month = visibleCalendarMonth.getMonth();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const monthDates = Array.from(
            { length: daysInMonth },
            (_item, index) => new Date(year, month, index + 1)
        );

        void Promise.all(
            monthDates.map(async (date) => {
                const steps = await readStepsForDay(date, historySource);
                return steps > 0 ? getDateKey(date) : null;
            })
        ).then((dateKeys) => {
            if (!isMounted) {
                return;
            }

            setCalendarStepDateKeys(
                dateKeys.filter((dateKey): dateKey is string => Boolean(dateKey))
            );
        });

        return () => {
            isMounted = false;
        };
    }, [historySource, isCalendarVisible, visibleCalendarMonth]);

    const handleHealthConnectPermissionRequest = useCallback(async () => {
        setStatusMessage("Opening Health Connect permission...");

        try {
            const granted = await requestStepReadPermission();
            setHealthConnectStatus(granted ? "granted" : "denied");

            if (granted) {
                setStatusMessage("Health Connect steps access enabled.");
                stopLiveStepWatcher();
                await refreshStepData(false, stepGoalRef.current, false);
                await startLiveStepWatcher();
                return;
            }

            setStatusMessage("Health Connect step access was not granted.");
        } catch (error) {
            const message = error instanceof Error && error.message
                ? error.message
                : "Health Connect permission could not be opened.";
            setStatusMessage(`Health Connect error: ${message}`);
        }
    }, [refreshStepData, startLiveStepWatcher, stopLiveStepWatcher]);
    const handleRefresh = useCallback(async () => {
        setIsRefreshing(true);
        try {
            stopLiveStepWatcher();
            await refreshStepData(false, stepGoalRef.current, false);
            await startLiveStepWatcher();
        } finally {
            setIsRefreshing(false);
        }
    }, [refreshStepData, startLiveStepWatcher, stopLiveStepWatcher]);

    const saveGoal = useCallback(async () => {
        const parsedGoal = Number(goalDraft.replace(/[^0-9]/g, ""));
        if (!Number.isFinite(parsedGoal) || parsedGoal <= 0) {
            setStatusMessage("Enter a valid daily step goal.");
            return;
        }

        const normalizedGoal = Math.min(MAX_STEP_GOAL, Math.max(MIN_STEP_GOAL, Math.round(parsedGoal)));
        await AsyncStorage.setItem(STEP_GOAL_STORAGE_KEY, String(normalizedGoal));
        stepGoalRef.current = normalizedGoal;
        setStepGoal(normalizedGoal);
        setGoalDraft(String(normalizedGoal));
        setStatusMessage("Daily step goal updated.");
        stopLiveStepWatcher();
        await refreshStepData(false, normalizedGoal);
        await startLiveStepWatcher();
    }, [goalDraft, refreshStepData, startLiveStepWatcher, stopLiveStepWatcher]);

    const handleRangePress = useCallback((range: StepRangeOption) => {
        if (range.premium && !canUsePremiumRanges) {
            setStatusMessage("Use a coin pass to unlock month, 3-month, and year walking records.");
            return;
        }

        setSelectedRangeKey(range.key);
        void loadRangeData(range.key, historySource, stepGoalRef.current);
    }, [canUsePremiumRanges, historySource, loadRangeData]);

    const displayedSteps = isSelectedDateToday ? todaySteps : selectedDateSteps;
    const previousDisplaySteps = isSelectedDateToday
        ? weekData.length >= 2 ? weekData[weekData.length - 2].steps : selectedPreviousDateSteps
        : selectedPreviousDateSteps;
    const progressPercent = Math.min(100, Math.max(0, (displayedSteps / stepGoal) * 100 || 0));
    const strokeDashoffset = circumference - (circumference * progressPercent) / 100;
    const caloriesBurned = estimateCalories(displayedSteps);
    const distanceWalked = estimateDistanceKm(displayedSteps);
    const selectedRange = getStepRangeOption(selectedRangeKey);
    const chartRecords = rangeData.length > 0 ? rangeData : weekData;
    const highlightedStepDates = useMemo(() => {
        const dates = new Set(calendarStepDateKeys);
        if (displayedSteps > 0) {
            dates.add(selectedDateKey);
        } else {
            dates.delete(selectedDateKey);
        }

        return Array.from(dates).sort();
    }, [calendarStepDateKeys, displayedSteps, selectedDateKey]);

    const handleOpenCalendar = () => {
        setVisibleCalendarMonth(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
        setIsCalendarVisible(true);
    };

    const handleSelectCalendarDate = (dateKey: string) => {
        const date = parseDateKey(dateKey);
        setSelectedDate(date);
        setVisibleCalendarMonth(new Date(date.getFullYear(), date.getMonth(), 1));
        setIsCalendarVisible(false);
    };

    const handleJumpToToday = () => {
        const today = startOfLocalDay(new Date());
        setSelectedDate(today);
        setVisibleCalendarMonth(new Date(today.getFullYear(), today.getMonth(), 1));
        setIsCalendarVisible(false);
    };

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
                <View style={{ flexDirection: "row", alignItems: "center", paddingVertical: 12, marginBottom: 8 }}>
                    <TouchableOpacity
                        onPress={() => navigation.goBack()}
                        style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: 8, backgroundColor: colors.card }}
                    >
                        <Ionicons name="arrow-back" size={20} color={colors.text} />
                    </TouchableOpacity>
                    <Text style={{ color: colors.text, fontSize: 18, fontWeight: "700", marginLeft: 12, flex: 1 }}>
                        Steps Details
                    </Text>
                    <TouchableOpacity
                        activeOpacity={0.86}
                        accessibilityRole="button"
                        accessibilityLabel="Open steps calendar"
                        style={styles.datePill}
                        onPress={handleOpenCalendar}
                    >
                        <Ionicons name="calendar-outline" size={14} color={colors.accent} />
                        <Text style={styles.datePillText} numberOfLines={1} ellipsizeMode="tail">
                            {formatDateLabel(selectedDateKey)}
                        </Text>
                        <Ionicons name="chevron-down" size={13} color={colors.textMuted} />
                    </TouchableOpacity>
                </View>

                {statusMessage && (
                    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, padding: spacing.md, marginBottom: spacing.lg, borderRadius: radii.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}>
                        <Ionicons name="information-circle" size={18} color={colors.accent} style={{ marginTop: 1 }} />
                        <View style={{ flex: 1 }}>
                            <Text style={{ color: colors.textSecondary, fontFamily: fonts.body, fontSize: 12, lineHeight: 18 }}>
                                {statusMessage}
                            </Text>
                            {Platform.OS === "android" &&
                                (healthConnectStatus === "denied" || healthConnectStatus === "unavailable") ? (                                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md, marginTop: spacing.xs }}>
                                    <TouchableOpacity onPress={handleHealthConnectPermissionRequest} hitSlop={8}>
                                        <Text style={{ color: colors.accent, fontFamily: fonts.labelStrong, fontSize: 12 }}>
                                            Allow Health Connect Steps
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity onPress={openHealthConnectApp} hitSlop={8}>
                                        <Text style={{ color: colors.textSecondary, fontFamily: fonts.labelStrong, fontSize: 12 }}>
                                            Open Settings
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            ) : null}
                        </View>
                    </View>
                )}

                <View style={styles.ringSection}>
                    <View style={styles.ringContainer}>
                        <View style={styles.ringGlow} />
                        <Svg width={200} height={200} style={styles.svg}>
                            <Circle cx="100" cy="100" r={radius} stroke={colors.border} strokeWidth="3" fill="none" />
                            <Circle cx="100" cy="100" r={radius} stroke={colors.accent} strokeWidth="3" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={strokeDashoffset} fill="none" />
                        </Svg>
                        <View style={styles.ringInner}>
                            {isLoading ? <ActivityIndicator color={colors.accent} /> : <Text style={styles.ringSteps}>{formatNumber(displayedSteps)}</Text>}
                            <Text style={styles.ringLabel}>
                                {isSelectedDateToday ? "steps today" : "steps logged"}
                            </Text>
                            <Text style={styles.ringGoal}>Goal: {formatNumber(stepGoal)}</Text>
                        </View>
                    </View>

                    <View style={{ width: "100%", flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.lg, padding: spacing.md, borderRadius: radii.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}>
                        <View style={{ flex: 1 }}>
                            <Text style={{ color: colors.textTertiary, fontFamily: fonts.label, fontSize: 11, marginBottom: spacing.xs }}>Daily goal</Text>
                            <TextInput
                                value={goalDraft}
                                onChangeText={setGoalDraft}
                                keyboardType="number-pad"
                                placeholder="10000"
                                placeholderTextColor={colors.textTertiary}
                                style={{ minHeight: 42, borderRadius: radii.input, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, color: colors.text, fontFamily: fonts.bodyStrong, backgroundColor: colors.background }}
                                numberOfLines={1}
                            />
                        </View>
                        <TouchableOpacity onPress={saveGoal} style={{ minHeight: 42, marginTop: 18, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radii.input, alignItems: "center", justifyContent: "center", backgroundColor: colors.accent }}>
                            <Text style={{ color: colors.onAccent, fontFamily: fonts.labelStrong, fontSize: 13, textAlign: "center" }} numberOfLines={1} ellipsizeMode="tail">Save</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.progressPill}>
                        <Text style={styles.progressText}>Progress</Text>
                        <View style={styles.progressTrack}>
                            <View style={[styles.progressFill, { width: `${progressPercent}%` }]} />
                        </View>
                        <Text style={styles.progressPct}>{progressPercent.toFixed(1)}%</Text>
                    </View>
                </View>

                <Text style={styles.sectionLabel}>Activity stats</Text>
                <View style={styles.statsGrid}>
                    <StatCard icon="flame" value={formatNumber(caloriesBurned)} unit="kcal" label="Calories burned" delta={getDeltaText(caloriesBurned, estimateCalories(previousDisplaySteps), "kcal")} />
                    <StatCard icon="location" value={String(distanceWalked)} unit="km" label="Distance walked" delta={getDeltaText(distanceWalked, estimateDistanceKm(previousDisplaySteps), "km")} />
                </View>

                <View style={styles.walkingRecordsCard}>
                    <View style={styles.walkingRecordsHeader}>
                        <View>
                            <Text style={styles.walkingRecordsTitle}>Walking records</Text>
                            <Text style={styles.walkingRecordsSubtitle}>
                                Steps graph with calories and distance
                            </Text>
                        </View>
                        <View style={styles.walkingRecordsIcon}>
                            <Ionicons name="footsteps-outline" size={20} color={colors.accent} />
                        </View>
                    </View>

                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.rangeTabs}
                    >
                        {STEP_RANGE_OPTIONS.map((range) => {
                            const isActive = range.key === selectedRangeKey;
                            const isLocked = Boolean(range.premium && !canUsePremiumRanges);

                            return (
                                <TouchableOpacity
                                    key={range.key}
                                    accessibilityRole="button"
                                    accessibilityLabel={isLocked ? `${range.label}, coin pass only` : range.label}
                                    activeOpacity={0.78}
                                    style={[
                                        styles.rangeTab,
                                        isActive && styles.rangeTabActive,
                                        isLocked && styles.rangeTabLocked,
                                    ]}
                                    onPress={() => handleRangePress(range)}
                                >
                                    <Text
                                        style={[
                                            styles.rangeTabText,
                                            isActive && styles.rangeTabTextActive,
                                        ]}
                                    >
                                        {range.label}
                                    </Text>
                                    {isLocked ? (
                                        <View style={styles.rangePremiumPill}>
                                            <Ionicons name="lock-closed-outline" size={9} color={colors.accent} />
                                            <Text style={styles.rangePremiumText}>Pass</Text>
                                        </View>
                                    ) : null}
                                </TouchableOpacity>
                            );
                        })}
                    </ScrollView>

                    <WalkingRecordGraph
                        records={chartRecords}
                        range={selectedRange}
                        stepGoal={stepGoal}
                        isLoading={isRangeLoading && chartRecords.length === 0}
                    />
                </View>

                <View style={styles.motiveCard}>
                    <View style={styles.motiveIcon}>
                        <MaterialCommunityIcons name="format-quote-close" size={20} color={colors.accent} />
                    </View>
                    <Text style={styles.motiveText}>
                        {Platform.OS === "ios"
                            ? (permissionGranted && isAvailable
                                ? "Aurax.Fit reads your device step history when this screen opens."
                                : "Allow motion access so Aurax.Fit can show your step history.")
                            : (healthConnectStatus === "granted"
                                ? "Aurax.Fit syncs steps from Health Connect — including steps counted while the app is closed."
                                : "Connect Health Connect to count steps while Aurax.Fit is closed. Live steps still show while this screen is open.")}
                    </Text>
                </View>
            </ScrollView>
            <AppCalendarModal
                visible={isCalendarVisible}
                eyebrow="Steps history"
                visibleMonth={visibleCalendarMonth}
                selectedDateKey={selectedDateKey}
                highlightedDateKeys={highlightedStepDates}
                onClose={() => setIsCalendarVisible(false)}
                onPreviousMonth={() => setVisibleCalendarMonth((month) => shiftMonth(month, -1))}
                onNextMonth={() => setVisibleCalendarMonth((month) => shiftMonth(month, 1))}
                onToday={handleJumpToToday}
                onSelectDate={handleSelectCalendarDate}
                selectLabel="Open steps for"
            />
        </SafeAreaView>
    );
}

function WalkingRecordGraph({
    records,
    range,
    stepGoal,
    isLoading,
}: {
    records: StepRecord[];
    range: StepRangeOption;
    stepGoal: number;
    isLoading: boolean;
}) {
    const totalSteps = records.reduce((sum, record) => sum + record.steps, 0);
    const totalCalories = records.reduce((sum, record) => sum + estimateCalories(record.steps), 0);
    const totalDistance = records.reduce((sum, record) => sum + record.steps * 0.0007, 0);
    const averageSteps = records.length > 0 ? Math.round(totalSteps / records.length) : 0;
    const maxRecordSteps = Math.max(...records.map((record) => record.steps), 0);
    const chartMaxSteps = getChartMaxSteps(maxRecordSteps);
    const usableWidth = CHART_WIDTH - CHART_LEFT_PADDING - CHART_RIGHT_PADDING;
    const usableHeight = CHART_HEIGHT - CHART_VERTICAL_PADDING * 2;
    const chartPoints = records.map((record, index) => {
        const x = records.length === 1
            ? CHART_LEFT_PADDING + usableWidth / 2
            : CHART_LEFT_PADDING + (index / Math.max(records.length - 1, 1)) * usableWidth;
        const y = CHART_VERTICAL_PADDING + (1 - record.steps / chartMaxSteps) * usableHeight;
        return { x, y };
    });
    const points = chartPoints.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
    const goalY = CHART_VERTICAL_PADDING + (1 - Math.min(stepGoal / chartMaxSteps, 1)) * usableHeight;
    const rangeDays = Math.max(records.length, range.days, 1);
    const calorieTarget = estimateCalories(stepGoal * rangeDays);
    const distanceTarget = stepGoal * 0.0007 * rangeDays;

    return (
        <View style={styles.recordGraphWrap}>
            <View style={styles.recordGraphHeader}>
                <View style={styles.recordGraphCopy}>
                    <Text style={styles.recordGraphTitle}>{range.label} trend</Text>
                    <Text style={styles.recordGraphMeta}>
                        {formatNumber(totalSteps)} steps · {formatNumber(averageSteps)} avg/day
                    </Text>
                </View>
                <View style={styles.recordGraphBadge}>
                    <Text style={styles.recordGraphBadgeText}>
                        {records[0] ? getRangeDateLabel(records[0].dateKey) : "--"} - {records[records.length - 1] ? getRangeDateLabel(records[records.length - 1].dateKey) : "--"}
                    </Text>
                </View>
            </View>

            <View style={styles.recordGraphCanvas}>
                {isLoading ? (
                    <ActivityIndicator color={colors.accent} />
                ) : records.length === 0 ? (
                    <Text style={styles.recordGraphEmptyText}>No walking data yet</Text>
                ) : (
                    <Svg width="100%" height={CHART_HEIGHT} viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}>
                        {CHART_TICK_RATIOS.map((line) => {
                            const y = CHART_VERTICAL_PADDING + line * usableHeight;
                            const tickValue = chartMaxSteps * (1 - line);

                            return (
                                <React.Fragment key={line}>
                                    <SvgText
                                        x={CHART_LEFT_PADDING - 8}
                                        y={y + 4}
                                        fill={colors.textTertiary}
                                        fontFamily={fonts.labelStrong}
                                        fontSize="9"
                                        textAnchor="end"
                                    >
                                        {formatStepAxisValue(tickValue)}
                                    </SvgText>
                                    <Line
                                        x1={CHART_LEFT_PADDING}
                                        x2={CHART_WIDTH - CHART_RIGHT_PADDING}
                                        y1={y}
                                        y2={y}
                                        stroke={colors.border}
                                        strokeWidth="1"
                                        strokeDasharray={line === 1 ? undefined : "4 6"}
                                    />
                                </React.Fragment>
                            );
                        })}
                        <Line
                            x1={CHART_LEFT_PADDING}
                            x2={CHART_WIDTH - CHART_RIGHT_PADDING}
                            y1={goalY}
                            y2={goalY}
                            stroke={colors.warning}
                            strokeWidth="1.5"
                            strokeDasharray="6 5"
                        />
                        {points ? (
                            <Polyline
                                points={points}
                                fill="none"
                                stroke={colors.accent}
                                strokeWidth="3"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            />
                        ) : null}
                        {chartPoints.map((point, index) => (
                            <Circle
                                key={`${records[index]?.dateKey ?? "point"}-${index}`}
                                cx={point.x}
                                cy={point.y}
                                r="4"
                                fill={colors.card}
                                stroke={records[index]?.type === "today" ? colors.warning : colors.accent}
                                strokeWidth="2.5"
                            />
                        ))}
                    </Svg>
                )}
            </View>

            <View style={styles.rangeMetricBars}>
                <RangeMetricBar
                    icon="flame-outline"
                    label="Calories"
                    value={`${formatNumber(totalCalories)} kcal`}
                    percent={calorieTarget > 0 ? (totalCalories / calorieTarget) * 100 : 0}
                    fillColor={colors.warning}
                />
                <RangeMetricBar
                    icon="location-outline"
                    label="Distance"
                    value={`${formatDistance(totalDistance)} km`}
                    percent={distanceTarget > 0 ? (totalDistance / distanceTarget) * 100 : 0}
                    fillColor={colors.success}
                />
            </View>
        </View>
    );
}

function RangeMetricBar({
    icon,
    label,
    value,
    percent,
    fillColor,
}: {
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
    value: string;
    percent: number;
    fillColor: string;
}) {
    const clampedPercent = Math.max(0, Math.min(100, percent));

    return (
        <View style={styles.rangeMetricBar}>
            <View style={styles.rangeMetricBarHeader}>
                <View style={styles.rangeMetricLabelWrap}>
                    <Ionicons name={icon} size={16} color={fillColor} />
                    <Text style={styles.rangeMetricLabel}>{label}</Text>
                </View>
                <Text style={styles.rangeMetricValue}>{value}</Text>
            </View>
            <View style={styles.rangeMetricTrack}>
                <View
                    style={[
                        styles.rangeMetricFill,
                        {
                            width: `${clampedPercent}%`,
                            backgroundColor: fillColor,
                        },
                    ]}
                />
            </View>
        </View>
    );
}

function StatCard({ icon, value, unit, label, delta }: { icon: keyof typeof Ionicons.glyphMap; value: string; unit: string; label: string; delta: string }) {
    return (
        <View style={[styles.statCard, styles.greenCard]}>
            <View style={[styles.statIcon, styles.greenIcon]}>
                <Ionicons name={icon} size={18} color={colors.accent} />
            </View>
            <Text style={styles.statValue}>{value}<Text style={styles.greenUnit}>{unit}</Text></Text>
            <Text style={styles.statLabel}>{label}</Text>
            <Text style={styles.statDelta}>{delta}</Text>
        </View>
    );
}
