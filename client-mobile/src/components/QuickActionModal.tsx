import { createThemedStyles } from "../styling/theme";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    Animated,
    Easing,
    Modal,
    Pressable,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import {
    Ionicons,
    MaterialCommunityIcons,
} from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getMealScanUsage } from "../api/mealScan";
import { useFoodDiaryQuery, useNutritionSummaryQuery } from "../hooks/queries/useFoodDiaryQuery";
import { useHydrationQuery } from "../hooks/queries/useHydrationQuery";
import { useWorkoutHistoryQuery } from "../hooks/queries/useWorkoutQuery";
import { useAuthStore } from "../store/authStore";
import { getLocalOnboardingPlan, LocalOnboardingPlan } from "../store/onboardingPlanStore";
import { colors, fonts, radii, spacing, type } from "../styling/theme";
import { getLocalDateKey } from "../utils/date";
import { readStoredStepsForDateKey } from "../services/health/stepHistory";

type MaterialIconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];
type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

type QuickActionModalProps = {
    visible: boolean;
    onClose: () => void;
    onOpenDiary: () => void;
    onOpenWorkout: () => void;
    onOpenHome: () => void;
    onOpenSteps: () => void;
    onOpenHydration: () => void;
    onOpenBarcodeScan: () => void;
    onOpenMealScan: () => void;
};

type PrimaryAction = {
    title: string;
    subtitle: string;
    icon: MaterialIconName;
    color: string;
    glow: string;
    action: () => void;
};

type TrackerAction = {
    title: string;
    subtitle: string;
    value: string;
    icon: IoniconName;
    color: string;
    dots?: number;
    activeDots?: number;
    action: () => void;
};

const DEFAULT_STEP_GOAL = 10000;
const STEP_GOAL_STORAGE_KEY = "aura_step_goal";

const formatNumber = (value: number) =>
    Math.max(0, Math.round(value)).toLocaleString("en-IN");

const formatLiters = (milliliters: number) => {
    const liters = Math.max(0, milliliters) / 1000;
    return `${liters % 1 === 0 ? liters.toFixed(0) : liters.toFixed(1)} L`;
};

const formatScanCount = (count: number) =>
    `${count} scan${count === 1 ? "" : "s"} left`;

const getSessionDateKey = (startedAt: string, finishedAt: string | null) =>
    getLocalDateKey(new Date(finishedAt ?? startedAt));

