import React, { useCallback, useRef, useState } from "react";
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
import { Svg, Circle } from "react-native-svg";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Pedometer } from "expo-sensors";

import { styles } from "../../styling/Page/stepsStyles";
import { colors, fonts, radii, spacing } from "../../styling/theme";
import { RootStackParamList } from "../../types/types";
import {
    hasStepReadPermission,
    isHealthConnectAvailable,
    openHealthConnectApp,
    readStepsBetween,
    requestStepReadPermission,
} from "../../services/health/healthConnectSteps";

type NavigationProp = NativeStackNavigationProp<RootStackParamList, "StepCounterScreen">;
type WeekStepRecord = { day: string; dateKey: string; steps: number; type: "done" | "low" | "today" };
type MonthOption = { key: string; label: string; month: number; year: number };
// Where a day's step total is read from. iOS reads CoreMotion history on open;
// Android reads Health Connect so steps counted while the app was closed appear.
type StepHistorySource = "ios-pedometer" | "android-health-connect" | "stored";
type HealthConnectStatus = "unknown" | "unavailable" | "denied" | "granted";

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
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function getStepStorageKey(date: Date) {
    return `${STEP_HISTORY_STORAGE_PREFIX}${getDateKey(date)}`;
}

function formatNumber(value: number) {
    return Math.max(0, Math.round(value)).toLocaleString("en-IN");
}

function getRecordType(date: Date, steps: number, goal: number): WeekStepRecord["type"] {
    if (isSameLocalDay(date, new Date())) return "today";
    return steps >= goal ? "done" : "low";
}

function estimateCalories(steps: number) {
    return Math.round(steps * 0.045);
}

function estimateDistanceKm(steps: number) {
    return Number((steps * 0.0007).toFixed(1));
}

function getLastSevenDates() {
    const today = startOfLocalDay(new Date());
    return Array.from({ length: 7 }, (_item, index) => addDays(today, index - 6));
}

function getRecentMonthOptions() {
    const today = new Date();

    return Array.from({ length: 7 }, (_item, index) => {
        const date = new Date(today.getFullYear(), today.getMonth() - 6 + index, 1);

        return {
            key: `${date.getFullYear()}-${date.getMonth()}`,
            label: date.toLocaleDateString(undefined, { month: "short" }),
            month: date.getMonth(),
            year: date.getFullYear(),
        } satisfies MonthOption;
    });
}

function parseDateKey(dateKey: string) {
    const [year, month, day] = dateKey.split("-").map(Number);
    return new Date(year, month - 1, day);
}

function getOrdinalDay(day: number) {
    const remainder = day % 100;
    if (remainder >= 11 && remainder <= 13) return `${day}th`;

    if (day % 10 === 1) return `${day}st`;
    if (day % 10 === 2) return `${day}nd`;
    if (day % 10 === 3) return `${day}rd`;
    return `${day}th`;
}

function getEstimatedPaceSplit(steps: number, day: number) {
    if (steps <= 0) {
        return { slowSteps: 0, briskSteps: 0, slowPercent: 0, briskPercent: 0 };
    }

    const briskPercent = Math.min(82, 58 + ((steps + day * 7) % 23));
    const slowPercent = 100 - briskPercent;
    const slowSteps = Math.round((steps * slowPercent) / 100);

    return {
        slowSteps,
        briskSteps: steps - slowSteps,
        slowPercent,
        briskPercent,
    };
}

async function readStoredStepsForDay(date: Date) {
    const storedValue = await AsyncStorage.getItem(getStepStorageKey(date));
    if (storedValue === null) return 0;

    const parsedValue = Number(storedValue);
    return Number.isFinite(parsedValue) ? Math.max(0, Math.round(parsedValue)) : 0;
}

function getDayBounds(date: Date) {
    const start = startOfLocalDay(date);
    const end = isSameLocalDay(date, new Date()) ? new Date() : addDays(start, 1);
    return { start, end };
}

