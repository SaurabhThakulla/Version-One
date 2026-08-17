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
import { format, getISOWeek, isSameDay } from "date-fns";
import * as Device from "expo-device";
import SequencedBottomSheetModal from "../../components/ui/SequencedBottomSheetModal";
import { Svg, Circle, Defs, Line, LinearGradient, Path, Polyline, Stop, Text as SvgText } from "react-native-svg";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { styles } from "../../styling/Page/stepsStyles";
import AppCalendarModal from "../../components/ui/AppCalendarModal";
import { colors, fonts, radii, spacing } from "../../styling/theme";
import { RootStackParamList } from "../../types/types";
import {
    openHealthConnectApp,
    requestStepReadPermission,
} from "../../services/health/healthConnectSteps";
import { estimateStepCalories } from "../../services/health/stepHistory";
import {
    StepTrackingService,
    type StepTrackingSource,
} from "../../services/health/StepTrackingService";
import { useProfileQuery } from "../../hooks/queries/useProfileQuery";
import { useAdEligibility } from "../../hooks/useAdEligibility";
import { getLocalOnboardingPlan } from "../../store/onboardingPlanStore";
import {
    promptDevPermission,
    useDevPermissionGranted,
} from "../../store/devPermissionStore";
import { isExpoGo } from "../../utils/runtimeEnvironment";
import { useAuthStore } from "../../store/authStore";

type NavigationProp = NativeStackNavigationProp<RootStackParamList, "StepCounterScreen">;
type StepRecord = { day: string; dateKey: string; steps: number; type: "done" | "low" | "today" };
type StepRangeKey = "week" | "month" | "threeMonths" | "year";
type StepRangeOption = {
    key: StepRangeKey;
    label: string;
    days: number;
    minimumTier?: "starter" | "premium";
};
type HealthConnectStatus = "unknown" | "unavailable" | "denied" | "granted";

const DEFAULT_STEP_GOAL = 10000;
const MIN_STEP_GOAL = 1000;
const MAX_STEP_GOAL = 50000;
const STEP_GOAL_STORAGE_KEY = "aura_step_goal";
const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const STEP_RANGE_OPTIONS: StepRangeOption[] = [
    { key: "week", label: "Week", days: 7 },
    { key: "month", label: "Month", days: 30, minimumTier: "starter" },
    { key: "threeMonths", label: "3 months", days: 90, minimumTier: "premium" },
    { key: "year", label: "Year", days: 365, minimumTier: "premium" },
];
const CHART_WIDTH = 320;
const CHART_HEIGHT = 132;
const CHART_LEFT_PADDING = 22;
const CHART_RIGHT_PADDING = 16;
const CHART_VERTICAL_PADDING = 14;
const CHART_TICK_RATIOS = [0, 0.25, 0.5, 0.75, 1] as const;
const radius = 84;
const circumference = 2 * Math.PI * radius;

function canUseStepRange(
    range: StepRangeOption,
    canUseStarterRanges: boolean,
    canUsePremiumRanges: boolean
) {
    if (range.minimumTier === "starter") return canUseStarterRanges;
    if (range.minimumTier === "premium") return canUsePremiumRanges;
    return true;
}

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

function getStepRangeOption(key: StepRangeKey) {
    return STEP_RANGE_OPTIONS.find((option) => option.key === key) ?? STEP_RANGE_OPTIONS[0];
}

function formatDistance(value: number) {
    if (value >= 100) {
        return Math.round(value).toLocaleString("en-IN");
    }

    return value.toFixed(1);
}

function getStartOfWeek(date: Date) {
    const weekStart = startOfLocalDay(date);
    weekStart.setDate(weekStart.getDate() - weekStart.getDay());
    return weekStart;
}

