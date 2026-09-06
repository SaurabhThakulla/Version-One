import { createThemedStyles } from "../styling/theme";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import React, { useCallback, useEffect, useRef, useState } from "react";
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
import type { ActivityTypeSummary } from "../api/activity";
import { useActivitySummaryQuery } from "../hooks/queries/useActivityQuery";
import { useFoodDiaryQuery, useNutritionSummaryQuery } from "../hooks/queries/useFoodDiaryQuery";
import { formatDistanceKm } from "../services/activity/activityMath";
import { useAuthStore } from "../store/authStore";
import { getLocalOnboardingPlan, LocalOnboardingPlan } from "../store/onboardingPlanStore";
import { colors, fonts, radii, spacing, type } from "../styling/theme";
import { getLocalDateKey } from "../utils/date";
import { StepTrackingService } from "../services/health/StepTrackingService";

type MaterialIconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];
type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

type QuickActionModalProps = {
    visible: boolean;
    onClose: () => void;
    onOpenDiary: () => void;
    onOpenWorkout: () => void;
    onOpenActivity: () => void;
    onOpenRun: () => void;
    onOpenRide: () => void;
    onOpenBarcodeScan: () => void;
    onOpenMealScan: () => void;
    onOpenDailyRanking: () => void;
    onOpenEarnCoins: () => void;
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

/**
 * What a run or ride row says under its title.
 *
 * Lifetime totals rather than the last one: the row is a way in to the tracker,
 * and someone who has never recorded one needs to be told what it does, not
 * shown an empty statistic.
 */
const formatActivityTotals = (
    summary: ActivityTypeSummary | undefined,
    noun: "run" | "ride"
) => {
    if (!summary || summary.count === 0) {
        return `Track a ${noun} with GPS`;
    }

    return `${summary.count} ${noun}${summary.count === 1 ? "" : "s"} | ${formatDistanceKm(summary.totalDistanceMeters)} km total`;
};

export default function QuickActionModal({
    visible,
    onClose,
    onOpenDiary,
    onOpenWorkout,
    onOpenActivity,
    onOpenRun,
    onOpenRide,
    onOpenBarcodeScan,
    onOpenMealScan,
    onOpenDailyRanking,
    onOpenEarnCoins,
}: QuickActionModalProps) {
    const insets = useSafeAreaInsets();
    const token = useAuthStore((state) => state.accessToken);
    const userId = useAuthStore((state) => state.user?.id ?? null);
    const todayDate = getLocalDateKey();
    const foodDiaryQuery = useFoodDiaryQuery(todayDate);
    const nutritionSummaryQuery = useNutritionSummaryQuery(todayDate);
    // Only while the sheet is open: the modal is mounted with the shell, and an
    // ungated query here would cost every session a request for a panel most
    // opens never show. The Activity hub reads the same key, so a user who has
    // been there already has the answer cached.
    const activitySummaryQuery = useActivitySummaryQuery(visible);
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
    const { refetch: refetchMealScanUsage } = mealScanUsageQuery;
    const [isClosing, setIsClosing] = useState(false);
    const [todaySteps, setTodaySteps] = useState(0);
    const [stepGoal, setStepGoal] = useState(DEFAULT_STEP_GOAL);
    const [localPlan, setLocalPlan] = useState<LocalOnboardingPlan | null>(null);
    const backdropOpacity = useRef(new Animated.Value(0)).current;
    const sheetTranslateY = useRef(new Animated.Value(280)).current;

    const refreshStepSnapshot = useCallback(async () => {
        const [snapshot, storedGoal, plan] = await Promise.all([
            userId ? StepTrackingService.refresh(userId) : Promise.resolve(null),
            AsyncStorage.getItem(STEP_GOAL_STORAGE_KEY),
            getLocalOnboardingPlan(),
        ]);
        const parsedGoal = Number(storedGoal);
        const fallbackStepGoal = plan?.stepGoal ?? DEFAULT_STEP_GOAL;

        setTodaySteps(snapshot?.steps ?? 0);
        setStepGoal(
            Number.isFinite(parsedGoal) && parsedGoal > 0
                ? Math.round(parsedGoal)
                : fallbackStepGoal
        );
    }, [userId]);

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

        Animated.timing(sheetTranslateY, {
            toValue: 0,
            duration: 260,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
        }).start(({ finished }) => {
            if (!finished) return;
            Animated.timing(backdropOpacity, {
                toValue: 1,
                duration: 150,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }).start();
        });
    }, [backdropOpacity, sheetTranslateY, visible]);

    useEffect(() => {
        if (!visible) return;

        void refetchFoodDiary();
        void refetchNutritionSummary();
        void refetchMealScanUsage();

        const interval = setInterval(() => {
            void refetchFoodDiary();
            void refetchNutritionSummary();
            void refetchMealScanUsage();
        }, 15_000);

        return () => clearInterval(interval);
    }, [
        refetchFoodDiary,
        refetchMealScanUsage,
        refetchNutritionSummary,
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

        Animated.timing(backdropOpacity, {
            toValue: 0,
            duration: 120,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
        }).start(() => {
            Animated.timing(sheetTranslateY, {
                toValue: 280,
                duration: 220,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: true,
            }).start(() => {
                onClose();
                afterClose?.();
            });
        });
    };

    const runAction = (action: () => void) => {
        closeSheet(action);
    };

    const activitySummary = activitySummaryQuery.data?.summary;
    const mealsToday = foodDiaryQuery.data?.meals ?? [];
    const nutritionSummary = nutritionSummaryQuery.data;
    const mealScanUsage = mealScanUsageQuery.data?.data;
    const consumedCalories = nutritionSummary?.caloriesConsumed ?? 0;
    const calorieGoal = nutritionSummary?.calorieGoal ?? 0;
    const remainingCalories = Math.max(0, calorieGoal - consumedCalories);
    const caloriesLeftText = calorieGoal > 0
        ? `${formatNumber(remainingCalories)} kcal left`
        : "Calories left";
    const mealScanLeftText = mealScanUsage
        ? formatScanCount(mealScanUsage.remaining)
        : "Scans left";
    const stepProgressPercent = Math.min(
        100,
        Math.round((todaySteps / Math.max(1, stepGoal)) * 100)
    );

    const primaryActions: PrimaryAction[] = [
        {
            title: "Text to Log",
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
            title: "Activity",
            subtitle: `Steps, Runs and Rides`,
            value: `${formatNumber(todaySteps)} / ${formatNumber(stepGoal)}`,
            icon: "footsteps",
            color: colors.accent,
            action: onOpenActivity,
        },
        {
            title: "Daily Ranking",
            subtitle: "See where you stand today",
            value: "View",
            icon: "trophy",
            color: colors.accent,
            action: onOpenDailyRanking,
        },
        {
            title: "Run",
            subtitle: formatActivityTotals(activitySummary?.run, "run"),
            value: "Start",
            icon: "walk",
            color: colors.accent,
            action: onOpenRun,
        },
        {
            title: "Ride",
            subtitle: formatActivityTotals(activitySummary?.ride, "ride"),
            value: "Start",
            icon: "bicycle",
            color: colors.accent,
            action: onOpenRide,
        },
        {
            title: "Watch Ads",
            subtitle: "Earn coins for passes and profile items",
            value: "Earn",
            icon: "play-circle",
            color: colors.accent,
            action: onOpenEarnCoins,
        },
    ];

    return (
        <Modal
            visible={visible}
            transparent
            animationType="none"
            statusBarTranslucent
            navigationBarTranslucent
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
        maxWidth: 720,
        alignSelf: "center",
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