export default function QuickActionModal({
    visible,
    onClose,
    onOpenDiary,
    onOpenWorkout,
    onOpenHome,
    onOpenSteps,
    onOpenHydration,
    onOpenBarcodeScan,
    onOpenMealScan,
}: QuickActionModalProps) {
    const insets = useSafeAreaInsets();
    const token = useAuthStore((state) => state.accessToken);
    const todayDate = getLocalDateKey();
    const foodDiaryQuery = useFoodDiaryQuery(todayDate);
    const nutritionSummaryQuery = useNutritionSummaryQuery(todayDate);
    const hydrationQuery = useHydrationQuery();
    const workoutHistoryQuery = useWorkoutHistoryQuery(Boolean(token));
    const mealScanUsageQuery = useQuery({
        queryKey: ["meal-scan", "usage", todayDate],
        enabled: Boolean(token),
        queryFn: () => {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return getMealScanUsage(token);
        },
    });
    const { refetch: refetchFoodDiary } = foodDiaryQuery;
    const { refetch: refetchNutritionSummary } = nutritionSummaryQuery;
    const { refetch: refetchHydration } = hydrationQuery;
    const { refetch: refetchWorkoutHistory } = workoutHistoryQuery;
    const { refetch: refetchMealScanUsage } = mealScanUsageQuery;
    const [isClosing, setIsClosing] = useState(false);
    const [todaySteps, setTodaySteps] = useState(0);
    const [stepGoal, setStepGoal] = useState(DEFAULT_STEP_GOAL);
    const [localPlan, setLocalPlan] = useState<LocalOnboardingPlan | null>(null);
    const backdropOpacity = useRef(new Animated.Value(0)).current;
    const sheetTranslateY = useRef(new Animated.Value(280)).current;

    const refreshStepSnapshot = useCallback(async () => {
        const [storedSteps, storedGoal, plan] = await Promise.all([
            readStoredStepsForDateKey(todayDate),
            AsyncStorage.getItem(STEP_GOAL_STORAGE_KEY),
            getLocalOnboardingPlan(),
        ]);
        const parsedGoal = Number(storedGoal);
        const fallbackStepGoal = plan?.stepGoal ?? DEFAULT_STEP_GOAL;

        setTodaySteps(storedSteps);
        setStepGoal(
            Number.isFinite(parsedGoal) && parsedGoal > 0
                ? Math.round(parsedGoal)
                : fallbackStepGoal
        );
    }, [todayDate]);

    useEffect(() => {
        let isMounted = true;

        void getLocalOnboardingPlan().then((plan) => {
            if (isMounted) {
                setLocalPlan(plan);
            }
        });

        return () => {
            isMounted = false;
        };
    }, []);

    useEffect(() => {
        if (!visible) {
            setIsClosing(false);
            return;
        }

        setIsClosing(false);
        backdropOpacity.setValue(0);
        sheetTranslateY.setValue(280);

        Animated.parallel([
            Animated.timing(backdropOpacity, {
                toValue: 1,
                duration: 190,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }),
            Animated.timing(sheetTranslateY, {
                toValue: 0,
                duration: 260,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }),
        ]).start();
    }, [backdropOpacity, sheetTranslateY, visible]);

    useEffect(() => {
        if (!visible) return;

        void refetchHydration();
        void refetchFoodDiary();
        void refetchNutritionSummary();
        void refetchWorkoutHistory();
        void refetchMealScanUsage();

        const interval = setInterval(() => {
            void refetchHydration();
            void refetchFoodDiary();
            void refetchNutritionSummary();
            void refetchWorkoutHistory();
            void refetchMealScanUsage();
        }, 15_000);

        return () => clearInterval(interval);
    }, [
        refetchFoodDiary,
        refetchHydration,
        refetchMealScanUsage,
        refetchNutritionSummary,
        refetchWorkoutHistory,
        visible,
    ]);

    useEffect(() => {
        if (!visible) return;

        void refreshStepSnapshot();
        const interval = setInterval(() => {
            void refreshStepSnapshot();
        }, 3_000);

        return () => clearInterval(interval);
    }, [refreshStepSnapshot, visible]);

    const closeSheet = (afterClose?: () => void) => {
        if (isClosing) return;

        setIsClosing(true);

        Animated.parallel([
            Animated.timing(backdropOpacity, {
                toValue: 0,
                duration: 170,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: true,
            }),
            Animated.timing(sheetTranslateY, {
                toValue: 280,
                duration: 220,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: true,
            }),
        ]).start(() => {
            onClose();
            afterClose?.();
        });
    };

    const runAction = (action: () => void) => {
        closeSheet(action);
    };

    const mealsToday = foodDiaryQuery.data?.meals ?? [];
    const nutritionSummary = nutritionSummaryQuery.data;
    const hydration = hydrationQuery.data?.hydration;
    const mealScanUsage = mealScanUsageQuery.data?.data;
    const sessionsToday = useMemo(
        () =>
            (workoutHistoryQuery.data?.sessions ?? []).filter(
                (session) =>
                    getSessionDateKey(session.startedAt, session.finishedAt) === todayDate
            ),
        [todayDate, workoutHistoryQuery.data?.sessions]
    );
    const workoutMinutesToday = sessionsToday.reduce(
        (sum, session) => sum + Math.max(0, session.durationMinutes),
        0
    );
    const workoutCaloriesToday = sessionsToday.reduce(
        (sum, session) => sum + Math.max(0, session.caloriesBurned),
        0
    );
    const consumedCalories = nutritionSummary?.caloriesConsumed ?? 0;
    const calorieGoal = nutritionSummary?.calorieGoal ?? 0;
    const remainingCalories = Math.max(0, calorieGoal - consumedCalories);
    const caloriesLeftText = calorieGoal > 0
        ? `${formatNumber(remainingCalories)} kcal left`
        : "Calories left";
    const mealScanLeftText = mealScanUsage
        ? formatScanCount(mealScanUsage.remaining)
        : "Scans left";
    const hydrationGoal = hydration?.goalMl ?? localPlan?.hydrationGoalMl ?? 2500;
    const hydrationIntake = hydration?.intakeMl ?? 0;
    const hydrationDots = 8;
    const hydrationActiveDots = Math.max(
        0,
        Math.min(
            hydrationDots,
            Math.round((hydrationIntake / Math.max(1, hydrationGoal)) * hydrationDots)
        )
    );
    const stepProgressPercent = Math.min(
        100,
        Math.round((todaySteps / Math.max(1, stepGoal)) * 100)
    );

    const primaryActions: PrimaryAction[] = [
        {
            title: "Log Food",
            subtitle: mealsToday.length > 0
                ? `${mealsToday.length} meals | ${formatNumber(consumedCalories)} kcal today`
                : "No meals logged today",
            icon: "silverware-fork-knife",
            color: colors.accent,
            glow: colors.accentSoft,
            action: onOpenDiary,
        },
        {
            title: "Barcode Scan",
            subtitle: calorieGoal > 0
                ? `${caloriesLeftText} today`
                : "Scan packaged food fast",
            icon: "qrcode-scan",
            color: colors.accent,
            glow: colors.accentSoft,
            action: onOpenBarcodeScan,
        },
        {
            title: "Workout",
            subtitle: "Open your split screen",
            icon: "dumbbell",
            color: colors.accent,
            glow: colors.accentSoft,
            action: onOpenWorkout,
        },
        {
            title: "Meal Scan",
            subtitle: calorieGoal > 0
                ? `${mealScanLeftText} | ${caloriesLeftText}`
                : `${mealScanLeftText} today`,
            icon: "camera-outline",
            color: colors.accent,
            glow: colors.accentSoft,
            action: onOpenMealScan,
        },
    ];

    const trackerActions: TrackerAction[] = [
        {
            title: "Water",
            subtitle: "Hydration",
            value: `${formatLiters(hydrationIntake)} / ${formatLiters(hydrationGoal)}`,
            icon: "water",
            color: colors.accent,
            dots: hydrationDots,
            activeDots: hydrationActiveDots,
            action: onOpenHydration,
        },
        {
            title: "Steps",
            subtitle: `${stepProgressPercent}% of goal`,
            value: `${formatNumber(todaySteps)} / ${formatNumber(stepGoal)}`,
            icon: "footsteps",
            color: colors.accent,
            action: onOpenSteps,
        },
        {
            title: "Exercise",
            subtitle: sessionsToday.length > 0
                ? `${workoutMinutesToday} min | ${workoutCaloriesToday} kcal`
                : "Start your workout",
            value: sessionsToday.length > 0
                ? `${sessionsToday.length} done today`
                : "Burn Some Calories",
            icon: "flame",
            color: colors.accent,
            action: onOpenWorkout,
        },
    ];

    return (
        <Modal
            visible={visible}
            transparent
            animationType="none"
            onRequestClose={() => closeSheet()}
        >
            <Animated.View
                style={[
                    styles.modalRoot,
                    { paddingBottom: Math.max(insets.bottom + 88, 104) },
                    { opacity: backdropOpacity },
                ]}
            >
                <Pressable style={StyleSheet.absoluteFill} onPress={() => closeSheet()} />

                <Animated.View
                    style={[
                        styles.sheet,
                        { transform: [{ translateY: sheetTranslateY }] },
                    ]}
                >
                    <View style={styles.actionGrid}>
                        {primaryActions.map((item) => (
                            <TouchableOpacity
                                key={item.title}
                                activeOpacity={0.86}
                                style={styles.primaryCard}
                                onPress={() => runAction(item.action)}
                            >
                                <View style={[styles.primaryIcon, { backgroundColor: item.glow }]}>
                                    <MaterialCommunityIcons name={item.icon} size={22} color={item.color} />
                                </View>

                                <View style={styles.primaryCopy}>
                                    <Text style={styles.primaryTitle}>{item.title}</Text>
                                    <Text style={styles.primarySubtitle}>{item.subtitle}</Text>
                                </View>
                            </TouchableOpacity>
                        ))}
                    </View>

                    <View style={styles.trackerCard}>
                        {trackerActions.map((item, index) => (
                            <TouchableOpacity
                                key={item.title}
                                activeOpacity={0.86}
                                style={[
                                    styles.trackerRow,
                                    index === trackerActions.length - 1 && styles.lastTrackerRow,
                                ]}
                                onPress={() => runAction(item.action)}
                            >
                                <View style={styles.trackerLeft}>
                                    <Ionicons name={item.icon} size={19} color={item.color} />
                                    <View>
                                        <Text style={styles.trackerTitle}>{item.title}</Text>
                                        <Text style={styles.trackerSubtitle}>{item.subtitle}</Text>
                                    </View>
                                </View>

                                <View style={styles.trackerRight}>
                                    {item.dots ? (
                                        <View style={styles.dotRow}>
                                            {Array.from({ length: item.dots }).map((_, dotIndex) => (
                                                <View
                                                    key={`${item.title}-${dotIndex}`}
                                                    style={[
                                                        styles.dot,
                                                        dotIndex < (item.activeDots ?? 0) && {
                                                            backgroundColor: item.color,
                                                            borderColor: item.color,
                                                        },
                                                    ]}
                                                />
                                            ))}
                                        </View>
                                    ) : (
                                        <Text style={[styles.trackerValue, { color: item.color }]}>
                                            {item.value}
                                        </Text>
                                    )}

                                    <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
                                </View>
                            </TouchableOpacity>
                        ))}
                    </View>

                </Animated.View>
            </Animated.View>
        </Modal>
    );
}