function getChartRecordsForRange(records: StepRecord[], rangeKey: StepRangeKey): StepRecord[] {
    if (rangeKey === "week" || rangeKey === "month") {
        return records;
    }

    const groupedRecords = new Map<string, { date: Date; steps: number; includesToday: boolean }>();

    records.forEach((record) => {
        const recordDate = parseDateKey(record.dateKey);
        const bucketDate = rangeKey === "threeMonths"
            ? getStartOfWeek(recordDate)
            : new Date(recordDate.getFullYear(), recordDate.getMonth(), 1);
        const bucketKey = getDateKey(bucketDate);
        const existing = groupedRecords.get(bucketKey);

        groupedRecords.set(bucketKey, {
            date: bucketDate,
            steps: (existing?.steps ?? 0) + record.steps,
            includesToday: (existing?.includesToday ?? false) || record.type === "today",
        });
    });

    return Array.from(groupedRecords.values()).map(({ date, steps, includesToday }) => ({
        day: rangeKey === "threeMonths"
            ? `Week of ${getRangeDateLabel(getDateKey(date))}`
            : date.toLocaleDateString(undefined, { month: "short" }),
        dateKey: getDateKey(date),
        steps,
        type: includesToday ? "today" : "done",
    }));
}

function getTrendTitle(range: StepRangeOption) {
    if (range.key === "threeMonths") return "Weekly trend";
    if (range.key === "year") return "Monthly trend";
    return `${range.label} trend`;
}