async function readStepsForDay(date: Date, source: StepHistorySource): Promise<number> {
    if (source === "ios-pedometer") {
        try {
            const { start, end } = getDayBounds(date);
            const result = await Pedometer.getStepCountAsync(start, end);
            const steps = Math.max(0, Math.round(result.steps ?? 0));
            await AsyncStorage.setItem(getStepStorageKey(date), String(steps));
            return steps;
        } catch (error) {
            console.warn("Unable to read step history:", error);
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

function getDeltaText(current: number, previous: number, suffix = "") {
    if (previous <= 0) return "No yesterday data yet";
    const diff = Number((current - previous).toFixed(1));
    return `${diff >= 0 ? "+" : ""}${diff}${suffix} vs yesterday`;
}

export default function StepCounterScreen() {
    const navigation = useNavigation<NavigationProp>();
    const subscriptionRef = useRef<{ remove: () => void } | null>(null);
    const baseStepsRef = useRef(0);
    const stepGoalRef = useRef(DEFAULT_STEP_GOAL);
    // Health Connect opens a full-screen permission sheet, so only auto-request
    // it once per session; the status card lets the user retry deliberately.
    const hasRequestedHealthConnectRef = useRef(false);

    const [stepGoal, setStepGoal] = useState(DEFAULT_STEP_GOAL);
    const [goalDraft, setGoalDraft] = useState(String(DEFAULT_STEP_GOAL));
    const [todaySteps, setTodaySteps] = useState(0);
    const [weekData, setWeekData] = useState<WeekStepRecord[]>([]);
    const [isAvailable, setIsAvailable] = useState<boolean | null>(null);
    const [permissionGranted, setPermissionGranted] = useState(false);
    const [healthConnectStatus, setHealthConnectStatus] = useState<HealthConnectStatus>("unknown");
    const [isLoading, setIsLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [statusMessage, setStatusMessage] = useState<string | null>(null);
    const monthOptions = getRecentMonthOptions();
    const [selectedMonthKey, setSelectedMonthKey] = useState(
        monthOptions[monthOptions.length - 1].key
    );

    const loadStepGoal = useCallback(async () => {
        const storedGoal = await AsyncStorage.getItem(STEP_GOAL_STORAGE_KEY);
        const parsedGoal = storedGoal === null ? NaN : Number(storedGoal);
        const nextGoal = Number.isFinite(parsedGoal)
            ? Math.min(MAX_STEP_GOAL, Math.max(MIN_STEP_GOAL, Math.round(parsedGoal)))
            : DEFAULT_STEP_GOAL;

        stepGoalRef.current = nextGoal;
        setStepGoal(nextGoal);
        setGoalDraft(String(nextGoal));
        return nextGoal;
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
                    let granted = await hasStepReadPermission();
                    if (!granted && allowPermissionRequest && !hasRequestedHealthConnectRef.current) {
                        hasRequestedHealthConnectRef.current = true;
                        granted = await requestStepReadPermission();
                    }
                    nextHealthConnectStatus = granted ? "granted" : "denied";
                    if (granted) source = "android-health-connect";
                }
            }

            setHealthConnectStatus(nextHealthConnectStatus);

            const records = await Promise.all(
                getLastSevenDates().map(async (date) => {
                    const steps = await readStepsForDay(date, source);
                    return {
                        day: DAY_LABELS[date.getDay()],
                        dateKey: getDateKey(date),
                        steps,
                        type: getRecordType(date, steps, goal),
                    } satisfies WeekStepRecord;
                })
            );

            const nextTodaySteps = records[records.length - 1]?.steps ?? 0;
            baseStepsRef.current = nextTodaySteps;
            setTodaySteps(nextTodaySteps);
            setWeekData(records);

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
                setStatusMessage("Set up Health Connect to sync steps counted while AURA is closed. Live steps still show while this screen is open.");
            } else if (nextHealthConnectStatus === "denied") {
                setStatusMessage("Allow Health Connect access to include steps counted while AURA is closed.");
            } else if (!canTrackLive) {
                setStatusMessage("Allow the physical activity permission to track your steps.");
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

    const startLiveStepWatcher = useCallback(async (shouldStart: () => boolean = () => true) => {
        subscriptionRef.current?.remove();
        subscriptionRef.current = null;
        if (!shouldStart()) return;

        try {
            const available = await Pedometer.isAvailableAsync();
            if (!shouldStart() || !available) return;

            const permission = await Pedometer.getPermissionsAsync();
            if (!shouldStart() || !permission.granted) return;

            const subscription = Pedometer.watchStepCount((result) => {
                if (!shouldStart()) return;

                const liveSteps = Math.max(0, Math.round(result.steps ?? 0));
                const nextSteps = baseStepsRef.current + liveSteps;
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

                void AsyncStorage.setItem(getStepStorageKey(new Date()), String(nextSteps));
            });

            if (!shouldStart()) {
                subscription.remove();
                return;
            }

            subscriptionRef.current = subscription;
        } catch (error) {
            console.warn("Unable to start live step watcher:", error);
        }
    }, []);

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
                subscriptionRef.current?.remove();
                subscriptionRef.current = null;
            };
        }, [loadStepGoal, refreshStepData, startLiveStepWatcher])
    );

    const handleRefresh = useCallback(async () => {
        setIsRefreshing(true);
        try {
            await refreshStepData(false, stepGoalRef.current, false);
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

        const normalizedGoal = Math.min(MAX_STEP_GOAL, Math.max(MIN_STEP_GOAL, Math.round(parsedGoal)));
        await AsyncStorage.setItem(STEP_GOAL_STORAGE_KEY, String(normalizedGoal));
        stepGoalRef.current = normalizedGoal;
        setStepGoal(normalizedGoal);
        setGoalDraft(String(normalizedGoal));
        setStatusMessage("Daily step goal updated.");
        await refreshStepData(false, normalizedGoal);
    }, [goalDraft, refreshStepData]);

    const progressPercent = Math.min(100, Math.max(0, (todaySteps / stepGoal) * 100 || 0));
    const strokeDashoffset = circumference - (circumference * progressPercent) / 100;
    const yesterdaySteps = weekData.length >= 2 ? weekData[weekData.length - 2].steps : 0;
    const caloriesBurned = estimateCalories(todaySteps);
    const distanceWalked = estimateDistanceKm(todaySteps);
    const selectedMonth = monthOptions.find((month) => month.key === selectedMonthKey)
        ?? monthOptions[monthOptions.length - 1];
    const walkingRecords = weekData
        .filter((record) => {
            const date = parseDateKey(record.dateKey);
            return date.getMonth() === selectedMonth.month && date.getFullYear() === selectedMonth.year;
        })
        .slice()
        .reverse();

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
                </View>

                {statusMessage && (
                    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, padding: spacing.md, marginBottom: spacing.lg, borderRadius: radii.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}>
                        <Ionicons name="information-circle" size={18} color={colors.accent} style={{ marginTop: 1 }} />
                        <View style={{ flex: 1 }}>
                            <Text style={{ color: colors.textSecondary, fontFamily: fonts.body, fontSize: 12, lineHeight: 18 }}>
                                {statusMessage}
                            </Text>
                            {Platform.OS === "android" &&
                                (healthConnectStatus === "denied" || healthConnectStatus === "unavailable") ? (
                                <TouchableOpacity onPress={openHealthConnectApp} hitSlop={8}>
                                    <Text style={{ color: colors.accent, fontFamily: fonts.labelStrong, fontSize: 12, marginTop: spacing.xs }}>
                                        Open Health Connect
                                    </Text>
                                </TouchableOpacity>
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
                            {isLoading ? <ActivityIndicator color={colors.accent} /> : <Text style={styles.ringSteps}>{formatNumber(todaySteps)}</Text>}
                            <Text style={styles.ringLabel}>steps today</Text>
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
                                style={{ height: 42, borderRadius: radii.input, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, color: colors.text, fontFamily: fonts.bodyStrong, backgroundColor: colors.background }}
                            />
                        </View>
                        <TouchableOpacity onPress={saveGoal} style={{ height: 42, marginTop: 18, paddingHorizontal: spacing.lg, borderRadius: radii.input, alignItems: "center", justifyContent: "center", backgroundColor: colors.accent }}>
                            <Text style={{ color: colors.onAccent, fontFamily: fonts.labelStrong, fontSize: 13 }}>Save</Text>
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
                    <StatCard icon="flame" value={formatNumber(caloriesBurned)} unit="kcal" label="Calories burned" delta={getDeltaText(caloriesBurned, estimateCalories(yesterdaySteps), "kcal")} />
                    <StatCard icon="location" value={String(distanceWalked)} unit="km" label="Distance walked" delta={getDeltaText(distanceWalked, estimateDistanceKm(yesterdaySteps), "km")} />
                </View>

                <View style={styles.walkingRecordsCard}>
                    <View style={styles.walkingRecordsHeader}>
                        <View>
                            <Text style={styles.walkingRecordsTitle}>Walking records</Text>
                            <Text style={styles.walkingRecordsSubtitle}>
                                Daily pace breakdown estimate
                            </Text>
                        </View>
                        <View style={styles.walkingRecordsIcon}>
                            <Ionicons name="footsteps-outline" size={20} color={colors.accent} />
                        </View>
                    </View>

                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.monthTabs}
                    >
                        {monthOptions.map((month) => {
                            const isActive = month.key === selectedMonthKey;

                            return (
                                <TouchableOpacity
                                    key={month.key}
                                    activeOpacity={0.78}
                                    style={[
                                        styles.monthTab,
                                        isActive && styles.monthTabActive,
                                    ]}
                                    onPress={() => setSelectedMonthKey(month.key)}
                                >
                                    <Text
                                        style={[
                                            styles.monthTabText,
                                            isActive && styles.monthTabTextActive,
                                        ]}
                                    >
                                        {month.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </ScrollView>

                    <View style={styles.recordsMonthHeader}>
                        <Text style={styles.recordsMonthLabel}>
                            {selectedMonth.month + 1}/{selectedMonth.year}
                        </Text>
                        <View style={styles.recordsMonthLine} />
                    </View>

                    {walkingRecords.length === 0 ? (
                        <View style={styles.emptyRecords}>
                            <Ionicons name="walk-outline" size={24} color={colors.textMuted} />
                            <Text style={styles.emptyRecordsText}>
                                No stored walking records for this month.
                            </Text>
                        </View>
                    ) : (
                        walkingRecords.map((record) => (
                            <WalkingRecordRow key={record.dateKey} record={record} />
                        ))
                    )}
                </View>

                <View style={styles.motiveCard}>
                    <View style={styles.motiveIcon}>
                        <MaterialCommunityIcons name="format-quote-close" size={20} color={colors.accent} />
                    </View>
                    <Text style={styles.motiveText}>
                        {Platform.OS === "ios"
                            ? (permissionGranted && isAvailable
                                ? "AURA reads your device step history when this screen opens."
                                : "Allow motion access so AURA can show your step history.")
                            : (healthConnectStatus === "granted"
                                ? "AURA syncs steps from Health Connect — including steps counted while the app is closed."
                                : "Connect Health Connect to count steps while AURA is closed. Live steps still show while this screen is open.")}
                    </Text>
                </View>
            </ScrollView>
        </SafeAreaView>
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

function WalkingRecordRow({ record }: { record: WeekStepRecord }) {
    const date = parseDateKey(record.dateKey);
    const pace = getEstimatedPaceSplit(record.steps, date.getDate());
    const distance = (record.steps * 0.00075).toFixed(2);
    const calories = estimateCalories(record.steps);

    return (
        <View style={styles.walkingRecordRow}>
            <View style={styles.recordTopRow}>
                <View style={styles.recordStepsWrap}>
                    <MaterialCommunityIcons name="walk" size={27} color={colors.textSecondary} />
                    <Text style={styles.recordSteps}>{formatNumber(record.steps)}</Text>
                    <Text style={styles.recordStepsUnit}>steps</Text>
                </View>
                <Text style={styles.recordDay}>{getOrdinalDay(date.getDate())}</Text>
            </View>

            <View style={styles.paceNumbersRow}>
                <Text style={styles.paceNumber}>
                    {formatNumber(pace.slowSteps)} · {pace.slowPercent}%
                </Text>
                <Text style={styles.paceNumber}>
                    {formatNumber(pace.briskSteps)} · {pace.briskPercent}%
                </Text>
            </View>

            <View style={styles.paceTrack}>
                <View
                    style={[
                        styles.slowPaceFill,
                        { width: `${pace.slowPercent}%` as any },
                    ]}
                />
                <View style={styles.briskPaceFill} />
            </View>

            <View style={styles.paceLabelsRow}>
                <Text style={styles.paceLabel}>Slow walking</Text>
                <Text style={styles.paceLabel}>Brisk walking</Text>
            </View>

            <View style={styles.recordMetaRow}>
                <View style={styles.recordMeta}>
                    <Ionicons name="location-outline" size={19} color={colors.textMuted} />
                    <Text style={styles.recordMetaText}>{distance} km</Text>
                </View>
                <View style={styles.recordMeta}>
                    <Ionicons name="flame-outline" size={19} color={colors.textMuted} />
                    <Text style={styles.recordMetaText}>{formatNumber(calories)} kcal</Text>
                </View>
            </View>
        </View>
    );
}
