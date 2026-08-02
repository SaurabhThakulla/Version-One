import React, { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import {
    Animated,
    Easing,
    Image,
    Modal,
    Pressable,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    Switch,
    RefreshControl,
    ScrollView,
} from "react-native";
import Svg, { Circle, Line, Polygon, Text as SvgText } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { styles } from "../../styling/Page/profileStyles";
import TopToast from "../../components/TopToast";
import AuraEarnedLineChart from "../../components/profile/AuraEarnedLineChart";
import type { ProfilePostListItem } from "../../components/profile/ProfilePostsList";
import ImageUploadButton from "../../components/profile/ImageUploadButton";
import ProfileCard from "../../components/profile/ProfileCard";
import ProfileScreenSkeleton from "../../components/profile/ProfileScreenSkeleton";
import FollowListModal from "../../components/profile/FollowListModal";
import TagSelector from "../../components/ui/TagSelector";
import SequencedBottomSheetModal from "../../components/ui/SequencedBottomSheetModal";
import { useAuthStore } from "../../store/authStore";
import { useThemeStore } from "../../store/themeStore";
import type {
    AuraActivityRangeKey,
    Profile,
    ProfileDetailMetricsByTimeframe,
    ProfileDetailTimeframe,
    ProfileImagePayload,
} from "../../api/profile";
import { getMyVotedPosts, POST_TAGS } from "../../api/posts";
import { FoodDiaryMeal, NutritionSummaryResponse } from "../../api/foodDiary";
import type { CompletedWorkoutSession, WorkoutCatalogExercise, WorkoutSplit } from "../../api/workout";
import { useProfileQuery } from "../../hooks/queries/useProfileQuery";
import { useLeaderboardQuery } from "../../hooks/queries/useLeaderboardQuery";
import { useFoodDiaryQuery, useNutritionSummaryQuery } from "../../hooks/queries/useFoodDiaryQuery";
import { useWorkoutCatalogQuery, useWorkoutHistoryQuery, useWorkoutSplitsQuery } from "../../hooks/queries/useWorkoutQuery";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import { useAdEligibility } from "../../hooks/useAdEligibility";
import {
    useDeleteAccountMutation,
    useDeleteProfilePostMutation,
    useEditProfilePostMutation,
    useEditWorkoutCaptionMutation,
    useEquipProfileFrameMutation,
    useUpdateProfileMutation,
    useUpdatePrivacyMutation,
    useUploadProfileAvatarMutation,
    useUploadProfileBannerMutation,
} from "../../hooks/mutations/useProfileMutation";
import { useProfileFramesQuery } from "../../hooks/queries/useShopQuery";
import { queryClient } from "../../lib/queryClient";
import { colors } from "../../styling/theme";
import {
    GLOBAL_DAILY_NUTRIENT_TARGETS,
    GLOBAL_MACRO_TARGET_SHARES,
    type GlobalDailyNutrientTargetKey,
} from "../../constants/nutritionTargets";
import type { MainTabKey, RootStackParamList } from "../../types/types";
import type { FollowKind } from "../../api/follows";
import {
    createNotificationChannel,
    getAuraReminderStatus,
    requestNotificationPermission,
    sendAuraReminderTestNotification,
    startAuraReminderNotification,
    stopAuraReminderNotification,
} from "../../services/notifications/auraReminderNotification";

export type ProfileMetric = {
    label: string;
    value: number;
    scoring?: "target" | "minimum" | "maximum" | "distribution";
    target?: number;
};

type DetailTimeframe = "Last week" | "Last month" | "Last 3 months" | "Last year" | "Lifetime";
type DetailVisualization = "nutrition-radar" | "workout-radar";
type DetailAccessTier = "free" | "starter" | "premium";

type DetailChartCardProps = {
    title: string;
    subtitle: string;
    tint: string;
    fill: string;
    metrics: ProfileMetric[];
    expandedMetrics: ProfileMetric[];
    timeframeMetrics?: Partial<Record<DetailTimeframe, DetailChartMetrics>>;
    visualization: DetailVisualization;
    isExpanded: boolean;
    onToggleExpanded: () => void;
    accessTier?: DetailAccessTier;
    onUpgradePress?: () => void;
    showOnlyExpandedMetricsWhenExpanded?: boolean;
    hideDetailsButton?: boolean;
};

type ProfileScreenProps = {
    onTabPress?: (tab: MainTabKey) => void;
};

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

type ActivityPanel = "menu" | "posts" | "votes";

type DetailChartMetrics = {
    metrics: ProfileMetric[];
    expandedMetrics: ProfileMetric[];
};

const DETAIL_TIMEFRAME_OPTIONS: Array<{
    label: DetailTimeframe;
    key: ProfileDetailTimeframe;
}> = [
    { label: "Last week", key: "last_week" },
    { label: "Last month", key: "last_month" },
    { label: "Last 3 months", key: "last_3_months" },
    { label: "Last year", key: "last_year" },
    { label: "Lifetime", key: "lifetime" },
];

const FREE_DETAIL_TIMEFRAME: DetailTimeframe = "Last week";
const PAID_DETAIL_TIMEFRAME: DetailTimeframe = "Last month";

const getDetailTimeframeRequiredTier = (
    timeframe: DetailTimeframe
): DetailAccessTier => {
    if (timeframe === "Last week") return "free";
    if (timeframe === "Last month") return "starter";
    return "premium";
};

const canUseDetailTimeframe = (
    accessTier: DetailAccessTier,
    timeframe: DetailTimeframe
) => {
    const requiredTier = getDetailTimeframeRequiredTier(timeframe);
    if (requiredTier === "free") return true;
    if (requiredTier === "starter") return accessTier !== "free";
    return accessTier === "premium";
};

const PARENT_MUSCLE_LABELS = ["Chest", "Back", "Legs", "Shoulders", "Arms", "Core"];
const CHILD_MUSCLE_LABELS = [
    "Chest",
    "Lats",
    "Traps",
    "Lower Back",
    "Quads",
    "Hamstrings",
    "Glutes",
    "Calves",
    "Front Delts",
    "Side Delts",
    "Biceps",
    "Triceps",
    "Forearms",
    "Abs",
];
const PARENT_MUSCLE_LABEL_BY_SLUG: Record<string, string> = {
    chest: "Chest",
    back: "Back",
    legs: "Legs",
    shoulders: "Shoulders",
    arms: "Arms",
    core: "Core",
};
const CHILD_PARENT_BY_LABEL: Record<string, string> = {
    Chest: "Chest",
    Pectorals: "Chest",
    Lats: "Back",
    Traps: "Back",
    "Lower Back": "Back",
    "Rear Delts": "Shoulders",
    Quads: "Legs",
    Hamstrings: "Legs",
    Glutes: "Legs",
    Calves: "Legs",
    "Front Delts": "Shoulders",
    "Side Delts": "Shoulders",
    Biceps: "Arms",
    Triceps: "Arms",
    Forearms: "Arms",
    Abs: "Core",
    Obliques: "Core",
};

type FoodDiaryNutrientSnapshot = {
    macro?: {
        calories?: number;
        protein?: number;
        carbs?: number;
        fat?: number;
        fiber?: number;
        sugar?: number;
        saturatedFat?: number;
        transFat?: number;
    };
    micro?: {
        cholesterol?: number;
        sodium?: number;
        potassium?: number;
        calcium?: number;
        iron?: number;
        vitaminA?: number;
        vitaminC?: number;
        vitaminD?: number;
        vitaminB12?: number;
    };
};

type NutrientGroup = keyof FoodDiaryNutrientSnapshot;

const padDatePart = (value: number) => String(value).padStart(2, "0");

const getLocalDateKey = (date = new Date()) =>
    `${date.getFullYear()}-${padDatePart(date.getMonth() + 1)}-${padDatePart(date.getDate())}`;

const AURA_ACTIVITY_RANGES: Array<{
    key: AuraActivityRangeKey;
    label: string;
    premium: boolean;
}> = [
    { key: "weekly", label: "Last Week", premium: false },
    { key: "monthly", label: "Month", premium: false },
    { key: "threeMonths", label: "3 Months", premium: true },
    { key: "yearly", label: "Year", premium: true },
];

const MAXIMUM_NUTRIENT_LABELS = new Set<string>([
    "Sugar",
    "Sat Fat",
    "Trans Fat",
    "Cholesterol",
    "Sodium",
]);

const EXPANDED_DIET_NUTRIENTS: Array<{
    label: string;
    group: NutrientGroup;
    key: GlobalDailyNutrientTargetKey;
    scoring: "minimum" | "maximum";
}> = [
    { label: "Fiber", group: "macro", key: "fiber", scoring: "minimum" },
    { label: "Sugar", group: "macro", key: "sugar", scoring: "maximum" },
    { label: "Sat Fat", group: "macro", key: "saturatedFat", scoring: "maximum" },
    { label: "Trans Fat", group: "macro", key: "transFat", scoring: "maximum" },
    { label: "Cholesterol", group: "micro", key: "cholesterol", scoring: "maximum" },
    { label: "Sodium", group: "micro", key: "sodium", scoring: "maximum" },
    { label: "Potassium", group: "micro", key: "potassium", scoring: "minimum" },
    { label: "Calcium", group: "micro", key: "calcium", scoring: "minimum" },
    { label: "Iron", group: "micro", key: "iron", scoring: "minimum" },
    { label: "Vitamin A", group: "micro", key: "vitaminA", scoring: "minimum" },
    { label: "Vitamin C", group: "micro", key: "vitaminC", scoring: "minimum" },
    { label: "Vitamin D", group: "micro", key: "vitaminD", scoring: "minimum" },
    { label: "B12", group: "micro", key: "vitaminB12", scoring: "minimum" },
];

const clampPercent = (value: number) => Math.max(0, Math.min(100, value));
const clampRecoveryScore = (value: number) => Math.max(30, Math.min(100, Math.round(value)));
const RECOVERY_LOOKBACK_DAYS = 7;
const RECOVERY_LOOKBACK_MS = RECOVERY_LOOKBACK_DAYS * 24 * 60 * 60 * 1000;

function getMetricScoring(metric: ProfileMetric): NonNullable<ProfileMetric["scoring"]> {
    if (metric.scoring) {
        return metric.scoring;
    }

    if (GLOBAL_MACRO_TARGET_SHARES[metric.label] !== undefined) {
        return "target";
    }

    if (MAXIMUM_NUTRIENT_LABELS.has(metric.label)) {
        return "maximum";
    }

    return "minimum";
}

function getMetricTarget(metric: ProfileMetric) {
    return Math.max(
        metric.target
            ?? GLOBAL_MACRO_TARGET_SHARES[metric.label]
            ?? 100,
        1
    );
}

function getNutritionBalanceScore(metric: ProfileMetric) {
    const value = clampPercent(metric.value);
    const target = getMetricTarget(metric);

    switch (getMetricScoring(metric)) {
        case "target":
            return clampPercent(100 - (Math.abs(value - target) / target) * 100);
        case "maximum":
            return clampPercent((value / target) * 100);
        case "minimum":
            return clampPercent((value / target) * 100);
        default:
            return value;
    }
}

function getRadarVisualRatio(score: number) {
    const normalized = clampPercent(score) / 100;
    return normalized <= 0 ? 0 : 0.12 + 0.88 * Math.sqrt(normalized);
}

function getMetricValueContext(
    metric: ProfileMetric,
    visualization: DetailVisualization
) {
    if (visualization === "workout-radar") {
        return "focus";
    }

    switch (getMetricScoring(metric)) {
        case "target":
            return "intake";
        case "maximum":
            return "of limit";
        case "minimum":
            return "of goal";
        default:
            return "recorded";
    }
}

function getWorkoutMetricTarget(metric: ProfileMetric) {
    return typeof metric.target === "number" && Number.isFinite(metric.target)
        ? clampPercent(metric.target)
        : null;
}

const WORKOUT_TARGET_RING_RATIO = 0.68;

function getWorkoutRadarVisualRatio(
    value: number,
    target: number | null,
    highestValue: number
) {
    const safeValue = clampPercent(value);
    if (target === null) {
        return highestValue > 0
            ? getRadarVisualRatio((safeValue / highestValue) * 100)
            : 0;
    }

    if (target <= 0) {
        return safeValue > 0 ? 1 : 0;
    }

    const relativeToTarget = safeValue / target;
    if (relativeToTarget <= 1) {
        return WORKOUT_TARGET_RING_RATIO * Math.sqrt(relativeToTarget);
    }

    const overTargetProgress = Math.min((relativeToTarget - 1) / 0.5, 1);
    return WORKOUT_TARGET_RING_RATIO
        + (1 - WORKOUT_TARGET_RING_RATIO) * overTargetProgress;
}

function getMacroTargetSharesFromSummary(
    nutritionSummary: NutritionSummaryResponse | undefined
) {
    const proteinCalories = Math.max(nutritionSummary?.proteinGoal ?? 0, 0) * 4;
    const carbsCalories = Math.max(nutritionSummary?.carbsGoal ?? 0, 0) * 4;
    const fatCalories = Math.max(nutritionSummary?.fatGoal ?? 0, 0) * 9;
    const totalCalories = proteinCalories + carbsCalories + fatCalories;

    if (totalCalories <= 0) {
        return { ...GLOBAL_MACRO_TARGET_SHARES };
    }

    return {
        Protein: Math.round((proteinCalories / totalCalories) * 100),
        Carbs: Math.round((carbsCalories / totalCalories) * 100),
        Fats: Math.round((fatCalories / totalCalories) * 100),
    };
}

function getUniqueMetricsByLabel(metrics: ProfileMetric[]) {
    const seenLabels = new Set<string>();

    return metrics.filter((metric) => {
        const labelKey = metric.label.trim().toLowerCase();

        if (!labelKey) {
            return true;
        }

        if (seenLabels.has(labelKey)) {
            return false;
        }

        seenLabels.add(labelKey);
        return true;
    });
}

function getMetricRenderKey(metric: ProfileMetric, index: number) {
    return `${metric.label || "metric"}-${index}`;
}

function getPostTimeLabel(createdAt: string) {
    const hoursAgo = Math.floor((Date.now() - new Date(createdAt).getTime()) / 36e5);
    return hoursAgo < 1 ? "just now" : `${hoursAgo}h ago`;
}

function getPostEditedState(createdAt: string, updatedAt: string) {
    return new Date(updatedAt).getTime() - new Date(createdAt).getTime() > 1000;
}

function addMetricValue(counts: Map<string, number>, label: string | null | undefined, value: number) {
    const normalized = label?.trim();
    if (!normalized) {
        return;
    }

    counts.set(normalized, (counts.get(normalized) ?? 0) + value);
}

function readNutrientNumber(value: unknown) {
    const numberValue = typeof value === "number" ? value : Number(value);
    return Number.isFinite(numberValue) && numberValue > 0 ? numberValue : 0;
}

function getNutrientValue(
    meal: FoodDiaryMeal,
    group: NutrientGroup,
    key: string
) {
    const snapshot = meal.nutrientsSnapshot as FoodDiaryNutrientSnapshot | null | undefined;
    const groupValue = snapshot?.[group];

    if (groupValue && typeof groupValue === "object") {
        const value = readNutrientNumber((groupValue as Record<string, unknown>)[key]);
        if (value > 0) {
            return value;
        }
    }

    if (key === "cholesterol") {
        return readNutrientNumber((snapshot?.macro as Record<string, unknown> | undefined)?.cholesterol);
    }

    return 0;
}

function sumNutrientValue(
    meals: FoodDiaryMeal[],
    group: NutrientGroup,
    key: string
) {
    return meals.reduce((sum, meal) => sum + getNutrientValue(meal, group, key), 0);
}

function percentOfTarget(value: number, target: number) {
    if (!target) {
        return 0;
    }

    return Math.round(clampPercent((value / target) * 100));
}

function getWorkoutCompletedAt(session: CompletedWorkoutSession) {
    const value = session.finishedAt ?? session.startedAt;
    const date = value ? new Date(value) : null;

    if (!date || Number.isNaN(date.getTime())) {
        return null;
    }

    return date;
}

function calculateTargetCloseness(value: number, target: number) {
    if (target <= 0) {
        return 60;
    }

    const ratio = value / target;
    return clampPercent(100 - Math.abs(ratio - 1) * 125);
}

function calculateFoodRecoveryScore(
    nutritionSummary: NutritionSummaryResponse | undefined,
    meals: FoodDiaryMeal[]
) {
    const caloriesConsumed = nutritionSummary?.caloriesConsumed
        ?? meals.reduce((sum, meal) => sum + meal.calories, 0);
    const proteinGrams = nutritionSummary?.proteinGrams
        ?? meals.reduce((sum, meal) => sum + meal.proteinGrams, 0);
    const calorieGoal = nutritionSummary?.calorieGoal ?? 0;
    const proteinGoal = nutritionSummary?.proteinGoal ?? 0;
    const fiberScore = percentOfTarget(
        sumNutrientValue(meals, "macro", "fiber"),
        GLOBAL_DAILY_NUTRIENT_TARGETS.fiber
    );

    const calorieScore = calculateTargetCloseness(caloriesConsumed, calorieGoal);
    const proteinScore = proteinGoal > 0
        ? clampPercent((proteinGrams / proteinGoal) * 100)
        : 60;

    return clampRecoveryScore(
        calorieScore * 0.4
        + proteinScore * 0.45
        + fiberScore * 0.15
    );
}

function calculateProfileRecoveryScore(
    sessions: CompletedWorkoutSession[],
    nutritionSummary: NutritionSummaryResponse | undefined,
    meals: FoodDiaryMeal[]
) {
    const now = Date.now();
    const recentSessions = sessions.filter((session) => {
        const completedAt = getWorkoutCompletedAt(session);
        const ageMs = completedAt ? now - completedAt.getTime() : Number.POSITIVE_INFINITY;
        return ageMs >= 0 && ageMs <= RECOVERY_LOOKBACK_MS;
    });
    const latestWorkoutDate = recentSessions
        .map(getWorkoutCompletedAt)
        .filter((date): date is Date => Boolean(date))
        .sort((left, right) => right.getTime() - left.getTime())[0] ?? null;
    const recoveryHours = latestWorkoutDate
        ? (now - latestWorkoutDate.getTime()) / 3600000
        : 72;
    const recentVolume = recentSessions.reduce(
        (sum, session) => sum + Number(session.totalVolume || 0),
        0
    );
    const workoutRecoveryScore = clampRecoveryScore(
        48 + Math.min(recoveryHours, 72) * 1.2 - recentVolume / 2200
    );
    const foodRecoveryScore = calculateFoodRecoveryScore(nutritionSummary, meals);

    return clampRecoveryScore(workoutRecoveryScore * 0.65 + foodRecoveryScore * 0.35);
}

function buildDietDetailMetrics(
    nutritionSummary: NutritionSummaryResponse | undefined,
    meals: FoodDiaryMeal[]
): DetailChartMetrics {
    const proteinGrams = nutritionSummary?.proteinGrams
        ?? meals.reduce((sum, meal) => sum + meal.proteinGrams, 0);
    const carbsGrams = nutritionSummary?.carbsGrams
        ?? meals.reduce((sum, meal) => sum + meal.carbsGrams, 0);
    const fatGrams = nutritionSummary?.fatGrams
        ?? meals.reduce((sum, meal) => sum + meal.fatGrams, 0);
    const caloriesConsumed = nutritionSummary?.caloriesConsumed
        ?? meals.reduce((sum, meal) => sum + meal.calories, 0);

    const proteinCalories = proteinGrams * 4;
    const carbsCalories = carbsGrams * 4;
    const fatCalories = fatGrams * 9;
    const macroCalories = proteinCalories + carbsCalories + fatCalories;
    const calorieBase = Math.max(macroCalories, caloriesConsumed, 1);
    const macroTargetShares = getMacroTargetSharesFromSummary(nutritionSummary);
    const globalNutrientTargets = nutritionSummary?.globalNutrientTargets
        ?? GLOBAL_DAILY_NUTRIENT_TARGETS;

    const expandedMetrics = EXPANDED_DIET_NUTRIENTS.map((nutrient) => ({
        label: nutrient.label,
        value: percentOfTarget(
            sumNutrientValue(meals, nutrient.group, String(nutrient.key)),
            globalNutrientTargets[nutrient.key]
        ),
        scoring: nutrient.scoring,
        target: 100,
    }));
    const valueByLabel = new Map(expandedMetrics.map((metric) => [metric.label, metric.value]));

    return {
        metrics: [
            { label: "Protein", value: Math.round((proteinCalories / calorieBase) * 100), scoring: "target", target: macroTargetShares.Protein },
            { label: "Carbs", value: Math.round((carbsCalories / calorieBase) * 100), scoring: "target", target: macroTargetShares.Carbs },
            { label: "Fats", value: Math.round((fatCalories / calorieBase) * 100), scoring: "target", target: macroTargetShares.Fats },
            { label: "Fiber", value: valueByLabel.get("Fiber") ?? 0, scoring: "minimum", target: 100 },
            { label: "Sugar", value: valueByLabel.get("Sugar") ?? 0, scoring: "maximum", target: 100 },
            { label: "Cholesterol", value: valueByLabel.get("Cholesterol") ?? 0, scoring: "maximum", target: 100 },
        ],
        expandedMetrics,
    };
}

function mapDetailsByTimeframe(
    detailsByTimeframe?: ProfileDetailMetricsByTimeframe
): Partial<Record<DetailTimeframe, DetailChartMetrics>> | undefined {
    if (!detailsByTimeframe) {
        return undefined;
    }

    return DETAIL_TIMEFRAME_OPTIONS.reduce<Partial<Record<DetailTimeframe, DetailChartMetrics>>>(
        (acc, option) => {
            const metrics = detailsByTimeframe[option.key];
            if (metrics) {
                acc[option.label] = metrics;
            }

            return acc;
        },
        {}
    );
}

function applyExerciseTargets(
    actual: DetailChartMetrics,
    planned: DetailChartMetrics
): DetailChartMetrics {
    const hasPlan = [...planned.metrics, ...planned.expandedMetrics]
        .some((metric) => clampPercent(metric.value) > 0);
    if (!hasPlan) {
        return actual;
    }

    const applyTargets = (
        actualMetrics: ProfileMetric[],
        plannedMetrics: ProfileMetric[]
    ) => {
        const targetByLabel = new Map(
            plannedMetrics.map((metric) => [metric.label, clampPercent(metric.value)])
        );

        return actualMetrics.map((metric) => ({
            ...metric,
            target: targetByLabel.get(metric.label) ?? 0,
        }));
    };

    return {
        metrics: applyTargets(actual.metrics, planned.metrics),
        expandedMetrics: applyTargets(actual.expandedMetrics, planned.expandedMetrics),
    };
}

function applyExerciseTimeframeTargets(
    details: Partial<Record<DetailTimeframe, DetailChartMetrics>> | undefined,
    planned: DetailChartMetrics
) {
    if (!details) {
        return undefined;
    }

    return Object.fromEntries(
        Object.entries(details).map(([timeframe, metrics]) => [
            timeframe,
            applyExerciseTargets(metrics, planned),
        ])
    ) as Partial<Record<DetailTimeframe, DetailChartMetrics>>;
}

function getPlannedExerciseWeight(
    sets: WorkoutSplit["exercises"][number]["sets"]
) {
    const volume = sets.reduce(
        (sum, set) => sum + Math.max(set.reps, 0) * Math.max(set.weight, 0),
        0
    );
    if (volume > 0) {
        return volume;
    }

    const reps = sets.reduce((sum, set) => sum + Math.max(set.reps, 0), 0);
    return reps > 0 ? reps : Math.max(sets.length, 1);
}

function buildExerciseDetailMetrics(
    splits: WorkoutSplit[],
    catalogExercises: WorkoutCatalogExercise[]
) {
    const parentCounts = new Map<string, number>();
    const childCounts = new Map<string, number>();
    const catalogById = new Map(catalogExercises.map((exercise) => [exercise.id, exercise]));
    let totalWeight = 0;

    splits.forEach((split) => {
        split.exercises.forEach((exercise) => {
            const exerciseWeight = getPlannedExerciseWeight(exercise.sets);
            const catalogExercise = exercise.exerciseCatalogId
                ? catalogById.get(exercise.exerciseCatalogId)
                : null;

            if (catalogExercise?.targets.length) {
                catalogExercise.targets.forEach((target) => {
                    const weight = exerciseWeight * (target.percentage / 100);
                    const muscle = target.muscleGroup;
                    const parentLabel = muscle.parentSlug
                        ? PARENT_MUSCLE_LABEL_BY_SLUG[muscle.parentSlug]
                        : PARENT_MUSCLE_LABEL_BY_SLUG[muscle.slug];

                    addMetricValue(parentCounts, parentLabel, weight);
                    if (muscle.parentSlug) {
                        addMetricValue(childCounts, muscle.name, weight);
                    }
                    totalWeight += weight;
                });
                return;
            }

            const targetLabel = exercise.targetMuscle?.trim();
            if (!targetLabel) {
                return;
            }

            if (PARENT_MUSCLE_LABELS.includes(targetLabel)) {
                addMetricValue(parentCounts, targetLabel, exerciseWeight);
            } else {
                addMetricValue(childCounts, targetLabel, exerciseWeight);
                addMetricValue(parentCounts, CHILD_PARENT_BY_LABEL[targetLabel], exerciseWeight);
            }
            totalWeight += exerciseWeight;
        });
    });

    const safeTotal = Math.max(totalWeight, 1);
    const toMetric = (label: string): ProfileMetric => ({
        label,
        value: Math.round(((parentCounts.get(label) ?? childCounts.get(label) ?? 0) / safeTotal) * 100),
        scoring: "distribution",
    });

    const knownLabels = new Set([...PARENT_MUSCLE_LABELS, ...CHILD_MUSCLE_LABELS]);
    const dynamicLabels = Array.from(childCounts.keys())
        .filter((label) => !knownLabels.has(label))
        .sort((left, right) => (childCounts.get(right) ?? 0) - (childCounts.get(left) ?? 0));

    return {
        metrics: PARENT_MUSCLE_LABELS.map(toMetric),
        expandedMetrics: [...CHILD_MUSCLE_LABELS, ...dynamicLabels].map(toMetric),
    };
}

function getChartPoint(index: number, total: number, radius: number, center: number) {
    const angle = -2 * Math.PI / 3 + (index * 2 * Math.PI) / total;

    return {
        x: center + radius * Math.cos(angle),
        y: center + radius * Math.sin(angle),
    };
}

function getChartLabelText(label: string) {
    if (label.trim().toLowerCase() === "cholesterol") {
        return "Chol.";
    }

    return label;
}

function getChartLabelPlacement(
    index: number,
    total: number,
    radius: number,
    center: number,
    size: number,
    text: string,
    fontSize: number
) {
    const point = getChartPoint(index, total, radius, center);
    const dx = point.x - center;
    const dy = point.y - center;
    const dist = Math.max(Math.hypot(dx, dy), 0.0001);
    const cosDir = dx / dist;
    const sinDir = dy / dist;

    // Anchor follows each spoke's direction so labels sit at the end of their own
    // axis line; a deadzone keeps the near-vertical (top/bottom) labels centered.
    const horizontalDeadzone = 0.3;
    let textAnchor: "start" | "middle" | "end" = "middle";
    if (cosDir > horizontalDeadzone) {
        textAnchor = "start";
    } else if (cosDir < -horizontalDeadzone) {
        textAnchor = "end";
    }

    // Keep each word on-canvas without snapping to a fixed column: a label only
    // shifts inward when it would actually clip, and only by the amount needed.
    const pad = 6;
    const approxWidth = text.length * fontSize * 0.6;
    let x = point.x;
    if (textAnchor === "start") {
        x = Math.max(pad, Math.min(point.x, size - pad - approxWidth));
    } else if (textAnchor === "end") {
        x = Math.min(size - pad, Math.max(point.x, pad + approxWidth));
    } else {
        x = Math.max(pad + approxWidth / 2, Math.min(size - pad - approxWidth / 2, point.x));
    }

    // Nudge vertically along the spoke: top labels lift slightly, bottom labels
    // drop slightly, side labels stay visually centered on the axis end.
    const verticalNudge = 4 + sinDir * 5;
    const y = Math.max(12, Math.min(size - 10, point.y)) + verticalNudge;

    return { x, y, textAnchor };
}

export function DetailChartCard({
    title,
    subtitle,
    tint,
    fill,
    metrics,
    expandedMetrics,
    timeframeMetrics,
    visualization,
    isExpanded,
    onToggleExpanded,
    accessTier = "free",
    onUpgradePress,
    showOnlyExpandedMetricsWhenExpanded = false,
    hideDetailsButton = false,
}: DetailChartCardProps) {
    const size = 300;
    const center = size / 2;
    const canExpandDetails = accessTier !== "free";
    const effectiveIsExpanded = canExpandDetails && isExpanded;
    const radius = effectiveIsExpanded ? 82 : 92;
    const labelRadius = effectiveIsExpanded ? 104 : 112;
    const labelFontSize = effectiveIsExpanded ? 9 : 11;
    const [selectedTimeframe, setSelectedTimeframe] =
        useState<DetailTimeframe>(() =>
            accessTier === "free"
                ? FREE_DETAIL_TIMEFRAME
                : PAID_DETAIL_TIMEFRAME
        );
    const [isTimeframePickerOpen, setIsTimeframePickerOpen] = useState(false);
    const activeTimeframeMetrics = timeframeMetrics?.[selectedTimeframe];
    const activeMetrics = activeTimeframeMetrics?.metrics ?? metrics;
    const activeExpandedMetrics = activeTimeframeMetrics?.expandedMetrics ?? expandedMetrics;
    const visibleTileMetrics = effectiveIsExpanded
        ? showOnlyExpandedMetricsWhenExpanded
            ? activeExpandedMetrics
            : getUniqueMetricsByLabel([...activeMetrics, ...activeExpandedMetrics])
        : activeMetrics;
    // The collapsed web stays concise; More details switches the web and tiles
    // to the full nutrient or muscle breakdown.
    const graphMetrics = visibleTileMetrics;
    const total = graphMetrics.length;
    const hasGraphData = graphMetrics.some((metric) => clampPercent(metric.value) > 0);
    const nutritionRadarPoints = graphMetrics
        .map((metric, index) => {
            const score = hasGraphData ? getNutritionBalanceScore(metric) : 0;
            const visualRatio = getRadarVisualRatio(score);
            return {
                ...getChartPoint(index, total, radius * visualRatio, center),
                score,
            };
        });
    const nutritionShapePoints = nutritionRadarPoints
        .map((point) => `${point.x},${point.y}`)
        .join(" ");
    const highestWorkoutValue = Math.max(
        ...graphMetrics.map((metric) => clampPercent(metric.value)),
        0
    );
    const hasWorkoutTargets = graphMetrics.some(
        (metric) => getWorkoutMetricTarget(metric) !== null
    );
    const workoutRadarPoints = graphMetrics.map((metric, index) => {
        const value = clampPercent(metric.value);
        const target = getWorkoutMetricTarget(metric);
        const visualRatio = getWorkoutRadarVisualRatio(
            value,
            target,
            highestWorkoutValue
        );
        const targetRatio = target === null
            ? null
            : target > 0
                ? WORKOUT_TARGET_RING_RATIO
                : 0;

        return {
            ...getChartPoint(index, total, radius * visualRatio, center),
            targetPoint: targetRatio === null
                ? null
                : getChartPoint(index, total, radius * targetRatio, center),
            value,
            target,
            isOverTarget: target !== null && value > target,
        };
    });
    const workoutShapePoints = workoutRadarPoints
        .map((point) => `${point.x},${point.y}`)
        .join(" ");
    const workoutTargetShapePoints = workoutRadarPoints
        .map((point) => point.targetPoint ?? { x: center, y: center })
        .map((point) => `${point.x},${point.y}`)
        .join(" ");
    const warningCandidates = getUniqueMetricsByLabel([
        ...graphMetrics,
        ...visibleTileMetrics,
    ]);
    const overTargetMetrics = warningCandidates.filter((metric) => {
        const target = getWorkoutMetricTarget(metric);
        return target !== null && clampPercent(metric.value) > target;
    });
    const overTargetNames = overTargetMetrics
        .slice(0, 3)
        .map((metric) => metric.label)
        .join(", ");
    useEffect(() => {
        if (!canUseDetailTimeframe(accessTier, selectedTimeframe)) {
            setSelectedTimeframe(
                accessTier === "free"
                    ? FREE_DETAIL_TIMEFRAME
                    : PAID_DETAIL_TIMEFRAME
            );
        }
    }, [accessTier, selectedTimeframe]);

    return (
        <View style={styles.detailCard}>
            <View style={styles.detailHeader}>
                <View>
                    <Text style={styles.detailTitle}>{title}</Text>
                    <Text style={styles.detailSubtitle}>{subtitle}</Text>
                </View>
                <View style={[styles.detailBadge, { borderColor: tint }]}>
                    <Text style={[styles.detailBadgeText, { color: tint }]}>Live</Text>
                </View>
            </View>

            <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ expanded: isTimeframePickerOpen }}
                activeOpacity={0.84}
                style={styles.detailDateSelector}
                onPress={() => setIsTimeframePickerOpen(true)}
            >
                <Ionicons name="time-outline" size={17} color={colors.text} />
                <Text style={styles.detailDateSelectorText}>
                    {selectedTimeframe}
                </Text>
                <Ionicons
                    name="chevron-down"
                    size={18}
                    color={colors.text}
                />
            </TouchableOpacity>

            {visualization === "nutrition-radar" ? (
                <>
            <View
                style={styles.detailChartWrap}
                accessible
                accessibilityLabel="Nutrition balance radar normalized against each goal"
            >
                <Svg width={size} height={size}>
                    {[0.25, 0.5, 0.75, 1].map((scale) => {
                        const points = graphMetrics
                            .map((_, index) => {
                                const point = getChartPoint(index, total, radius * scale, center);
                                return `${point.x},${point.y}`;
                            })
                            .join(" ");

                        return (
                            <Polygon
                                key={scale}
                                points={points}
                                fill="transparent"
                                stroke={colors.borderStrong}
                                strokeWidth={1.15}
                            />
                        );
                    })}
                    {graphMetrics.map((metric, index) => {
                        const edge = getChartPoint(index, total, radius, center);
                        const chartLabel = getChartLabelText(metric.label);
                        const label = getChartLabelPlacement(
                            index,
                            total,
                            labelRadius,
                            center,
                            size,
                            chartLabel,
                            labelFontSize
                        );
                        const metricKey = getMetricRenderKey(metric, index);

                        return (
                            <React.Fragment key={`axis-${metricKey}`}>
                                <Line x1={center} y1={center} x2={edge.x} y2={edge.y} stroke={colors.borderStrong} strokeWidth={1.15} />
                                <SvgText
                                    x={label.x}
                                    y={label.y}
                                    fill={colors.text}
                                    fontSize={labelFontSize}
                                    fontWeight="500"
                                    textAnchor={label.textAnchor}
                                >
                                    {chartLabel}
                                </SvgText>
                            </React.Fragment>
                        );
                    })}
                    <Polygon points={nutritionShapePoints} fill={fill} stroke={tint} strokeWidth={2} />
                    {nutritionRadarPoints.map((point, index) => (
                        <Circle
                            key={`radar-point-${getMetricRenderKey(graphMetrics[index], index)}`}
                            cx={point.x}
                            cy={point.y}
                            r={3.5}
                            fill={tint}
                            stroke={colors.homeCardSurface}
                            strokeWidth={1.5}
                        />
                    ))}
                    <Circle cx={center} cy={center} r={4} fill={tint} />
                </Svg>
            </View>

            <View style={styles.radarCaption}>
                <Ionicons name="information-circle-outline" size={14} color={colors.textMuted} />
                <Text style={styles.radarCaptionText}>
                    Goal-normalized intake; limits fill as intake increases
                </Text>
            </View>

            <View style={styles.metricGrid}>
                {visibleTileMetrics.map((metric, index) => (
                    <View key={`pill-${getMetricRenderKey(metric, index)}`} style={styles.metricPill}>
                        <Text style={styles.metricLabel}>{metric.label}</Text>
                        <View style={styles.metricValueRow}>
                            <Text style={styles.metricValue}>{clampPercent(metric.value)}%</Text>
                            <Text style={styles.metricValueContext}>
                                {getMetricValueContext(metric, visualization)}
                            </Text>
                        </View>
                    </View>
                ))}
            </View>
                </>
            ) : (
                <View style={styles.workoutRadarSection}>
                    <View
                        style={styles.workoutRadarWrap}
                        accessible
                        accessibilityLabel="Workout focus radar compared with planned split targets"
                    >
                        <Svg width={size} height={size}>
                            {[0.25, 0.5, 0.75, 1].map((scale) => {
                                const points = graphMetrics
                                    .map((_, index) => {
                                        const point = getChartPoint(index, total, radius * scale, center);
                                        return `${point.x},${point.y}`;
                                    })
                                    .join(" ");

                                return (
                                    <Polygon
                                        key={scale}
                                        points={points}
                                        fill="transparent"
                                        stroke={colors.borderStrong}
                                        strokeWidth={1.15}
                                    />
                                );
                            })}
                            {graphMetrics.map((metric, index) => {
                                const edge = getChartPoint(index, total, radius, center);
                                const chartLabel = getChartLabelText(metric.label);
                                const label = getChartLabelPlacement(
                                    index,
                                    total,
                                    labelRadius,
                                    center,
                                    size,
                                    chartLabel,
                                    labelFontSize
                                );
                                const isOverTarget = workoutRadarPoints[index]?.isOverTarget;

                                return (
                                    <React.Fragment key={`workout-axis-${getMetricRenderKey(metric, index)}`}>
                                        <Line
                                            x1={center}
                                            y1={center}
                                            x2={edge.x}
                                            y2={edge.y}
                                            stroke={colors.borderStrong}
                                            strokeWidth={1.15}
                                        />
                                        <SvgText
                                            x={label.x}
                                            y={label.y}
                                            fill={isOverTarget ? colors.danger : colors.text}
                                            fontSize={labelFontSize}
                                            fontWeight={isOverTarget ? "700" : "500"}
                                            textAnchor={label.textAnchor}
                                        >
                                            {chartLabel}
                                        </SvgText>
                                    </React.Fragment>
                                );
                            })}
                            {hasWorkoutTargets ? (
                                <Polygon
                                    points={workoutTargetShapePoints}
                                    fill="transparent"
                                    stroke={colors.textMuted}
                                    strokeWidth={1.6}
                                    strokeDasharray="6 5"
                                />
                            ) : null}
                            <Polygon
                                points={workoutShapePoints}
                                fill={fill}
                                stroke={tint}
                                strokeWidth={2.4}
                            />
                            {workoutRadarPoints.map((point, index) => (
                                <React.Fragment key={`workout-point-${getMetricRenderKey(graphMetrics[index], index)}`}>
                                    {point.isOverTarget && point.targetPoint ? (
                                        <Line
                                            x1={point.targetPoint.x}
                                            y1={point.targetPoint.y}
                                            x2={point.x}
                                            y2={point.y}
                                            stroke={colors.danger}
                                            strokeWidth={3}
                                            strokeLinecap="round"
                                        />
                                    ) : null}
                                    {point.targetPoint ? (
                                        <Circle
                                            cx={point.targetPoint.x}
                                            cy={point.targetPoint.y}
                                            r={2.8}
                                            fill={colors.homeCardSurface}
                                            stroke={colors.textMuted}
                                            strokeWidth={1.3}
                                        />
                                    ) : null}
                                    <Circle
                                        cx={point.x}
                                        cy={point.y}
                                        r={point.isOverTarget ? 4.5 : 3.5}
                                        fill={point.isOverTarget ? colors.danger : tint}
                                        stroke={colors.homeCardSurface}
                                        strokeWidth={1.5}
                                    />
                                </React.Fragment>
                            ))}
                            <Circle cx={center} cy={center} r={4} fill={tint} />
                        </Svg>
                    </View>

                    <View style={styles.workoutRadarLegend}>
                        <View style={styles.workoutRadarLegendItem}>
                            <View style={[styles.workoutRadarLegendDot, { backgroundColor: tint }]} />
                            <Text style={styles.workoutRadarLegendText}>Recorded focus</Text>
                        </View>
                        {hasWorkoutTargets ? (
                            <>
                                <View style={styles.workoutRadarLegendItem}>
                                    <View style={styles.workoutRadarLegendTarget} />
                                    <Text style={styles.workoutRadarLegendText}>Planned target</Text>
                                </View>
                                <View style={styles.workoutRadarLegendItem}>
                                    <View
                                        style={[
                                            styles.workoutRadarLegendDot,
                                            { backgroundColor: colors.danger },
                                        ]}
                                    />
                                    <Text style={styles.workoutRadarLegendText}>Above target</Text>
                                </View>
                            </>
                        ) : null}
                    </View>

                    <View style={styles.workoutRadarCaption}>
                        <Ionicons
                            name="information-circle-outline"
                            size={14}
                            color={colors.textMuted}
                        />
                        <Text style={styles.workoutRadarCaptionText}>
                            {hasWorkoutTargets
                                ? "Each axis is normalized to its planned muscle share"
                                : "No planned split found; showing relative recorded focus"}
                        </Text>
                    </View>

                    {overTargetMetrics.length > 0 ? (
                        <View
                            style={styles.workoutWarning}
                            accessible
                            accessibilityRole="alert"
                            accessibilityLabel={`${overTargetNames} above planned workout focus`}
                        >
                            <View style={styles.workoutWarningIcon}>
                                <Ionicons name="warning-outline" size={18} color={colors.danger} />
                            </View>
                            <View style={styles.workoutWarningCopy}>
                                <Text style={styles.workoutWarningTitle}>
                                    Above workout target
                                </Text>
                                <Text style={styles.workoutWarningText}>
                                    {overTargetNames}
                                    {overTargetMetrics.length > 3
                                        ? ` and ${overTargetMetrics.length - 3} more`
                                        : ""}
                                    {overTargetMetrics.length === 1 ? " is" : " are"} above the
                                    planned focus. Review upcoming sessions to rebalance.
                                </Text>
                            </View>
                        </View>
                    ) : null}

                    <View style={styles.metricGrid}>
                        {visibleTileMetrics.map((metric, index) => {
                            const value = clampPercent(metric.value);
                            const target = getWorkoutMetricTarget(metric);
                            const isOverTarget = target !== null && value > target;

                            return (
                                <View
                                    key={`workout-pill-${getMetricRenderKey(metric, index)}`}
                                    style={[
                                        styles.metricPill,
                                        isOverTarget && styles.workoutMetricPillOver,
                                    ]}
                                    accessible
                                    accessibilityLabel={
                                        target === null
                                            ? `${metric.label}, ${value} percent of recorded focus`
                                            : `${metric.label}, ${value} percent, target ${target} percent${isOverTarget ? ", above target" : ""}`
                                    }
                                >
                                    <View style={styles.workoutMetricHeader}>
                                        <Text
                                            style={[
                                                styles.metricLabel,
                                                isOverTarget && styles.workoutMetricLabelOver,
                                            ]}
                                        >
                                            {metric.label}
                                        </Text>
                                        {isOverTarget ? (
                                            <Ionicons name="warning" size={13} color={colors.danger} />
                                        ) : null}
                                    </View>
                                    <View style={styles.metricValueRow}>
                                        <Text
                                            style={[
                                                styles.metricValue,
                                                isOverTarget && styles.workoutMetricValueOver,
                                            ]}
                                        >
                                            {value}%
                                        </Text>
                                        <Text style={styles.metricValueContext}>focus</Text>
                                    </View>
                                    {target !== null ? (
                                        <Text
                                            style={[
                                                styles.workoutMetricTarget,
                                                isOverTarget && styles.workoutMetricTargetOver,
                                            ]}
                                        >
                                            target {target}%
                                        </Text>
                                    ) : null}
                                </View>
                            );
                        })}
                    </View>
                </View>
            )}

            {!hideDetailsButton ? (
                <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityState={{ expanded: effectiveIsExpanded }}
                    accessibilityLabel={
                        canExpandDetails
                            ? "More details"
                            : "More details, Starter Pack required"
                    }
                    accessibilityHint={
                        canExpandDetails
                            ? undefined
                            : "Opens paid access options."
                    }
                    activeOpacity={0.82}
                    style={styles.moreDetailsButton}
                    onPress={() => {
                        if (!canExpandDetails) {
                            onUpgradePress?.();
                            return;
                        }

                        onToggleExpanded();
                    }}
                >
                    <Text style={styles.moreDetailsButtonText}>
                        {effectiveIsExpanded ? "Show less" : "More details"}
                    </Text>
                    {!canExpandDetails ? (
                        <View style={styles.moreDetailsPremiumPill}>
                            <Ionicons
                                name="lock-closed-outline"
                                size={10}
                                color={colors.accent}
                            />
                            <Text style={styles.moreDetailsPremiumPillText}>
                                Starter
                            </Text>
                        </View>
                    ) : (
                        <Ionicons
                            name={effectiveIsExpanded ? "chevron-up" : "chevron-down"}
                            size={16}
                            color={tint}
                        />
                    )}
                </TouchableOpacity>
            ) : null}

            <SequencedBottomSheetModal
                visible={isTimeframePickerOpen}
                onClose={() => setIsTimeframePickerOpen(false)}
                sheetStyle={styles.timeframeSheet}
            >
                {() => (
                    <>
                        <View style={styles.timeframeHandle} />
                        <Text style={styles.timeframeSheetTitle}>Select timeframe</Text>
                        <ScrollView
                            style={styles.timeframeOptionsScroll}
                            contentContainerStyle={styles.timeframeOptionsContent}
                            showsVerticalScrollIndicator={false}
                            bounces={false}
                        >
                        {DETAIL_TIMEFRAME_OPTIONS.map(({ label: timeframe }) => {
                            const isSelected = timeframe === selectedTimeframe;
                            const requiredTier = getDetailTimeframeRequiredTier(timeframe);
                            const isLocked = !canUseDetailTimeframe(
                                accessTier,
                                timeframe
                            );

                            return (
                                <TouchableOpacity
                                    key={timeframe}
                                    accessibilityRole="button"
                                    accessibilityLabel={
                                        isLocked
                                            ? `${timeframe}, ${requiredTier} plan required`
                                            : timeframe
                                    }
                                    accessibilityHint={
                                        isLocked
                                            ? "Opens paid access options."
                                            : undefined
                                    }
                                    activeOpacity={0.82}
                                    style={[
                                        styles.timeframeOption,
                                        isSelected && styles.timeframeOptionSelected,
                                        isLocked && styles.premiumTimeframeOptionLocked,
                                    ]}
                                    onPress={() => {
                                        if (isLocked) {
                                            setIsTimeframePickerOpen(false);
                                            onUpgradePress?.();
                                            return;
                                        }

                                        setSelectedTimeframe(timeframe);
                                        setIsTimeframePickerOpen(false);
                                    }}
                                >
                                    <Text
                                        style={[
                                            styles.timeframeOptionText,
                                            isSelected && styles.timeframeOptionTextSelected,
                                        ]}
                                    >
                                        {timeframe}
                                    </Text>
                                    <View style={styles.premiumTimeframeOptionRight}>
                                        {isLocked ? (
                                            <View style={styles.premiumTimeframePill}>
                                                <Ionicons
                                                    name="lock-closed-outline"
                                                    size={10}
                                                    color={colors.accent}
                                                />
                                                <Text style={styles.premiumTimeframePillText}>
                                                    {requiredTier === "starter"
                                                        ? "Starter"
                                                        : "Premium"}
                                                </Text>
                                            </View>
                                        ) : null}
                                        {isSelected ? (
                                            <Ionicons
                                                name="checkmark-circle"
                                                size={20}
                                                color={colors.accent}
                                            />
                                        ) : null}
                                    </View>
                                </TouchableOpacity>
                            );
                        })}
                        </ScrollView>
                    </>
                )}
            </SequencedBottomSheetModal>
        </View>
    );
}