function getChartGoal(range: StepRangeOption, stepGoal: number) {
    if (range.key === "threeMonths") return stepGoal * 7;
    if (range.key === "year") return stepGoal * 31;
    return stepGoal;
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

async function readStepRecordsForDates(
    userId: string,
    dates: Date[],
    source: StepTrackingSource,
    goal: number
): Promise<StepRecord[]> {
    const totals = await StepTrackingService.readStepsForDates(
        userId,
        dates,
        source
    );

    return dates.map((date, index) => {
        const steps = totals[index] ?? 0;
        return {
            day: DAY_LABELS[date.getDay()],
            dateKey: getDateKey(date),
            steps,
            type: getRecordType(date, steps, goal),
        } satisfies StepRecord;
    });
}

function getDeltaText(current: number, previous: number, suffix = "") {
    if (previous <= 0) return "No yesterday data yet";
    const diff = Number((current - previous).toFixed(1));
    return `${diff >= 0 ? "+" : ""}${diff}${suffix} vs yesterday`;
}

export default function StepCounterScreen() {
    const navigation = useNavigation<NavigationProp>();
    const profileQuery = useProfileQuery();
    const { isPremiumUser, hasRevenueCatStarterAccess } = useAdEligibility();
    const userId = useAuthStore((state) => state.user?.id ?? null);
    const insets = useSafeAreaInsets();
    const subscriptionRef = useRef<{ remove: () => void } | null>(null);
    const watcherSessionRef = useRef(0);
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
    const [historySource, setHistorySource] = useState<StepTrackingSource>("unavailable");
    const [isAvailable, setIsAvailable] = useState<boolean | null>(null);
    const [permissionGranted, setPermissionGranted] = useState(false);
    const [isRequestingStepAccess, setRequestingStepAccess] = useState(false);
    const devStepsAllowed = useDevPermissionGranted("steps");
    const [healthConnectStatus, setHealthConnectStatus] = useState<HealthConnectStatus>("unknown");
    const [isLoading, setIsLoading] = useState(true);
    const [isRangeLoading, setIsRangeLoading] = useState(false);
    const [isStepTimeframePickerOpen, setIsStepTimeframePickerOpen] = useState(false);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [statusMessage, setStatusMessage] = useState<string | null>(null);
    const canUsePremiumRanges = isPremiumUser;
    const canUseStarterRanges = isPremiumUser || hasRevenueCatStarterAccess;
    const rangeAccessRef = useRef({
        starter: canUseStarterRanges,
        premium: canUsePremiumRanges,
    });
    rangeAccessRef.current = {
        starter: canUseStarterRanges,
        premium: canUsePremiumRanges,
    };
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
        source: StepTrackingSource,
        goal: number,
    ) => {
        if (!userId) {
            return;
        }

        const range = getStepRangeOption(rangeKey);
        const access = rangeAccessRef.current;
        if (!canUseStepRange(range, access.starter, access.premium)) {
            return;
        }
        setIsRangeLoading(true);

        try {
            const records = await readStepRecordsForDates(
                userId,
                getRecentDates(range.days),
                source,
                goal
            );
            const latestAccess = rangeAccessRef.current;
            if (
                !canUseStepRange(
                    range,
                    latestAccess.starter,
                    latestAccess.premium
                )
            ) {
                return;
            }
            setRangeData(records);

            if (rangeKey === "week") {
                setWeekData(records);
            }
        } catch (error) {
            setStatusMessage("Unable to load walking records right now.");
        } finally {
            setIsRangeLoading(false);
        }
    }, [userId]);

    const refreshStepData = useCallback(async (
        showLoading = true,
        goal = stepGoalRef.current,
        allowPermissionRequest = true,
    ): Promise<StepTrackingSource> => {
        if (showLoading) setIsLoading(true);

        try {
            if (!userId) {
                setIsAvailable(false);
                setPermissionGranted(false);
                setHistorySource("unavailable");
                setStatusMessage("Sign in to keep step history separate and secure.");
                return "unavailable";
            }

            const snapshot = await StepTrackingService.refresh(userId, {
                requestActivityPermission: allowPermissionRequest,
            });
            const nextHealthConnectStatus: HealthConnectStatus =
                snapshot.healthConnectStatus === "not_applicable"
                    ? "unknown"
                    : snapshot.healthConnectStatus;
            const recentDates = getRecentDates(7);
            const records = await readStepRecordsForDates(
                userId,
                recentDates,
                snapshot.source,
                goal
            );
            const normalizedRecords = records.map((record) =>
                record.dateKey === snapshot.dateKey
                    ? {
                        ...record,
                        steps: snapshot.steps,
                        type: getRecordType(
                            new Date(),
                            snapshot.steps,
                            goal
                        ),
                    }
                    : record
            );

            setIsAvailable(snapshot.source !== "unavailable");
            setPermissionGranted(snapshot.activityPermissionGranted);
            setHealthConnectStatus(nextHealthConnectStatus);
            setHistorySource(snapshot.source);
            setTodaySteps(snapshot.steps);
            setWeekData(normalizedRecords);
            if (selectedRangeKey === "week") {
                setRangeData(normalizedRecords);
            } else {
                void loadRangeData(selectedRangeKey, snapshot.source, goal);
            }

            if (snapshot.source === "health_connect") {
                setStatusMessage(null);
            } else if (snapshot.source === "recording_api" || snapshot.source === "phone_sensor_foreground") {
                setStatusMessage(null);
            } else if (!snapshot.activityPermissionGranted) {
                setStatusMessage("Allow the physical activity permission to track your steps.");
            } else if (nextHealthConnectStatus === "denied") {
                setStatusMessage("Allow Health Connect step access to sync your step history.");
            } else {
                setStatusMessage("Step tracking is not available on this device.");
            }
            return snapshot.source;
        } catch (error) {
            setStatusMessage("Unable to sync steps right now. Pull down to try again.");
            setHistorySource("unavailable");
            return "unavailable";
        } finally {
            setIsLoading(false);
        }
    }, [loadRangeData, selectedRangeKey, userId]);

    const startLiveStepWatcher = useCallback(async (
        source: StepTrackingSource,
        shouldStart: () => boolean = () => true
    ) => {
        stopLiveStepWatcher();
        if (!shouldStart() || !userId) return;

        const sessionId = watcherSessionRef.current;

        try {
            const subscription = await StepTrackingService.startForegroundTracking(
                userId,
                source,
                (snapshot) => {
                    if (
                        !shouldStart()
                        || sessionId !== watcherSessionRef.current
                    ) {
                        return;
                    }

                    const nextSteps = snapshot.steps;
                    const todayKey = snapshot.dateKey;

                    setTodaySteps(nextSteps);
                    setWeekData((currentRecords) => currentRecords.map((record) => {
                        if (record.dateKey !== todayKey) return record;
                        return {
                            ...record,
                            steps: nextSteps,
                            type: getRecordType(
                                new Date(),
                                nextSteps,
                                stepGoalRef.current
                            ),
                        };
                    }));
                    setRangeData((currentRecords) => currentRecords.map((record) => {
                        if (record.dateKey !== todayKey) return record;
                        return {
                            ...record,
                            steps: nextSteps,
                            type: getRecordType(
                                new Date(),
                                nextSteps,
                                stepGoalRef.current
                            ),
                        };
                    }));
                }
            );

            if (!shouldStart() || sessionId !== watcherSessionRef.current) {
                subscription.remove();
                return;
            }

            subscriptionRef.current = subscription;
        } catch (error) {
        }
    }, [stopLiveStepWatcher, userId]);

    useFocusEffect(
        useCallback(() => {
            let isMounted = true;
            const shouldStart = () => isMounted;

            async function bootstrapStepCounter() {
                const loadedGoal = await loadStepGoal();
                if (!shouldStart()) return;
                const source = await refreshStepData(true, loadedGoal);
                if (!shouldStart()) return;
                await startLiveStepWatcher(source, shouldStart);
            }

            void bootstrapStepCounter();

            return () => {
                isMounted = false;
                stopLiveStepWatcher();
            };
        }, [loadStepGoal, refreshStepData, startLiveStepWatcher])
    );

    useEffect(() => {
        if (!userId) {
            setSelectedDateSteps(0);
            setSelectedPreviousDateSteps(0);
            return;
        }

        let isMounted = true;
        const previousDate = addDays(selectedDate, -1);

        void StepTrackingService.readStepsForDates(
            userId,
            [selectedDate, previousDate],
            historySource
        ).then(([steps = 0, previousSteps = 0]) => {
            if (!isMounted) {
                return;
            }

            setSelectedDateSteps(steps);
            setSelectedPreviousDateSteps(previousSteps);
        });

        return () => {
            isMounted = false;
        };
    }, [historySource, selectedDate, selectedDateKey, userId]);

    useEffect(() => {
        if (!isCalendarVisible || !userId) {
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

        void StepTrackingService.readStepsForDates(
            userId,
            monthDates,
            historySource
        ).then((totals) => {
            if (!isMounted) {
                return;
            }

            setCalendarStepDateKeys(
                monthDates
                    .filter((_date, index) => (totals[index] ?? 0) > 0)
                    .map(getDateKey)
            );
        });

        return () => {
            isMounted = false;
        };
    }, [historySource, isCalendarVisible, userId, visibleCalendarMonth]);

    // No modal here. The status banner above the ring already explains why
    // steps are missing and carries "Allow Health Connect Steps", so a dialog
    // on top of it asked the same question twice and covered the screen the
    // answer applies to.
    const handleHealthConnectPermissionRequest = useCallback(async () => {
        setStatusMessage("Opening Health Connect permission...");

        try {
            const granted = await requestStepReadPermission();
            setHealthConnectStatus(granted ? "granted" : "denied");

            if (granted) {
                setStatusMessage("Health Connect steps access enabled.");
                stopLiveStepWatcher();
                const source = await refreshStepData(
                    false,
                    stepGoalRef.current,
                    false
                );
                await startLiveStepWatcher(source);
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
            const source = await refreshStepData(
                false,
                stepGoalRef.current,
                false
            );
            await startLiveStepWatcher(source);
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
        const source = await refreshStepData(false, normalizedGoal);
        await startLiveStepWatcher(source);
    }, [goalDraft, refreshStepData, startLiveStepWatcher, stopLiveStepWatcher]);

    const handleRangePress = useCallback((range: StepRangeOption) => {
        const isLocked = !canUseStepRange(
            range,
            canUseStarterRanges,
            canUsePremiumRanges
        );
        if (isLocked) {
            setStatusMessage(
                range.minimumTier === "starter"
                    ? "Starter Pack unlocks 30-day walking records."
                    : "Premium unlocks 3-month and yearly walking records."
            );
            return;
        }

        setSelectedRangeKey(range.key);
        void loadRangeData(range.key, historySource, stepGoalRef.current);
    }, [canUsePremiumRanges, canUseStarterRanges, historySource, loadRangeData]);

    useEffect(() => {
        const selectedRange = getStepRangeOption(selectedRangeKey);
        if (
            canUseStepRange(
                selectedRange,
                canUseStarterRanges,
                canUsePremiumRanges
            )
        ) {
            return;
        }

        setSelectedRangeKey("week");
        setRangeData(weekData);
        setStatusMessage("Your paid walking-history access has ended.");
    }, [
        canUsePremiumRanges,
        canUseStarterRanges,
        selectedRangeKey,
        weekData,
    ]);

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

                {/* devStepsAllowed is the Expo Go test override and is always
                    false in a real build, so it can never hide a genuine
                    permission problem from a user. */}
                {statusMessage && !devStepsAllowed && (
                    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, padding: spacing.md, marginBottom: spacing.lg, borderRadius: radii.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}>
                        <Ionicons name="information-circle" size={18} color={colors.accent} style={{ marginTop: 1 }} />
                        <View style={{ flex: 1 }}>
                            <Text style={{ color: colors.textSecondary, fontFamily: fonts.body, fontSize: 12, lineHeight: 18 }}>
                                {statusMessage}
                            </Text>
                            {Platform.OS === "android" &&
                                (healthConnectStatus === "denied" || healthConnectStatus === "unavailable") ? (                                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md, marginTop: spacing.xs }}>
                                    <TouchableOpacity
                                        accessibilityRole="button"
                                        disabled={isRequestingStepAccess}
                                        hitSlop={8}
                                        onPress={() => {
                                            // Expo Go cannot open the real
                                            // prompt, so the stand-in dialog
                                            // takes its place here too.
                                            if (isExpoGo) {
                                                promptDevPermission("steps");
                                                return;
                                            }
                                            setRequestingStepAccess(true);
                                            void handleHealthConnectPermissionRequest().finally(
                                                () => setRequestingStepAccess(false)
                                            );
                                        }}
                                    >
                                        <Text style={{ color: colors.accent, fontFamily: fonts.labelStrong, fontSize: 12, opacity: isRequestingStepAccess ? 0.6 : 1 }}>
                                            {isRequestingStepAccess
                                                ? "Opening Health Connect..."
                                                : "Allow Health Connect Steps"}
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
                        <View style={{ flex: 1 }}>
                            <Text style={styles.walkingRecordsTitle}>Walking records</Text>
                            <Text style={styles.walkingRecordsSubtitle}>
                                Steps graph with calories and distance
                            </Text>
                        </View>
                        <TouchableOpacity
                            accessibilityRole="button"
                            activeOpacity={0.84}
                            style={{
                                flexDirection: "row",
                                alignItems: "center",
                                backgroundColor: colors.surface,
                                borderWidth: 1,
                                borderColor: colors.border,
                                paddingVertical: 6,
                                paddingHorizontal: 12,
                                borderRadius: 9999,
                                gap: 6,
                            }}
                            onPress={() => setIsStepTimeframePickerOpen(true)}
                        >
                            <Text style={{ color: colors.text, fontSize: 13, fontWeight: "600" }}>
                                {getStepRangeOption(selectedRangeKey).label}
                            </Text>
                            <Ionicons name="chevron-down" size={14} color={colors.textSecondary} />
                        </TouchableOpacity>
                    </View>

                    <WalkingRecordGraph
                        records={chartRecords}
                        range={selectedRange}
                        stepGoal={stepGoal}
                        isLoading={isRangeLoading && chartRecords.length === 0}
                    />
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
            <SequencedBottomSheetModal
                visible={isStepTimeframePickerOpen}
                onClose={() => setIsStepTimeframePickerOpen(false)}
                sheetStyle={{
                    padding: 24,
                    paddingTop: 12,
                    paddingBottom: Math.max(insets.bottom + 24, 24),
                    alignItems: "center",
                }}
            >
                {() => (
                    <>
                        <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 20 }} />
                        <Text style={{ fontFamily: fonts.heading, fontSize: 18, color: colors.text, marginBottom: 16 }}>Select timeframe</Text>
                        <ScrollView
                            style={{ width: "100%", maxHeight: 300 }}
                            contentContainerStyle={{ gap: 8 }}
                            showsVerticalScrollIndicator={false}
                            bounces={false}
                        >
                            {STEP_RANGE_OPTIONS.map((range) => {
                                const isSelected = range.key === selectedRangeKey;
                                const isLocked = !canUseStepRange(
                                    range,
                                    canUseStarterRanges,
                                    canUsePremiumRanges
                                );

                                return (
                                    <TouchableOpacity
                                        key={range.key}
                                        accessibilityRole="button"
                                        activeOpacity={0.82}
                                        style={[
                                            {
                                                flexDirection: "row",
                                                alignItems: "center",
                                                justifyContent: "space-between",
                                                padding: 16,
                                                borderRadius: radii.large,
                                                backgroundColor: colors.surface,
                                            },
                                            isSelected && { backgroundColor: `${colors.accent}15` },
                                            isLocked && { opacity: 0.6 },
                                        ]}
                                        onPress={() => {
                                            setIsStepTimeframePickerOpen(false);
                                            handleRangePress(range);
                                        }}
                                    >
                                        <Text
                                            style={[
                                                { fontSize: 16, color: colors.textSecondary, fontWeight: "500" },
                                                isSelected && { color: colors.accent, fontWeight: "700" },
                                            ]}
                                        >
                                            {range.label}
                                        </Text>
                                        <View style={{ flexDirection: "row", alignItems: "center" }}>
                                            {isLocked ? (
                                                <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: `${colors.warning}20`, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 9999, gap: 4 }}>
                                                    <Ionicons name="lock-closed-outline" size={12} color={colors.warning} />
                                                    <Text style={{ fontSize: 11, color: colors.warning, fontWeight: "700", textTransform: "uppercase" }}>
                                                        {range.minimumTier === "starter" ? "Starter" : "Premium"}
                                                    </Text>
                                                </View>
                                            ) : isSelected ? (
                                                <Ionicons name="checkmark-circle" size={22} color={colors.accent} />
                                            ) : null}
                                        </View>
                                    </TouchableOpacity>
                                );
                            })}
                        </ScrollView>
                    </>
                )}
            </SequencedBottomSheetModal>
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
    const chartRecords = getChartRecordsForRange(records, range.key);
    const totalSteps = records.reduce((sum, record) => sum + record.steps, 0);
    const totalCalories = records.reduce((sum, record) => sum + estimateCalories(record.steps), 0);
    const totalDistance = records.reduce((sum, record) => sum + record.steps * 0.0007, 0);
    const averageSteps = records.length > 0 ? Math.round(totalSteps / records.length) : 0;
    const maxRecordSteps = Math.max(...chartRecords.map((record) => record.steps), 0);
    const chartMaxSteps = getChartMaxSteps(maxRecordSteps);
    const usableWidth = CHART_WIDTH - CHART_LEFT_PADDING - CHART_RIGHT_PADDING;
    const usableHeight = CHART_HEIGHT - CHART_VERTICAL_PADDING * 2;
    const chartPoints = chartRecords.map((record, index) => {
        const x = chartRecords.length === 1
            ? CHART_LEFT_PADDING + usableWidth / 2
            : CHART_LEFT_PADDING + (index / Math.max(chartRecords.length - 1, 1)) * usableWidth;
        const y = CHART_VERTICAL_PADDING + (1 - record.steps / chartMaxSteps) * usableHeight;
        return { x, y };
    });
    const points = chartPoints.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
    // Closes the step line down to the baseline (0 steps) and back, so the
    // completed area under it can be filled rather than just the stroke.
    const baselineY = CHART_VERTICAL_PADDING + usableHeight;
    const areaPath = chartPoints.length > 0
        ? [
            `M ${chartPoints[0]!.x},${baselineY}`,
            ...chartPoints.map(({ x, y }) => `L ${x},${y}`),
            `L ${chartPoints[chartPoints.length - 1]!.x},${baselineY}`,
            "Z",
        ].join(" ")
        : "";
    const chartGoal = getChartGoal(range, stepGoal);
    const goalY = CHART_VERTICAL_PADDING + (1 - Math.min(chartGoal / chartMaxSteps, 1)) * usableHeight;
    const rangeDays = Math.max(records.length, range.days, 1);
    const calorieTarget = estimateCalories(stepGoal * rangeDays);
    const distanceTarget = stepGoal * 0.0007 * rangeDays;

    return (
        <View style={styles.recordGraphWrap}>
            <View style={styles.recordGraphHeader}>
                <View style={styles.recordGraphCopy}>
                    <Text style={styles.recordGraphTitle}>{getTrendTitle(range)}</Text>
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
                        <Defs>
                            <LinearGradient id="stepsAreaGradient" x1="0" y1="0" x2="0" y2="1">
                                <Stop offset="0" stopColor={colors.accent} stopOpacity={0.32} />
                                <Stop offset="1" stopColor={colors.accent} stopOpacity={0.02} />
                            </LinearGradient>
                        </Defs>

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
                        {areaPath ? (
                            <Path d={areaPath} fill="url(#stepsAreaGradient)" stroke="none" />
                        ) : null}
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
                                key={`${chartRecords[index]?.dateKey ?? "point"}-${index}`}
                                cx={point.x}
                                cy={point.y}
                                r="4"
                                fill={colors.card}
                                stroke={chartRecords[index]?.type === "today" ? colors.warning : colors.accent}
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