const styles = createThemedStyles((colors) => ({
    modalRoot: {
        flex: 1,
        justifyContent: "flex-end",
        paddingHorizontal: spacing.md,
        paddingBottom: 100,
        backgroundColor: colors.overlay,
    },

    sheet: {
        width: "100%",
        padding: spacing.md,
        borderRadius: radii.large,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        gap: spacing.sm,
    },

    actionGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: spacing.sm,
    },

    primaryCard: {
        width: "48.3%",
        minHeight: 100,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.elevated,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.md,
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
    },

    primaryIcon: {
        width: 46,
        height: 46,
        borderRadius: 23,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: colors.border,
    },

    primaryCopy: {
        width: "100%",
        minWidth: 0,
        alignItems: "center",
        justifyContent: "center",
    },

    primaryTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 14,
        lineHeight: 18,
        textAlign: "center",
    },

    primarySubtitle: {
        marginTop: 2,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 11,
        lineHeight: 14,
        textAlign: "center",
    },

    trackerCard: {
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.elevated,
        overflow: "hidden",
    },

    trackerRow: {
        minHeight: 64,
        paddingHorizontal: spacing.lg,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },

    lastTrackerRow: {
        borderBottomWidth: 0,
    },

    trackerLeft: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        flex: 1,
    },

    trackerTitle: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 14,
        fontWeight: "800",
    },

    trackerSubtitle: {
        marginTop: 1,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 11,
    },

    trackerRight: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
    },

    trackerValue: {
        fontSize: 12,
        fontFamily: fonts.bodyStrong,
    },

    dotRow: {
        flexDirection: "row",
        gap: 6,
    },

    dot: {
        width: 10,
        height: 10,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        backgroundColor: colors.accentSoft,
    },
}));