export default function ProfileScreen({ onTabPress }: ProfileScreenProps) {
    const navigation = useNavigation<NavigationProp>();
    const insets = useSafeAreaInsets();
    const token = useAuthStore((state) => state.accessToken);
    const isHydrated = useAuthStore((state) => state.isHydrated);
    const clearToken = useAuthStore((state) => state.clearToken);
    const colorScheme = useThemeStore((state) => state.scheme);
    const setColorScheme = useThemeStore((state) => state.setScheme);
    const todayDate = getLocalDateKey();
    const profileQuery = useProfileQuery();
    const {
        isFreeUser,
        isPremiumUser,
        hasRevenueCatStarterAccess,
        isRoleLoading,
    } = useAdEligibility();
    const leaderboardQuery = useLeaderboardQuery();
    const workoutSplitsQuery = useWorkoutSplitsQuery();
    const workoutCatalogQuery = useWorkoutCatalogQuery(Boolean(isHydrated && token));
    const workoutHistoryQuery = useWorkoutHistoryQuery(Boolean(isHydrated && token));
    const foodDiaryQuery = useFoodDiaryQuery(todayDate);
    const nutritionSummaryQuery = useNutritionSummaryQuery(todayDate);
    const deleteAccountMutation = useDeleteAccountMutation();
    const editPostMutation = useEditProfilePostMutation();
    const editWorkoutCaptionMutation = useEditWorkoutCaptionMutation();
    const deletePostMutation = useDeleteProfilePostMutation();
    const updateProfileMutation = useUpdateProfileMutation();
    const uploadAvatarMutation = useUploadProfileAvatarMutation();
    const uploadBannerMutation = useUploadProfileBannerMutation();
    const equipFrameMutation = useEquipProfileFrameMutation();
    const updatePrivacyMutation = useUpdatePrivacyMutation();
    const profile = profileQuery.data?.profile ?? null;
    const loading = profileQuery.isLoading;
    const savingPost = editPostMutation.isPending || editWorkoutCaptionMutation.isPending;
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [editingPost, setEditingPost] = useState<Profile["posts"][number] | null>(null);
    const [editTitle, setEditTitle] = useState("");
    const [editDescription, setEditDescription] = useState("");
    const [deletingPostId, setDeletingPostId] = useState<string | null>(null);
    const [postPendingDelete, setPostPendingDelete] = useState<Profile["posts"][number] | null>(null);
    const [isSettingsVisible, setIsSettingsVisible] = useState(false);
    const [isEditProfileVisible, setIsEditProfileVisible] = useState(false);
    const [isMyActivityVisible, setIsMyActivityVisible] = useState(false);
    const [activityPanel, setActivityPanel] = useState<ActivityPanel>("menu");
    const [votedPostItems, setVotedPostItems] = useState<ProfilePostListItem[]>([]);
    const [isVotedPostsLoading, setIsVotedPostsLoading] = useState(false);
    const [votedPostsError, setVotedPostsError] = useState<string | null>(null);
    const [isDeleteAccountVisible, setIsDeleteAccountVisible] = useState(false);
    const [profileNameDraft, setProfileNameDraft] = useState("");
    const [profileEmailDraft, setProfileEmailDraft] = useState("");
    const [isSettingsClosing, setIsSettingsClosing] = useState(false);
    const [isLogoutConfirmationVisible, setIsLogoutConfirmationVisible] = useState(false);
    const [isAuraReminderEnabled, setIsAuraReminderEnabled] = useState(false);
    const [isAuraReminderLoading, setIsAuraReminderLoading] = useState(true);
    const [isAuraReminderUpdating, setIsAuraReminderUpdating] = useState(false);
    const [isPrivateAccount, setIsPrivateAccount] = useState(false);
    const [isExerciseDetailsExpanded, setIsExerciseDetailsExpanded] = useState(false);
    const [isDietDetailsExpanded, setIsDietDetailsExpanded] = useState(false);
    const [auraActivityRange, setAuraActivityRange] = useState<AuraActivityRangeKey>("weekly");
    const [followListKind, setFollowListKind] = useState<FollowKind | null>(null);
    const settingsBackdropOpacity = useRef(new Animated.Value(0)).current;
    const settingsTranslateY = useRef(new Animated.Value(260)).current;
    const [refreshing, setRefreshing] = useState(false);
    const profileFramesQuery = useProfileFramesQuery(isEditProfileVisible);

    useEffect(() => {
        const selectedRange = AURA_ACTIVITY_RANGES.find(
            (range) => range.key === auraActivityRange
        );

        if (isFreeUser && selectedRange?.premium) {
            setAuraActivityRange("weekly");
        }
    }, [auraActivityRange, isFreeUser]);

    useRefreshOnFocus(profileQuery.refetch, Boolean(isHydrated && token));
    useRefreshOnFocus(leaderboardQuery.refetch, Boolean(isHydrated && token));
    useRefreshOnFocus(workoutSplitsQuery.refetch, Boolean(isHydrated && token));
    useRefreshOnFocus(workoutCatalogQuery.refetch, Boolean(isHydrated && token));
    useRefreshOnFocus(workoutHistoryQuery.refetch, Boolean(isHydrated && token));
    useRefreshOnFocus(foodDiaryQuery.refetch, Boolean(isHydrated && token));
    useRefreshOnFocus(nutritionSummaryQuery.refetch, Boolean(isHydrated && token));

    const handleRefresh = useCallback(async () => {
        if (refreshing || !token) return;

        try {
            setRefreshing(true);
            await Promise.all([
                profileQuery.refetch(),
                leaderboardQuery.refetch(),
                workoutSplitsQuery.refetch(),
                workoutCatalogQuery.refetch(),
                workoutHistoryQuery.refetch(),
                foodDiaryQuery.refetch(),
                nutritionSummaryQuery.refetch(),
            ]);
        } finally {
            setRefreshing(false);
        }
    }, [
        foodDiaryQuery,
        nutritionSummaryQuery,
        leaderboardQuery,
        profileQuery,
        refreshing,
        token,
        workoutCatalogQuery,
        workoutHistoryQuery,
        workoutSplitsQuery,
    ]);

    useEffect(() => {
        if (typeof profile?.isPrivate === "boolean") {
            setIsPrivateAccount(profile.isPrivate);
        }
    }, [profile?.isPrivate]);

    useEffect(() => {
        if (!isSettingsVisible) {
            return;
        }

        let isMounted = true;

        const loadAuraReminderStatus = async () => {
            setIsAuraReminderLoading(true);
            const isEnabled = await getAuraReminderStatus();

            if (isMounted) {
                setIsAuraReminderEnabled(isEnabled);
                setIsAuraReminderLoading(false);
            }
        };

        void loadAuraReminderStatus();

        return () => {
            isMounted = false;
        };
    }, [isSettingsVisible]);

    useEffect(() => {
        if (!isSettingsVisible) {
            setIsSettingsClosing(false);
            return;
        }

        setIsSettingsClosing(false);
        settingsBackdropOpacity.setValue(0);
        settingsTranslateY.setValue(260);

        Animated.parallel([
            Animated.timing(settingsBackdropOpacity, {
                toValue: 1,
                duration: 190,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }),
            Animated.timing(settingsTranslateY, {
                toValue: 0,
                duration: 260,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }),
        ]).start();
    }, [isSettingsVisible, settingsBackdropOpacity, settingsTranslateY]);

    const closeSettings = (afterClose?: () => void) => {
        if (isSettingsClosing) return;

        setIsSettingsClosing(true);

        Animated.parallel([
            Animated.timing(settingsBackdropOpacity, {
                toValue: 0,
                duration: 170,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: true,
            }),
            Animated.timing(settingsTranslateY, {
                toValue: 260,
                duration: 220,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: true,
            }),
        ]).start(() => {
            setIsSettingsVisible(false);
            afterClose?.();
        });
    };

    const handleEditProfile = () => {
        setProfileNameDraft(profile?.username ?? "");
        setProfileEmailDraft(profile?.email ?? "");
        closeSettings(() => setIsEditProfileVisible(true));
    };

    const handleThemeToggle = (useDarkTheme: boolean) => {
        void setColorScheme(useDarkTheme ? "dark" : "light");
    };

    const handleRequestLogout = () => {
        closeSettings(() => setIsLogoutConfirmationVisible(true));
    };

    const handleOpenMyActivity = () => {
        setActivityPanel("menu");
        setVotedPostsError(null);
        closeSettings(() => setIsMyActivityVisible(true));
    };

    const handleShowMyVotes = async () => {
        setActivityPanel("votes");
        setVotedPostsError(null);

        if (!token) {
            setVotedPostsError("You must be logged in to view votes.");
            return;
        }

        try {
            setIsVotedPostsLoading(true);
            const response = await getMyVotedPosts(token);

            if (!response.success) {
                setVotedPostsError(response.message || "Could not load voted posts.");
                return;
            }

            setVotedPostItems(
                response.posts.map((post) => ({
                    id: post.id,
                    title: post.title,
                    description: post.description,
                    votes: post.votes,
                    commentsCount: post.commentsCount,
                    showMeta: true,
                    isEdited: getPostEditedState(post.createdAt, post.updatedAt),
                    timeLabel: getPostTimeLabel(post.createdAt),
                    descriptionNumberOfLines: 3,
                }))
            );
        } catch (error) {
            setVotedPostsError(getMutationMessage(error, "Could not load voted posts."));
        } finally {
            setIsVotedPostsLoading(false);
        }
    };

    const handleOpenDeleteAccount = () => {
        closeSettings(() => setIsDeleteAccountVisible(true));
    };

    const handleConfirmDeleteAccount = async () => {
        if (deleteAccountMutation.isPending) return;

        try {
            const response = await deleteAccountMutation.mutateAsync();
            setIsDeleteAccountVisible(false);
            setToastMsg(response.message || "Account deleted");
            queryClient.clear();
            await clearToken();
        } catch (error) {
            setToastMsg(getMutationMessage(error, "Could not delete account."));
        }
    };

    const handleAuraReminderToggle = async (shouldEnable: boolean) => {
        if (isAuraReminderUpdating) return;

        setIsAuraReminderUpdating(true);

        try {
            if (shouldEnable) {
                const hasPermission = await requestNotificationPermission();

                if (!hasPermission) {
                    setIsAuraReminderEnabled(false);
                    setToastMsg("Allow notifications to enable Aurax Fit reminders.");
                    return;
                }

                await createNotificationChannel();
                await startAuraReminderNotification();
                setIsAuraReminderEnabled(true);
                setToastMsg("Aurax Fit reminders enabled.");
                return;
            }

            await stopAuraReminderNotification();
            setIsAuraReminderEnabled(false);
            setToastMsg("Aurax Fit reminders disabled.");
        } catch {
            const currentStatus = await getAuraReminderStatus();
            setIsAuraReminderEnabled(currentStatus);
            setToastMsg("Could not update Aurax Fit reminders. Please try again.");
        } finally {
            setIsAuraReminderUpdating(false);
        }
    };

    const handleAuraReminderTest = async () => {
        if (isAuraReminderUpdating) return;

        setIsAuraReminderUpdating(true);

        try {
            await sendAuraReminderTestNotification();
            setToastMsg("Test notification sent. Check your notification tray.");
        } catch {
            setToastMsg("Test failed. Check notification permission in settings.");
        } finally {
            setIsAuraReminderUpdating(false);
        }
    };

    const handlePrivacyToggle = async (shouldBePrivate: boolean) => {
        if (updatePrivacyMutation.isPending) return;

        setIsPrivateAccount(shouldBePrivate);

        try {
            const response = await updatePrivacyMutation.mutateAsync(shouldBePrivate);
            setIsPrivateAccount(response.isPrivate);
            setToastMsg(response.message);
        } catch {
            setIsPrivateAccount(!shouldBePrivate);
            setToastMsg("Could not update privacy. Please try again.");
        }
    };

    const getMutationMessage = (error: unknown, fallback: string) => {
        if (axios.isAxiosError<{ message?: string }>(error)) {
            return error.response?.data?.message ?? fallback;
        }

        return error instanceof Error ? error.message : fallback;
    };

    const closeEditProfile = () => {
        if (
            updateProfileMutation.isPending ||
            uploadAvatarMutation.isPending ||
            uploadBannerMutation.isPending ||
            equipFrameMutation.isPending
        ) {
            return;
        }

        setIsEditProfileVisible(false);
    };

    const handleSaveProfile = async () => {
        if (!profile) return;

        const username = profileNameDraft.trim();
        const email = profileEmailDraft.trim();

        if (username.length < 3 || !email.includes("@")) {
            setToastMsg("Enter a valid name and email.");
            return;
        }

        try {
            const response = await updateProfileMutation.mutateAsync({
                username,
                email,
            });
            setToastMsg(response.message || "Profile updated");
            setIsEditProfileVisible(false);
        } catch (error) {
            setToastMsg(getMutationMessage(error, "Could not update profile."));
        }
    };

    const handleAvatarPicked = async (payload: ProfileImagePayload) => {
        try {
            const response = await uploadAvatarMutation.mutateAsync(payload);
            setToastMsg(response.message || "Profile avatar updated");
        } catch (error) {
            setToastMsg(getMutationMessage(error, "Could not upload avatar."));
        }
    };

    const handleBannerPicked = async (payload: ProfileImagePayload) => {
        try {
            const response = await uploadBannerMutation.mutateAsync(payload);
            setToastMsg(response.message || "Profile banner updated");
        } catch (error) {
            setToastMsg(getMutationMessage(error, "Could not upload banner."));
        }
    };

    const handleEquipFrame = async (frameId: string | null) => {
        try {
            const response = await equipFrameMutation.mutateAsync(frameId);
            setToastMsg(response.message || "Profile frame updated");
        } catch (error) {
            setToastMsg(getMutationMessage(error, "Could not equip frame."));
        }
    };

    const handleConfirmLogout = async () => {
        queryClient.clear();
        await clearToken();
    };

    const openEditPost = (post: Profile["posts"][number]) => {
        setIsMyActivityVisible(false);
        setEditingPost(post);
        setEditTitle(post.title);
        setEditDescription(post.description);
    };

    const closeEditPost = () => {
        if (savingPost) return;

        setEditingPost(null);
        setEditTitle("");
        setEditDescription("");
    };

    const handleSavePost = async () => {
        if (!token || !editingPost) return;

        const nextTitle = editTitle.trim();
        const nextDescription = editDescription.trim();

        if (editingPost.postType === "workout") {
            try {
                const response = await editWorkoutCaptionMutation.mutateAsync({
                    postId: editingPost.id,
                    caption: editDescription,
                });
                if (!response.success) {
                    setToastMsg(response.message || "Failed to edit workout caption");
                    return;
                }
                setToastMsg("Workout caption updated");
                setEditingPost(null);
                setEditTitle("");
                setEditDescription("");
            } catch (error) {
                setToastMsg(error instanceof Error ? error.message : "Failed to edit workout caption");
            }
            return;
        }

        if (!nextTitle || !nextDescription) {
            setToastMsg("Post title and description are required");
            return;
        }

        try {
            const response = await editPostMutation.mutateAsync({
                postId: editingPost.id,
                data: {
                    title: nextTitle,
                    description: nextDescription,
                },
            });

            if (!response.success) {
                setToastMsg(response.message || "Failed to edit post");
                return;
            }

            setToastMsg("Post updated");
            setEditingPost(null);
            setEditTitle("");
            setEditDescription("");
        } catch (error) {
            console.error("Failed to edit post:", error);
            setToastMsg(error instanceof Error ? error.message : "Failed to edit post");
        }
    };

    const openDeletePost = (post: Profile["posts"][number]) => {
        setIsMyActivityVisible(false);
        setPostPendingDelete(post);
    };

    const closeDeletePost = () => {
        if (deletingPostId) return;

        setPostPendingDelete(null);
    };

    const handleDeletePost = async () => {
        if (!postPendingDelete) return;

        const postId = postPendingDelete.id;
        if (!token || deletingPostId) return;

        try {
            setDeletingPostId(postId);
            const response = await deletePostMutation.mutateAsync(postId);

            if (!response.success) {
                setToastMsg(response.message || "Failed to delete post");
                return;
            }

            setPostPendingDelete(null);
            setToastMsg("Post deleted");
        } catch (error) {
            console.error("Failed to delete post:", error);
            setToastMsg(error instanceof Error ? error.message : "Failed to delete post");
        } finally {
            setDeletingPostId(null);
        }
    };

    if (loading) {
        return (
            <SafeAreaView style={styles.container} edges={["left", "right"]}>
                <SmoothScrollView
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.scrollContainer}
                >
                    <ProfileScreenSkeleton variant="self" />
                </SmoothScrollView>
            </SafeAreaView>
        );
    }

    if (profileQuery.isError && !profile) {
        return (
            <SafeAreaView
                style={[styles.container, { alignItems: "center", justifyContent: "center", padding: 20 }]}
                edges={["left", "right"]}
            >
                <Text style={{ color: colors.danger, textAlign: "center" }}>
                    Could not load profile right now.
                </Text>
            </SafeAreaView>
        );
    }

    const userLevel = Math.max(1, Math.floor(Number(profile?.level) || 1));
    const profileName = profile?.username || "User";
    const avatarInitials = profileName.trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() || "").join("") || "U";
    const currentStreakDays = profile?.currentStreak ?? 0;
    const streakResetsRemaining = profile?.streakResetsRemaining ?? 2;
    const streakResetLabel = profile?.streakResetDate
        ? new Date(`${profile.streakResetDate}T00:00:00`).toLocaleDateString("en-IN", {
            weekday: "short",
            day: "numeric",
            month: "short",
        })
        : "Sunday";
    const recoveryScore = calculateProfileRecoveryScore(
        workoutHistoryQuery.data?.sessions ?? [],
        nutritionSummaryQuery.data,
        foodDiaryQuery.data?.meals ?? []
    );
    const isFreemiumUser = isRoleLoading || isFreeUser;
    const detailAccessTier: DetailAccessTier = isRoleLoading
        ? "free"
        : isPremiumUser
            ? "premium"
            : hasRevenueCatStarterAccess
                ? "starter"
                : "free";
    const selectedAuraActivity = profile?.auraActivity?.[auraActivityRange] ?? null;
    const fallbackExerciseDetail = buildExerciseDetailMetrics(
        workoutSplitsQuery.data?.splits ?? [],
        workoutCatalogQuery.data?.exercises ?? []
    );
    const exerciseDetail = applyExerciseTargets(
        profile?.exerciseDetail ?? fallbackExerciseDetail,
        fallbackExerciseDetail
    );
    const exerciseTimeframeMetrics = applyExerciseTimeframeTargets(
        mapDetailsByTimeframe(profile?.exerciseDetailsByTimeframe),
        fallbackExerciseDetail
    );
    const fallbackDietDetail = buildDietDetailMetrics(
        nutritionSummaryQuery.data,
        foodDiaryQuery.data?.meals ?? []
    );
    const dietDetail = profile?.dietDetail ?? fallbackDietDetail;
    const dietTimeframeMetrics = mapDetailsByTimeframe(profile?.dietDetailsByTimeframe);

    const handleUpgradePress = () => {
        if (onTabPress) {
            onTabPress("Shop");
            return;
        }

        setToastMsg(
            "Starter Pack unlocks 30-day insights; Premium unlocks extended history."
        );
    };

    const handleAuraActivityRangePress = (
        range: (typeof AURA_ACTIVITY_RANGES)[number]
    ) => {
        if (range.premium && isFreemiumUser) {
            handleUpgradePress();
            return;
        }

        setAuraActivityRange(range.key);
    };

    const xpForNextLevel = profile?.xpForNextLevel ?? 100;
    const rawXpPercent = profile && xpForNextLevel > 0
        ? (profile.xp / xpForNextLevel) * 100
        : 0;
    const xpPercent = Number.isFinite(rawXpPercent)
        ? Math.min(100, Math.max(0, rawXpPercent))
        : 0;
    const visibleXpPercent = profile && profile.xp > 0 ? Math.max(xpPercent, 4) : 0;

    const myPostItems: ProfilePostListItem[] = (profile?.posts ?? []).map((post) => {
        return {
            id: post.id,
            title: post.title,
            description: post.description,
            votes: post.votes,
            commentsCount: post.commentsCount,
            showMeta: true,
            isEdited: getPostEditedState(post.createdAt, post.updatedAt),
            timeLabel: getPostTimeLabel(post.createdAt),
            actions: (
                <>
                    <TouchableOpacity
                        style={styles.postActionButton}
                        onPress={() => openEditPost(post)}
                    >
                        <Text style={styles.postActionText}>Edit</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.postActionButton, styles.deletePostButton]}
                        onPress={() => openDeletePost(post)}
                        disabled={deletingPostId === post.id}
                    >
                        <Text style={[styles.postActionText, styles.deletePostText]}>
                            {deletingPostId === post.id ? "Deleting" : "Delete"}
                        </Text>
                    </TouchableOpacity>
                </>
            ),
        };
    });

    const ownedFrames = (profileFramesQuery.data?.frames ?? []).filter((frame) => frame.owned);

    return (
        <SafeAreaView style={styles.container} edges={["left", "right"]}>
            <TopToast
                message={isLogoutConfirmationVisible
                    ? "Are you sure you want to logout?"
                    : toastMsg}
                onHide={() => {
                    setIsLogoutConfirmationVisible(false);
                    setToastMsg(null);
                }}
                actions={isLogoutConfirmationVisible
                    ? [
                        {
                            label: "Cancel",
                            variant: "secondary",
                            onPress: () => undefined,
                        },
                        {
                            label: "Confirm",
                            variant: "danger",
                            onPress: () => {
                                void handleConfirmLogout();
                            },
                        },
                    ]
                    : undefined}
            />
            <SmoothScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContainer}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => void handleRefresh()}
                        tintColor={colors.accent}
                        colors={[colors.accent]}
                    />
                }
            >
                <View style={styles.profileSocialGroup}>
                    <ProfileCard
                        username={profileName}
                        role={profile?.role}
                        avatarUrl={profile?.avatarUrl}
                        bannerUrl={profile?.bannerUrl}
                        activeFrame={profile?.activeFrame}
                        initials={avatarInitials}
                        level={userLevel}
                        streak={profile?.currentStreak ?? 0}
                        rightAction={
                            <TouchableOpacity
                                accessibilityLabel="Open profile settings"
                                accessibilityRole="button"
                                activeOpacity={0.84}
                                style={styles.settingsButton}
                                onPress={() => navigation.navigate("SettingsScreen")}
                            >
                                <Ionicons name="settings-outline" size={18} color={colors.accent} />
                            </TouchableOpacity>
                        }
                    />

                    <View style={styles.followStats}>
                        <TouchableOpacity
                            style={styles.followStatButton}
                            accessibilityRole="button"
                            accessibilityLabel={`View ${profile?.followersCount ?? 0} followers`}
                            onPress={() => setFollowListKind("followers")}
                        >
                            <Text style={styles.followStatValue}>{profile?.followersCount ?? 0}</Text>
                            <Text style={styles.followStatLabel}>Followers</Text>
                        </TouchableOpacity>
                        <View style={styles.followStatDivider} />
                        <TouchableOpacity
                            style={styles.followStatButton}
                            accessibilityRole="button"
                            accessibilityLabel={`View ${profile?.followingCount ?? 0} following`}
                            onPress={() => setFollowListKind("following")}
                        >
                            <Text style={styles.followStatValue}>{profile?.followingCount ?? 0}</Text>
                            <Text style={styles.followStatLabel}>Following</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.rankingSection}>
                        <Text style={styles.rankingTitle}>Your Ranking</Text>
                        <View style={styles.rankingStats}>
                            {([
                                ["Daily", "daily"],
                                ["Weekly", "weekly"],
                                ["Monthly", "monthly"],
                            ] as const).map(([label, period], index) => {
                                const ranking = leaderboardQuery.data?.data[period].currentUser;

                                return (
                                    <React.Fragment key={period}>
                                        {index > 0 ? <View style={styles.rankingDivider} /> : null}
                                        <TouchableOpacity
                                            accessibilityRole="button"
                                            accessibilityLabel={`Open ${label.toLowerCase()} ranking`}
                                            activeOpacity={0.75}
                                            style={styles.rankingStat}
                                            onPress={() => navigation.navigate("RankingLeaderboard", { period })}
                                        >
                                            <Text style={styles.rankingValue}>
                                                {ranking ? `#${ranking.rank}` : "--"}
                                            </Text>
                                            <Text style={styles.rankingLabel}>{label}</Text>
                                            <Text style={styles.rankingScore}>
                                                {ranking
                                                    ? `${ranking.aura.toLocaleString()} Aura`
                                                    : leaderboardQuery.isError
                                                        ? "Unavailable"
                                                        : "Loading"}
                                            </Text>
                                        </TouchableOpacity>
                                    </React.Fragment>
                                );
                            })}
                        </View>
                    </View>
                </View>

                <View style={styles.xpWrap}>
                    <View style={styles.xpLabel}>
                        <Text style={styles.xpText}>Profile Progress</Text>
                        <Text style={styles.xpValue}>
                            {profile?.xp ?? 0} / {xpForNextLevel} Aura
                        </Text>
                    </View>
                    <View style={styles.xpTrack}>
                        <View style={[styles.xpFill, { width: `${visibleXpPercent}%` as any }]} />
                    </View>
                </View>

                <View style={styles.miniGrid}>
                    <View style={styles.miniCard}>
                        <Text style={styles.cardLabel}>Recovery Score</Text>
                        <Text style={styles.cardValue}>{recoveryScore}</Text>
                        <View style={styles.miniTrack}>
                            <View style={[styles.miniFill, { width: `${recoveryScore}%` as any }]} />
                        </View>
                        <Text style={styles.subText}>workout + food recovery</Text>
                    </View>
                    <View style={styles.miniCard}>
                        <Text style={styles.cardLabel}>Daily Streak</Text>
                        <Text style={styles.cardValue}>{currentStreakDays}</Text>
                        <Text style={styles.subText}>days in a row</Text>
                        <Text style={styles.subText}>
                            {streakResetsRemaining} reset{streakResetsRemaining === 1 ? "" : "s"} left · resets {streakResetLabel}
                        </Text>
                    </View>
                </View>

                <DetailChartCard
                    title="Exercise Detail"
                    subtitle="Recorded muscle focus"
                    tint={colors.accent}
                    fill={colors.accentSoft}
                    metrics={exerciseDetail.metrics}
                    expandedMetrics={exerciseDetail.expandedMetrics}
                    timeframeMetrics={exerciseTimeframeMetrics}
                    visualization="workout-radar"
                    isExpanded={isExerciseDetailsExpanded}
                    onToggleExpanded={() => setIsExerciseDetailsExpanded((current) => !current)}
                    accessTier={detailAccessTier}
                    onUpgradePress={handleUpgradePress}
                    showOnlyExpandedMetricsWhenExpanded
                />

                <DetailChartCard
                    title="Diet Detail"
                    subtitle="Goal-normalized nutrition balance"
                    tint={colors.accent}
                    fill={colors.accentSoft}
                    metrics={dietDetail.metrics}
                    expandedMetrics={dietDetail.expandedMetrics}
                    timeframeMetrics={dietTimeframeMetrics}
                    visualization="nutrition-radar"
                    isExpanded={isDietDetailsExpanded}
                    onToggleExpanded={() => setIsDietDetailsExpanded((current) => !current)}
                    accessTier={detailAccessTier}
                    onUpgradePress={handleUpgradePress}
                />

                <View style={styles.chartCard}>
                    <View style={styles.chartHeader}>
                        <View>
                            <Text style={styles.chartTitle}>Aura Earned</Text>
                            <Text style={styles.auraActivitySubtitle}>UTC activity history</Text>
                        </View>
                        <Text style={styles.chartSub}>
                            {(selectedAuraActivity?.totalAura ?? 0).toLocaleString()} Aura
                        </Text>
                    </View>

                    <View style={styles.auraActivityTabs}>
                        {AURA_ACTIVITY_RANGES.map((range) => {
                            const isSelected = auraActivityRange === range.key;
                            const isLocked = range.premium && isFreemiumUser;

                            return (
                                <TouchableOpacity
                                    key={range.key}
                                    accessibilityRole="button"
                                    accessibilityLabel={`${range.label} Aura activity${isLocked ? ", premium" : ""}`}
                                    activeOpacity={0.82}
                                    style={[
                                        styles.auraActivityTab,
                                        isSelected && styles.auraActivityTabSelected,
                                    ]}
                                    onPress={() => handleAuraActivityRangePress(range)}
                                >
                                    {isLocked ? (
                                        <Ionicons name="lock-closed" size={10} color={colors.warning} />
                                    ) : null}
                                    <Text
                                        style={[
                                            styles.auraActivityTabText,
                                            isSelected && styles.auraActivityTabTextSelected,
                                            isLocked && styles.auraActivityTabTextLocked,
                                        ]}
                                    >
                                        {range.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    {selectedAuraActivity ? (
                        <AuraEarnedLineChart points={selectedAuraActivity.points} />
                    ) : (
                        <View style={styles.auraActivityUnavailable}>
                            <Ionicons name="lock-closed" size={18} color={colors.warning} />
                            <Text style={styles.auraActivityUnavailableText}>
                                Activate a Coin Pass to unlock this history.
                            </Text>
                        </View>
                    )}
                </View>

            </SmoothScrollView>

            <Modal
                visible={Boolean(editingPost)}
                transparent
                animationType="fade"
                onRequestClose={closeEditPost}
            >
                <View style={styles.modalBackdrop}>
                    <View style={styles.editModalCard}>
                        <Text style={styles.editModalTitle}>
                            {editingPost?.postType === "workout" ? "Edit Workout Caption" : "Edit Post"}
                        </Text>
                        <Text style={styles.editFieldLabel}>Tag</Text>
                        {editingPost?.postType === "workout" ? (
                            <View style={styles.editTagSelector}>
                                <Text style={styles.editFieldLabel}>Workout (locked)</Text>
                            </View>
                        ) : (
                            <View style={styles.editTagSelector}>
                                <TagSelector
                                    options={POST_TAGS}
                                    value={editTitle || null}
                                    onChange={setEditTitle}
                                    disabled={savingPost}
                                />
                            </View>
                        )}
                        <TextInput
                            value={editDescription}
                            onChangeText={setEditDescription}
                            placeholder={editingPost?.postType === "workout" ? "Workout caption" : "Post description"}
                            placeholderTextColor={colors.textSecondary}
                            style={[styles.editInput, { minHeight: 112, textAlignVertical: "top" }]}
                            multiline
                            maxLength={editingPost?.postType === "workout" ? 500 : undefined}
                            editable={!savingPost}
                        />
                        {editingPost?.postType === "workout" ? (
                            <Text style={styles.editFieldLabel}>{editDescription.length}/500</Text>
                        ) : null}
                        <View style={styles.editActions}>
                            <TouchableOpacity style={styles.cancelEditButton} onPress={closeEditPost} disabled={savingPost}>
                                <Text style={styles.cancelEditText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.saveEditButton, savingPost && styles.saveEditButtonDisabled]}
                                onPress={() => void handleSavePost()}
                                disabled={savingPost}
                            >
                                <Text style={styles.saveEditText}>{savingPost ? "Saving..." : "Save"}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            {profile ? (
                <FollowListModal
                    visible={followListKind !== null}
                    token={token}
                    userId={profile.id}
                    kind={followListKind ?? "followers"}
                    onClose={() => setFollowListKind(null)}
                    onUserPress={(followUserItem) => {
                        setFollowListKind(null);
                        if (followUserItem.userId !== profile.id) {
                            navigation.navigate("UserProfile", {
                                userId: followUserItem.userId,
                                username: followUserItem.username,
                            });
                        }
                    }}
                />
            ) : null}

        </SafeAreaView>
    );
}
