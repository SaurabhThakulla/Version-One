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
import ProfileCard from "../../components/profile/ProfileCard";
import ProfileScreenSkeleton from "../../components/profile/ProfileScreenSkeleton";
import FollowListModal from "../../components/profile/FollowListModal";
import SequencedBottomSheetModal from "../../components/ui/SequencedBottomSheetModal";
import { useAuthStore } from "../../store/authStore";
import { useThemeStore } from "../../store/themeStore";
import type {
    AuraActivityRangeKey,
    Profile,
    ProfileDetailMetricsByTimeframe,
    ProfileDetailTimeframe,
} from "../../api/profile";
import { FoodDiaryMeal, NutritionSummaryResponse } from "../../api/foodDiary";
import type {
    CompletedWorkoutSession,
    CompletedWorkoutSet,
    WorkoutCatalogExercise,
    WorkoutSplit,
} from "../../api/workout";
import { isPendingSessionId } from "../../db/offlineWorkout";
import { useProfileQuery } from "../../hooks/queries/useProfileQuery";
import { useLeaderboardQuery } from "../../hooks/queries/useLeaderboardQuery";
import { useFoodDiaryQuery, useNutritionSummaryQuery } from "../../hooks/queries/useFoodDiaryQuery";
import { useWorkoutCatalogQuery, useWorkoutHistoryQuery, useWorkoutSplitsQuery } from "../../hooks/queries/useWorkoutQuery";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import { useAdEligibility } from "../../hooks/useAdEligibility";
import {
    useDeleteAccountMutation,
    useUpdatePrivacyMutation,
} from "../../hooks/mutations/useProfileMutation";
import { queryClient } from "../../lib/queryClient";
import { colors } from "../../styling/theme";
import {
    GLOBAL_DAILY_NUTRIENT_TARGETS,
    GLOBAL_MACRO_TARGET_SHARES,
    type GlobalDailyNutrientTargetKey,
} from "../../constants/nutritionTargets";
import type { MainTabKey, RootStackParamList } from "../../types/types";
import {
    BASE_CHART_SIZE,
    NUTRITION_GOAL_RING_RATIO,
    RADAR_LABEL_RADIUS,
    RADAR_RADIUS,
    RADAR_RING_RATIOS,
    WORKOUT_TARGET_RING_RATIO,
    clampPercent,
    getChartLabelPlacement,
    getChartLabelText,
    getChartPoint,
    getBalancedChildShare,
    getChartSize,
    getEstimatedChildWeights,
    getNutritionMetricBar,
    getNutritionVisualRatio,
    getWorkoutGoalLabel,
    getWorkoutMetricBar,
    getWorkoutMetricTarget,
    getMetricGoalLabel as resolveMetricGoalLabel,
    getWorkoutRadarVisualRatio,
    getMetricScoring as resolveMetricScoring,
    getMetricTarget as resolveMetricTarget,
    getMetricValueContext as resolveMetricValueContext,
    getNutritionBalanceScore as resolveNutritionBalanceScore,
    isOverNutritionLimit as resolveIsOverNutritionLimit,
    type DetailVisualization,
    type ProfileMetric,
} from "./profileRadarGeometry";

export type { ProfileMetric };
import type { FollowKind } from "../../api/follows";
import ShareSheet from "../../components/share/ShareSheet";
import {
    buildDietSharePayload,
    buildExerciseSharePayload,
} from "../../components/share/sharePayloads";
import type { SharePayload } from "../../components/share/shareTypes";
import { calculateStreakStatus } from "../../utils/workoutStats";


type DetailTimeframe = "Last week" | "Last month" | "Last 3 months" | "Last year" | "Lifetime";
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
    /**
     * Opens the share sheet for this card with the selected timeframe and metrics.
     */
    onSharePress?: (timeframe: DetailTimeframe, metrics: ProfileMetric[]) => void;
};

type ProfileScreenProps = {
    onTabPress?: (tab: MainTabKey) => void;
};

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;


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

/** Outline of the plotted shape on both webs. Thin enough that the shape reads
 *  as an outline over the rings rather than a band of its own — and one number,
 *  so the diet and exercise webs cannot drift apart again. */
const RADAR_SHAPE_STROKE_WIDTH = 1.4;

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
/** The sub-muscles a parent group's unattributed work is spread across. Only
 *  the canonical ones: those are the rows the breakdown always renders. */
const CANONICAL_CHILDREN_BY_PARENT = CHILD_MUSCLE_LABELS.reduce<Record<string, string[]>>(
    (acc, label) => {
        const parent = CHILD_PARENT_BY_LABEL[label];
        if (parent) {
            (acc[parent] ??= []).push(label);
        }

        return acc;
    },
    {}
);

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

const clampRecoveryScore = (value: number) => Math.max(30, Math.min(100, Math.round(value)));
const RECOVERY_LOOKBACK_DAYS = 7;
const RECOVERY_LOOKBACK_MS = RECOVERY_LOOKBACK_DAYS * 24 * 60 * 60 * 1000;

// The radar's scoring and geometry live in profileRadarGeometry so they can be
// exercised by the node test runner. These thin wrappers bind the app's macro
// target shares once, so the call sites below read the same as before.
const getMetricScoring = (metric: ProfileMetric) =>
    resolveMetricScoring(metric, GLOBAL_MACRO_TARGET_SHARES);
const getMetricTarget = (metric: ProfileMetric) =>
    resolveMetricTarget(metric, GLOBAL_MACRO_TARGET_SHARES);
const isOverNutritionLimit = (metric: ProfileMetric) =>
    resolveIsOverNutritionLimit(metric, GLOBAL_MACRO_TARGET_SHARES);
const getNutritionBalanceScore = (metric: ProfileMetric) =>
    resolveNutritionBalanceScore(metric, GLOBAL_MACRO_TARGET_SHARES);
const getMetricValueContext = (
    metric: ProfileMetric,
    visualization: DetailVisualization
) => resolveMetricValueContext(metric, visualization, GLOBAL_MACRO_TARGET_SHARES);
const getMetricGoalLabel = (metric: ProfileMetric) =>
    resolveMetricGoalLabel(metric, GLOBAL_MACRO_TARGET_SHARES);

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

// Left uncapped on purpose. The web itself clamps at the outer ring, but the
// readout below it needs to be able to say "180% of limit" — capping here made
// a triple-sodium day indistinguishable from hitting the limit exactly.
function percentOfTarget(value: number, target: number) {
    if (!target) {
        return 0;
    }

    return Math.round(Math.max((value / target) * 100, 0));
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
    // The user's own targets where they set one, app defaults elsewhere. Older
    // servers only send the defaults.
    const nutrientTargets = nutritionSummary?.nutrientTargets
        ?? nutritionSummary?.globalNutrientTargets
        ?? GLOBAL_DAILY_NUTRIENT_TARGETS;

    const expandedMetrics = EXPANDED_DIET_NUTRIENTS.map((nutrient) => ({
        label: nutrient.label,
        value: percentOfTarget(
            sumNutrientValue(meals, nutrient.group, String(nutrient.key)),
            nutrientTargets[nutrient.key]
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
        const plannedByLabel = new Map(
            plannedMetrics.map((metric) => [metric.label, metric])
        );

        return actualMetrics.map((metric) => {
            const plan = plannedByLabel.get(metric.label);

            return {
                ...metric,
                target: plan ? clampPercent(plan.value) : 0,
                targetSource: plan?.targetSource ?? "planned",
            };
        });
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

/**
 * Muscle name to one of the six groups, learned from the catalogue itself.
 *
 * `CHILD_PARENT_BY_LABEL` only knows the muscles that existed when it was
 * written, and the label path has nothing but a name to go on -- a snapshot
 * records the exercise's own target muscle, not the muscle row behind it. Every
 * muscle added to the catalogue since (Hip Flexors, Adductors, Abductors)
 * therefore reached no group at all: the work still counted toward the total and
 * then appeared on none of the six spokes, so a session made of those exercises
 * was missing from the web while the history went on listing it in full.
 */
function buildParentLabelByMuscleName(catalogExercises: WorkoutCatalogExercise[]) {
    const parentByName = new Map<string, string>();

    catalogExercises.forEach((exercise) => {
        exercise.targets.forEach((target) => {
            const muscle = target.muscleGroup;
            const muscleName = muscle.name?.trim();
            const parentLabel = muscle.parentSlug
                ? PARENT_MUSCLE_LABEL_BY_SLUG[muscle.parentSlug]
                : PARENT_MUSCLE_LABEL_BY_SLUG[muscle.slug];

            if (muscleName && parentLabel) {
                parentByName.set(muscleName, parentLabel);
            }
        });
    });

    return parentByName;
}

/** One exercise's contribution to the breakdown: which muscles it works, and
 *  how much of it there was. The same shape whether it was planned or done. */
type MuscleWeightEntry = {
    exerciseCatalogId: string | null;
    targetMuscle: string;
    weight: number;
};

/**
 * Muscle shares from a list of exercises, however they were sourced.
 *
 * The plan and the history are attributed identically — same catalog lookup,
 * same fallback to the exercise's own target muscle — so the recorded web and
 * the dashed target ring are always measured the same way. Only the weights
 * differ: planned volume for one, logged volume for the other.
 *
 * `withReferenceShare` is for the plan only. Filling in a balanced share for a
 * muscle the split ignores gives it something to be measured against; doing the
 * same on the recorded side would invent volume the user never lifted.
 */
function buildMuscleDetailMetrics(
    entries: MuscleWeightEntry[],
    catalogExercises: WorkoutCatalogExercise[],
    withReferenceShare: boolean
) {
    const parentCounts = new Map<string, number>();
    const childCounts = new Map<string, number>();
    const parentByChild = new Map<string, string>();
    const catalogById = new Map(catalogExercises.map((exercise) => [exercise.id, exercise]));
    const parentLabelByMuscleName = buildParentLabelByMuscleName(catalogExercises);
    let totalWeight = 0;

    const addChild = (childLabel: string | null | undefined, parentLabel: string | undefined, weight: number) => {
        const normalized = childLabel?.trim();
        if (!normalized) {
            return;
        }

        addMetricValue(childCounts, normalized, weight);
        if (parentLabel) {
            parentByChild.set(normalized, parentLabel);
        }
    };

    entries.forEach((entry) => {
        const exerciseWeight = entry.weight;
        if (exerciseWeight <= 0) {
            return;
        }

        const catalogExercise = entry.exerciseCatalogId
            ? catalogById.get(entry.exerciseCatalogId)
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
                    addChild(muscle.name, parentLabel, weight);
                }
                totalWeight += weight;
            });
            return;
        }

        const targetLabel = entry.targetMuscle?.trim();
        if (!targetLabel) {
            return;
        }

        if (PARENT_MUSCLE_LABELS.includes(targetLabel)) {
            addMetricValue(parentCounts, targetLabel, exerciseWeight);
        } else {
            const parentLabel = CHILD_PARENT_BY_LABEL[targetLabel]
                ?? parentLabelByMuscleName.get(targetLabel);
            addChild(targetLabel, parentLabel, exerciseWeight);
            addMetricValue(parentCounts, parentLabel, exerciseWeight);
        }
        totalWeight += exerciseWeight;
    });

    const estimatedChildWeights = getEstimatedChildWeights(
        parentCounts,
        childCounts,
        parentByChild,
        CANONICAL_CHILDREN_BY_PARENT
    );
    const safeTotal = Math.max(totalWeight, 1);
    const toShare = (weight: number) => Math.round((weight / safeTotal) * 100);
    const toParentMetric = (label: string): ProfileMetric => ({
        label,
        value: toShare(parentCounts.get(label) ?? 0),
        scoring: "distribution",
    });
    const toChildMetric = (label: string): ProfileMetric => {
        const named = childCounts.get(label) ?? 0;
        const estimated = estimatedChildWeights.get(label) ?? 0;
        const share = toShare(named + estimated);

        if (share > 0) {
            return {
                label,
                value: share,
                scoring: "distribution",
                ...(estimated > 0 ? { targetSource: "estimated" as const } : {}),
            };
        }

        // Nothing reached this muscle: its parent has no planned work, or every
        // unit of that work already named a sibling. A balanced reference share
        // gives it a number to be measured against, so a neglected head reads as
        // neglected rather than as having no goal worth stating. Only once there
        // is a plan to be neglecting — with no split at all the card falls back
        // to relative recorded focus, and inventing goals would pre-empt it.
        const reference = withReferenceShare && totalWeight > 0
            ? getBalancedChildShare(label, CHILD_PARENT_BY_LABEL, CANONICAL_CHILDREN_BY_PARENT)
            : 0;

        return reference > 0
            ? { label, value: reference, scoring: "distribution", targetSource: "reference" as const }
            : { label, value: 0, scoring: "distribution" };
    };

    const knownLabels = new Set([...PARENT_MUSCLE_LABELS, ...CHILD_MUSCLE_LABELS]);
    const dynamicLabels = Array.from(childCounts.keys())
        .filter((label) => !knownLabels.has(label))
        .sort((left, right) => (childCounts.get(right) ?? 0) - (childCounts.get(left) ?? 0));

    return {
        metrics: PARENT_MUSCLE_LABELS.map(toParentMetric),
        expandedMetrics: [...CHILD_MUSCLE_LABELS, ...dynamicLabels].map(toChildMetric),
    };
}

function buildExerciseDetailMetrics(
    splits: WorkoutSplit[],
    catalogExercises: WorkoutCatalogExercise[]
) {
    return buildMuscleDetailMetrics(
        splits.flatMap((split) =>
            split.exercises.map((exercise) => ({
                exerciseCatalogId: exercise.exerciseCatalogId,
                targetMuscle: exercise.targetMuscle,
                weight: getPlannedExerciseWeight(exercise.sets),
            }))
        ),
        catalogExercises,
        true
    );
}

/** Volume actually lifted in a session's exercise, falling back to reps and
 *  then sets so a bodyweight or cardio entry still counts as work done. */
function getRecordedExerciseWeight(sets: CompletedWorkoutSet[]) {
    const completed = sets.filter((set) => set.completed !== false);
    const volume = completed.reduce(
        (sum, set) => sum + Math.max(set.reps, 0) * Math.max(set.weight, 0),
        0
    );
    if (volume > 0) {
        return volume;
    }

    const reps = completed.reduce((sum, set) => sum + Math.max(set.reps, 0), 0);
    return reps > 0 ? reps : completed.length;
}

const getSessionDateKey = (session: CompletedWorkoutSession) =>
    session.activityDate
    ?? (session.finishedAt ?? session.startedAt
        ? getLocalDateKey(new Date(session.finishedAt ?? session.startedAt))
        : null);

/**
 * The recorded side of the exercise card, from the workout history.
 *
 * The server computes this too, but only from muscle-impact rows it writes
 * itself — a session logged offline, or one whose exercises never produced
 * impacts, comes back empty, and the card then had nothing to draw despite a
 * finished workout sitting in the history. The snapshot already carries the
 * exercises and their completed sets, so the same attribution can be run here.
 */
function buildRecordedExerciseDetailMetrics(
    sessions: CompletedWorkoutSession[],
    catalogExercises: WorkoutCatalogExercise[]
) {
    return buildMuscleDetailMetrics(
        sessions.flatMap((session) =>
            (session.snapshot?.exercises ?? []).map((exercise) => ({
                exerciseCatalogId: exercise.exerciseCatalogId,
                targetMuscle: exercise.targetMuscle,
                weight: getRecordedExerciseWeight(exercise.sets),
            }))
        ),
        catalogExercises,
        false
    );
}

/** Whether a breakdown has anything to draw. An all-zero payload renders as an
 *  empty card, which is indistinguishable from having no data at all. */
function hasRecordedMetrics(details: DetailChartMetrics | undefined) {
    return Boolean(details) && [...details!.metrics, ...details!.expandedMetrics]
        .some((metric) => clampPercent(metric.value) > 0);
}

const RANGED_DETAIL_TIMEFRAME_DAYS: Record<Exclude<DetailTimeframe, "Lifetime">, number> = {
    "Last week": 7,
    "Last month": 30,
    "Last 3 months": 90,
    "Last year": 365,
};

function buildRecordedExerciseTimeframeMetrics(
    sessions: CompletedWorkoutSession[],
    catalogExercises: WorkoutCatalogExercise[]
): Partial<Record<DetailTimeframe, DetailChartMetrics>> {
    const todayKey = getLocalDateKey();

    return DETAIL_TIMEFRAME_OPTIONS.reduce<Partial<Record<DetailTimeframe, DetailChartMetrics>>>(
        (acc, { label }) => {
            if (label === "Lifetime") {
                acc[label] = buildRecordedExerciseDetailMetrics(sessions, catalogExercises);
                return acc;
            }

            const days = RANGED_DETAIL_TIMEFRAME_DAYS[label];
            const start = new Date();
            start.setDate(start.getDate() - (days - 1));
            const startKey = getLocalDateKey(start);
            const inRange = sessions.filter((session) => {
                const dateKey = getSessionDateKey(session);
                return dateKey !== null && dateKey >= startKey && dateKey <= todayKey;
            });

            acc[label] = buildRecordedExerciseDetailMetrics(inRange, catalogExercises);
            return acc;
        },
        {}
    );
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
    onSharePress,
}: DetailChartCardProps) {
    const insets = useSafeAreaInsets();
    const [availableWidth, setAvailableWidth] = useState(0);
    const size = getChartSize(availableWidth);
    const chartScale = size / BASE_CHART_SIZE;
    const center = size / 2;
    const canExpandDetails = accessTier !== "free";
    const effectiveIsExpanded = canExpandDetails && isExpanded;
    const radius = (effectiveIsExpanded
        ? RADAR_RADIUS.expanded
        : RADAR_RADIUS.collapsed) * chartScale;
    const labelRadius = (effectiveIsExpanded
        ? RADAR_LABEL_RADIUS.expanded
        : RADAR_LABEL_RADIUS.collapsed) * chartScale;
    // Not scaled with the canvas — below 9pt the spoke labels stop being
    // readable regardless of how much room the web has.
    const labelFontSize = effectiveIsExpanded ? 9 : 11;
    const [selectedTimeframe, setSelectedTimeframe] =
        useState<DetailTimeframe>(() =>
            accessTier === "free"
                ? FREE_DETAIL_TIMEFRAME
                : PAID_DETAIL_TIMEFRAME
        );
    const [isTimeframePickerOpen, setIsTimeframePickerOpen] = useState(false);
    const [isCardCollapsed, setIsCardCollapsed] = useState(true);
    const [inspectedLabel, setInspectedLabel] = useState<string | null>(null);
    const activeTimeframeMetrics = timeframeMetrics?.[selectedTimeframe];
    const activeMetrics = activeTimeframeMetrics?.metrics ?? metrics;
    const activeExpandedMetrics = activeTimeframeMetrics?.expandedMetrics ?? expandedMetrics;
    // The web and the tiles show the same axes, and every canonical muscle is
    // among them however quiet the period was. A sub-muscle with neither
    // recorded volume nor a planned share is not noise: "not trained" is
    // exactly the answer someone opening the breakdown came for, and a list
    // that changes length between periods cannot be read as a checklist of
    // what the plan is missing.
    const graphMetrics = effectiveIsExpanded
        ? showOnlyExpandedMetricsWhenExpanded
            ? activeExpandedMetrics
            : getUniqueMetricsByLabel([...activeMetrics, ...activeExpandedMetrics])
        : activeMetrics;
    const total = graphMetrics.length;
    const hasGraphData = graphMetrics.some((metric) => clampPercent(metric.value) > 0);
    const nutritionRadarPoints = graphMetrics
        .map((metric, index) => {
            const score = hasGraphData ? getNutritionBalanceScore(metric) : 0;
            const visualRatio = getNutritionVisualRatio(score);
            return {
                ...getChartPoint(index, total, radius * visualRatio, center),
                score,
            };
        });
    const nutritionGoalRingPoints = graphMetrics
        .map((_, index) => getChartPoint(
            index,
            total,
            radius * NUTRITION_GOAL_RING_RATIO,
            center
        ))
        .map((point) => `${point.x},${point.y}`)
        .join(" ");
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
        const targetRatio = target === null || target <= 0
            ? null
            : WORKOUT_TARGET_RING_RATIO;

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
    const workoutTargetShapePoints = graphMetrics
        .map((_, index) => getChartPoint(
            index,
            total,
            radius * WORKOUT_TARGET_RING_RATIO,
            center
        ))
        .map((point) => `${point.x},${point.y}`)
        .join(" ");
    useEffect(() => {
        if (!canUseDetailTimeframe(accessTier, selectedTimeframe)) {
            setSelectedTimeframe(
                accessTier === "free"
                    ? FREE_DETAIL_TIMEFRAME
                    : PAID_DETAIL_TIMEFRAME
            );
        }
    }, [accessTier, selectedTimeframe]);
    // The spokes change when the period or the expanded view does, so a stale
    // selection would point at an axis that is no longer on the web.
    useEffect(() => {
        setInspectedLabel(null);
    }, [selectedTimeframe, effectiveIsExpanded]);

    return (
        <View style={styles.detailCard}>
            <View style={styles.detailHeader}>
                <View>
                    <Text style={styles.detailTitle}>{title}</Text>
                    <Text style={styles.detailSubtitle}>{subtitle}</Text>
                </View>
                <View style={styles.detailHeaderActions}>
                    <View style={[styles.detailBadge, { borderColor: tint }]}>
                        <Text style={[styles.detailBadgeText, { color: tint }]}>Live</Text>
                    </View>
                    {onSharePress ? (
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel={`Share ${title}`}
                            accessibilityHint="Opens a preview of the card so you can download it."
                            activeOpacity={0.82}
                            style={styles.collapseCardButton}
                            onPress={() => onSharePress(selectedTimeframe, graphMetrics)}
                        >
                            <Ionicons
                                name="share-social-outline"
                                size={16}
                                color={colors.text}
                            />
                        </TouchableOpacity>
                    ) : null}
                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityState={{ expanded: !isCardCollapsed }}
                        accessibilityLabel={isCardCollapsed ? `Expand ${title}` : `Collapse ${title}`}
                        activeOpacity={0.82}
                        style={styles.collapseCardButton}
                        onPress={() => {
                            if (!isCardCollapsed) {
                                setIsTimeframePickerOpen(false);
                            }
                            setIsCardCollapsed((current) => !current);
                        }}
                    >
                        <Ionicons
                            name={isCardCollapsed ? "chevron-down" : "chevron-up"}
                            size={16}
                            color={colors.text}
                        />
                    </TouchableOpacity>
                </View>
            </View>

            {isCardCollapsed ? null : (
                <>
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
                    onLayout={(event) => setAvailableWidth(event.nativeEvent.layout.width)}
                    accessible
                    accessibilityLabel="Nutrition balance radar normalized against each goal"
                >
                    {hasGraphData ? (
                        <Svg width={size} height={size}>
                            {RADAR_RING_RATIOS.map((ring) => {
                                const points = graphMetrics
                                    .map((_, index) => {
                                        const point = getChartPoint(index, total, radius * ring, center);
                                        return `${point.x},${point.y}`;
                                    })
                                    .join(" ");
                                const isOuter = ring === 1;
                                // 0.75 is where the goal ring is drawn instead.
                                if (ring === NUTRITION_GOAL_RING_RATIO) {
                                    return null;
                                }

                                return (
                                    <Polygon
                                        key={ring}
                                        points={points}
                                        fill="transparent"
                                        stroke={isOuter ? colors.borderStrong : colors.borderSoft}
                                        strokeWidth={isOuter ? 1.2 : 1}
                                    />
                                );
                            })}
                            {/* 100% of every goal and limit, so the band outside
                                it reads as one thing: past the limit. */}
                            <Polygon
                                points={nutritionGoalRingPoints}
                                fill="transparent"
                                stroke={colors.textMuted}
                                strokeWidth={1.6}
                                strokeDasharray="6 5"
                            />
                            <SvgText
                                x={center}
                                y={center - radius * NUTRITION_GOAL_RING_RATIO - 4}
                                fill={colors.textMuted}
                                fontSize={8}
                                fontWeight="700"
                                textAnchor="middle"
                            >
                                goal
                            </SvgText>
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
                                const isOverLimit = isOverNutritionLimit(metric);
                                const isInspected = metric.label === inspectedLabel;

                                return (
                                    <React.Fragment key={`axis-${metricKey}`}>
                                        <Line
                                            x1={center}
                                            y1={center}
                                            x2={edge.x}
                                            y2={edge.y}
                                            stroke={isInspected
                                                ? (isOverLimit ? colors.danger : tint)
                                                : colors.borderSoft}
                                            strokeWidth={isInspected ? 2 : 1}
                                        />
                                        <SvgText
                                            x={label.x}
                                            y={label.y}
                                            fill={isOverLimit
                                                ? colors.danger
                                                : isInspected ? tint : colors.text}
                                            fontSize={labelFontSize}
                                            fontWeight={isOverLimit || isInspected ? "700" : "500"}
                                            textAnchor={label.textAnchor}
                                            onPress={() => setInspectedLabel(
                                                isInspected ? null : metric.label
                                            )}
                                        >
                                            {chartLabel}
                                        </SvgText>
                                    </React.Fragment>
                                );
                            })}
                            <Polygon
                                points={nutritionShapePoints}
                                fill={fill}
                                stroke={tint}
                                strokeWidth={RADAR_SHAPE_STROKE_WIDTH}
                            />
                            {nutritionRadarPoints.map((point, index) => {
                                const metric = graphMetrics[index];
                                const isOverLimit = metric ? isOverNutritionLimit(metric) : false;
                                const isInspected = metric?.label === inspectedLabel;

                                return (
                                    <React.Fragment key={`radar-point-${getMetricRenderKey(metric, index)}`}>
                                    {isInspected ? (
                                        <Circle
                                            cx={point.x}
                                            cy={point.y}
                                            r={9}
                                            fill={isOverLimit ? colors.dangerSoft : colors.accentStrong}
                                        />
                                    ) : null}
                                    <Circle
                                        cx={point.x}
                                        cy={point.y}
                                        r={isInspected ? 5.5 : 3.5}
                                        fill={isOverLimit ? colors.danger : tint}
                                        stroke={colors.homeCardSurface}
                                        strokeWidth={1.5}
                                        onPress={() => setInspectedLabel(
                                            isInspected ? null : metric?.label ?? null
                                        )}
                                    />
                                    </React.Fragment>
                                );
                            })}
                            <Circle cx={center} cy={center} r={4} fill={tint} />
                        </Svg>
                    ) : (
                        <View style={styles.radarEmpty}>
                            <Ionicons name="restaurant-outline" size={22} color={colors.textMuted} />
                            <Text style={styles.radarEmptyText}>
                                Log a meal to see your nutrition balance
                            </Text>
                        </View>
                    )}
                </View>


                <View style={styles.metricGrid}>
                    {graphMetrics.map((metric, index) => {
                        const isOverLimit = isOverNutritionLimit(metric);
                        const isInspected = metric.label === inspectedLabel;
                        const goalLabel = getMetricGoalLabel(metric);
                        const bar = getNutritionMetricBar(metric, GLOBAL_MACRO_TARGET_SHARES);

                        return (
                            <TouchableOpacity
                                key={`pill-${getMetricRenderKey(metric, index)}`}
                                accessibilityRole="button"
                                accessibilityState={{ selected: isInspected }}
                                accessibilityLabel={`${metric.label}, ${metric.value} percent ${getMetricValueContext(metric, visualization)}${goalLabel ? `, ${goalLabel}` : ""}`}
                                activeOpacity={0.82}
                                style={[
                                    styles.metricPill,
                                    isOverLimit && styles.workoutMetricPillOver,
                                    isInspected && styles.metricPillInspected,
                                ]}
                                onPress={() => setInspectedLabel(
                                    isInspected ? null : metric.label
                                )}
                            >
                                <View style={styles.workoutMetricHeader}>
                                    <Text
                                        style={[
                                            styles.metricLabel,
                                            isOverLimit && styles.workoutMetricLabelOver,
                                        ]}
                                    >
                                        {metric.label}
                                    </Text>
                                    {isOverLimit ? (
                                        <Ionicons name="warning" size={13} color={colors.danger} />
                                    ) : null}
                                </View>
                                <View style={styles.metricValueRow}>
                                    <Text
                                        style={[
                                            styles.metricValue,
                                            isOverLimit && styles.workoutMetricValueOver,
                                        ]}
                                    >
                                        {metric.value}%
                                    </Text>
                                    <Text style={styles.metricValueContext}>
                                        {getMetricValueContext(metric, visualization)}
                                    </Text>
                                </View>
                                {goalLabel ? (
                                    <Text
                                        style={[
                                            styles.metricGoalText,
                                            isOverLimit && styles.metricGoalTextOver,
                                        ]}
                                    >
                                        {goalLabel}
                                    </Text>
                                ) : null}
                                <View style={styles.metricBarTrack}>
                                    <View
                                        style={[
                                            styles.metricBarFill,
                                            {
                                                width: `${bar.fill * 100}%`,
                                                backgroundColor: bar.isOver ? colors.danger : tint,
                                            },
                                        ]}
                                    />
                                    {bar.goal !== null ? (
                                        <View
                                            style={[
                                                styles.metricBarGoal,
                                                { left: `${bar.goal * 100}%` },
                                            ]}
                                        />
                                    ) : null}
                                </View>
                            </TouchableOpacity>
                        );
                    })}
                </View>
                    </>
                ) : (
                    <View style={styles.workoutRadarSection}>
                        <View
                            style={styles.workoutRadarWrap}
                            onLayout={(event) => setAvailableWidth(event.nativeEvent.layout.width)}
                            accessible
                            accessibilityLabel="Workout focus radar compared with planned split targets"
                        >
                            {/* Always drawn, even with neither a plan nor a
                                session behind it: the web at rest is the answer
                                to "what has this person trained" for someone who
                                has trained nothing, and a card that swaps itself
                                out for a sentence reads as missing rather than
                                empty. */}
                            <Svg width={size} height={size}>
                                {RADAR_RING_RATIOS.map((ring) => {
                                    const points = graphMetrics
                                        .map((_, index) => {
                                            const point = getChartPoint(index, total, radius * ring, center);
                                            return `${point.x},${point.y}`;
                                        })
                                        .join(" ");
                                    const isOuter = ring === 1;

                                    return (
                                        <Polygon
                                            key={ring}
                                            points={points}
                                            fill="transparent"
                                            stroke={isOuter ? colors.borderStrong : colors.borderSoft}
                                            strokeWidth={isOuter ? 1.2 : 1}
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
                                    const isInspected = metric.label === inspectedLabel;

                                    return (
                                        <React.Fragment key={`workout-axis-${getMetricRenderKey(metric, index)}`}>
                                            <Line
                                                x1={center}
                                                y1={center}
                                                x2={edge.x}
                                                y2={edge.y}
                                                stroke={isInspected
                                                    ? (isOverTarget ? colors.danger : tint)
                                                    : colors.borderSoft}
                                                strokeWidth={isInspected ? 2 : 1}
                                            />
                                            <SvgText
                                                x={label.x}
                                                y={label.y}
                                                fill={isOverTarget
                                                    ? colors.danger
                                                    : isInspected ? tint : colors.text}
                                                fontSize={labelFontSize}
                                                fontWeight={isOverTarget || isInspected ? "700" : "500"}
                                                textAnchor={label.textAnchor}
                                                onPress={() => setInspectedLabel(
                                                    isInspected ? null : metric.label
                                                )}
                                            >
                                                {chartLabel}
                                            </SvgText>
                                        </React.Fragment>
                                    );
                                })}
                                {hasWorkoutTargets ? (
                                    <>
                                        <Polygon
                                            points={workoutTargetShapePoints}
                                            fill="transparent"
                                            stroke={colors.textMuted}
                                            strokeWidth={1.6}
                                            strokeDasharray="6 5"
                                        />
                                        {/* Every axis is normalized to its own target, so the
                                            dashed shape is a plain ring. Naming it on the web
                                            saves a trip to the legend to decode it. */}
                                        <SvgText
                                            x={center}
                                            y={center - radius * WORKOUT_TARGET_RING_RATIO - 4}
                                            fill={colors.textMuted}
                                            fontSize={8}
                                            fontWeight="700"
                                            textAnchor="middle"
                                        >
                                            goal
                                        </SvgText>
                                    </>
                                ) : null}
                                <Polygon
                                    points={workoutShapePoints}
                                    fill={fill}
                                    stroke={tint}
                                    strokeWidth={RADAR_SHAPE_STROKE_WIDTH}
                                />
                                {workoutRadarPoints.map((point, index) => {
                                    const metric = graphMetrics[index];
                                    const isInspected = metric?.label === inspectedLabel;

                                    return (
                                    <React.Fragment key={`workout-point-${getMetricRenderKey(metric, index)}`}>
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
                                        {isInspected ? (
                                            <Circle
                                                cx={point.x}
                                                cy={point.y}
                                                r={9}
                                                fill={point.isOverTarget ? colors.dangerSoft : colors.accentStrong}
                                            />
                                        ) : null}
                                        <Circle
                                            cx={point.x}
                                            cy={point.y}
                                            r={isInspected ? 5.5 : point.isOverTarget ? 4.5 : 3.5}
                                            fill={point.isOverTarget ? colors.danger : tint}
                                            stroke={colors.homeCardSurface}
                                            strokeWidth={1.5}
                                            onPress={() => setInspectedLabel(
                                                isInspected ? null : metric?.label ?? null
                                            )}
                                        />
                                    </React.Fragment>
                                    );
                                })}
                                <Circle cx={center} cy={center} r={4} fill={tint} />
                            </Svg>
                        </View>

                        {hasGraphData || hasWorkoutTargets ? null : (
                            <Text style={styles.radarEmptyCaption}>
                                No sessions logged in {selectedTimeframe.toLowerCase()}. Finish a workout, or pick a longer timeframe.
                            </Text>
                        )}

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


                        <View style={styles.metricGrid}>
                            {graphMetrics.map((metric, index) => {
                                const value = clampPercent(metric.value);
                                const isInspected = metric.label === inspectedLabel;
                                const goalLabel = getWorkoutGoalLabel(metric);
                                const bar = getWorkoutMetricBar(metric, highestWorkoutValue);

                                return (
                                    <TouchableOpacity
                                        key={`workout-pill-${getMetricRenderKey(metric, index)}`}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: isInspected }}
                                        activeOpacity={0.82}
                                        style={[
                                            styles.metricPill,
                                            isInspected && styles.metricPillInspected,
                                        ]}
                                        onPress={() => setInspectedLabel(
                                            isInspected ? null : metric.label
                                        )}
                                        accessibilityLabel={`${metric.label}, ${value} percent of recorded focus${goalLabel ? `, ${goalLabel}` : ""}`}
                                    >
                                        <View style={styles.workoutMetricHeader}>
                                            <Text
                                                style={styles.metricLabel}
                                            >
                                                {metric.label}
                                            </Text>
                                        </View>
                                        <View style={styles.metricValueRow}>
                                            <Text
                                                style={styles.metricValue}
                                            >
                                                {value}%
                                            </Text>
                                            <Text style={styles.metricValueContext}>focus</Text>
                                        </View>
                                        {goalLabel ? (
                                            <Text
                                                style={styles.workoutMetricTarget}
                                            >
                                                {goalLabel}
                                            </Text>
                                        ) : null}
                                        <View style={styles.metricBarTrack}>
                                            <View
                                                style={[
                                                    styles.metricBarFill,
                                                    {
                                                        width: `${bar.fill * 100}%`,
                                                        backgroundColor: bar.isOver ? colors.danger : tint,
                                                    },
                                                ]}
                                            />
                                            {bar.goal !== null ? (
                                                <View
                                                    style={[
                                                        styles.metricBarGoal,
                                                        { left: `${bar.goal * 100}%` },
                                                    ]}
                                                />
                                            ) : null}
                                        </View>
                                    </TouchableOpacity>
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
                </>
            )}

            <SequencedBottomSheetModal
                visible={isTimeframePickerOpen}
                onClose={() => setIsTimeframePickerOpen(false)}
                sheetStyle={[styles.timeframeSheet, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}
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
                                                        : "Gold Pass"}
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
    const updatePrivacyMutation = useUpdatePrivacyMutation();
    const profile = profileQuery.data?.profile ?? null;
    const loading = profileQuery.isLoading;
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [isSettingsVisible, setIsSettingsVisible] = useState(false);
    const [isMyActivityVisible, setIsMyActivityVisible] = useState(false);
    const [isDeleteAccountVisible, setIsDeleteAccountVisible] = useState(false);
    const [isSettingsClosing, setIsSettingsClosing] = useState(false);
    const [isLogoutConfirmationVisible, setIsLogoutConfirmationVisible] = useState(false);
    const [isPrivateAccount, setIsPrivateAccount] = useState(false);
    const [isExerciseDetailsExpanded, setIsExerciseDetailsExpanded] = useState(false);
    const [isDietDetailsExpanded, setIsDietDetailsExpanded] = useState(false);
    const [auraActivityRange, setAuraActivityRange] = useState<AuraActivityRangeKey>("weekly");
    const [isAuraTimeframePickerOpen, setIsAuraTimeframePickerOpen] = useState(false);
    const [followListKind, setFollowListKind] = useState<FollowKind | null>(null);
    const [activeSharePayload, setActiveSharePayload] = useState<SharePayload | null>(null);
    const [isInfoSheetOpen, setIsInfoSheetOpen] = useState(false);
    // Kept after closing so the sheet does not swap content while it slides out.
    const [infoSheetKind, setInfoSheetKind] = useState<"streak" | "recovery">("streak");
    const openInfoSheet = (kind: "streak" | "recovery") => {
        setInfoSheetKind(kind);
        setIsInfoSheetOpen(true);
    };
    const settingsBackdropOpacity = useRef(new Animated.Value(0)).current;
    const settingsTranslateY = useRef(new Animated.Value(260)).current;
    const [refreshing, setRefreshing] = useState(false);

    useEffect(() => {
        const selectedRange = AURA_ACTIVITY_RANGES.find(
            (range) => range.key === auraActivityRange
        );

        if (isFreeUser && selectedRange?.premium) {
            setAuraActivityRange("weekly");
        }
    }, [auraActivityRange, isFreeUser]);

    useRefreshOnFocus(profileQuery, Boolean(isHydrated && token));
    useRefreshOnFocus(leaderboardQuery, Boolean(isHydrated && token));
    useRefreshOnFocus(workoutSplitsQuery, Boolean(isHydrated && token));
    useRefreshOnFocus(workoutCatalogQuery, Boolean(isHydrated && token));
    useRefreshOnFocus(workoutHistoryQuery, Boolean(isHydrated && token));
    useRefreshOnFocus(foodDiaryQuery, Boolean(isHydrated && token));
    useRefreshOnFocus(nutritionSummaryQuery, Boolean(isHydrated && token));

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
        closeSettings(() => navigation.navigate("EditProfileScreen"));
    };

    const handleThemeToggle = (useDarkTheme: boolean) => {
        void setColorScheme(useDarkTheme ? "dark" : "light");
    };

    const handleRequestLogout = () => {
        closeSettings(() => setIsLogoutConfirmationVisible(true));
    };

    const handleOpenMyActivity = () => {
        closeSettings(() => setIsMyActivityVisible(true));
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

    const handleConfirmLogout = async () => {
        queryClient.clear();
        await clearToken();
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
    const plannedExerciseDetail = buildExerciseDetailMetrics(
        workoutSplitsQuery.data?.splits ?? [],
        workoutCatalogQuery.data?.exercises ?? []
    );
    // The server only sees muscle impacts it wrote itself, so a session logged
    // offline — or one whose exercises produced none — comes back empty and the
    // card drew nothing despite a finished workout in the history. Fall through
    // to the history whenever the server has no recorded volume to show.
    const workoutSessions = workoutHistoryQuery.data?.sessions ?? [];
    const catalogExercises = workoutCatalogQuery.data?.exercises ?? [];
    // A workout still waiting to upload is not in the server's numbers, and
    // those are preferred the moment they hold anything at all — so finishing a
    // workout left this card showing the one before it. While an upload is
    // pending the history is the fuller account of the two, and it goes back to
    // the server's own attribution as soon as the queue drains.
    const hasPendingSessions = workoutSessions.some((session) => isPendingSessionId(session.id));
    const serverExerciseDetail = !hasPendingSessions && hasRecordedMetrics(profile?.exerciseDetail)
        ? profile?.exerciseDetail
        : undefined;
    const serverTimeframeMetrics = mapDetailsByTimeframe(profile?.exerciseDetailsByTimeframe);
    const hasServerTimeframeMetrics = !hasPendingSessions
        && Object.values(serverTimeframeMetrics ?? {}).some(hasRecordedMetrics);

    const exerciseDetail = applyExerciseTargets(
        serverExerciseDetail
            ?? buildRecordedExerciseDetailMetrics(workoutSessions, catalogExercises),
        plannedExerciseDetail
    );
    const exerciseTimeframeMetrics = applyExerciseTimeframeTargets(
        hasServerTimeframeMetrics
            ? serverTimeframeMetrics
            : buildRecordedExerciseTimeframeMetrics(workoutSessions, catalogExercises),
        plannedExerciseDetail
    );
    const fallbackDietDetail = buildDietDetailMetrics(
        nutritionSummaryQuery.data,
        foodDiaryQuery.data?.meals ?? []
    );
    const dietDetail = profile?.dietDetail ?? fallbackDietDetail;
    const dietTimeframeMetrics = mapDetailsByTimeframe(profile?.dietDetailsByTimeframe);

    const handleShareExerciseDetail = useCallback(
        (timeframe: DetailTimeframe, graphMetrics: ProfileMetric[]) => {
            const todayKey = getLocalDateKey();
            const days =
                timeframe === "Lifetime"
                    ? null
                    : RANGED_DETAIL_TIMEFRAME_DAYS[timeframe];
            const startKey = days
                ? (() => {
                      const d = new Date();
                      d.setDate(d.getDate() - (days - 1));
                      return getLocalDateKey(d);
                  })()
                : null;

            const filteredSessions = workoutSessions.filter((session) => {
                if (!startKey) return true;
                const dateKey = getSessionDateKey(session);
                return dateKey !== null && dateKey >= startKey && dateKey <= todayKey;
            });

            const topMuscle = (graphMetrics ?? [])
                .slice()
                .sort((left, right) => right.value - left.value)[0]?.label ?? null;

            const payload = buildExerciseSharePayload({
                sessions: filteredSessions,
                periodLabel: timeframe,
                streakDays: calculateStreakStatus(workoutSessions).streak || null,
                topMuscle,
                defaultTemplateId: "web_graph",
                radar: {
                    visualization: "workout-radar",
                    metrics: graphMetrics,
                },
            });

            setActiveSharePayload(payload);
        },
        [workoutSessions]
    );

    const handleShareDietDetail = useCallback(
        (timeframe: DetailTimeframe, graphMetrics: ProfileMetric[]) => {
            const payload = buildDietSharePayload({
                summary: nutritionSummaryQuery.data,
                meals: foodDiaryQuery.data?.meals ?? [],
                dateKey: todayDate,
                periodLabel: timeframe,
                defaultTemplateId: "web_graph",
                radar: {
                    visualization: "nutrition-radar",
                    metrics: graphMetrics,
                },
            });

            if (payload) {
                setActiveSharePayload(payload);
            }
        },
        [foodDiaryQuery.data?.meals, nutritionSummaryQuery.data, todayDate]
    );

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
                        <View style={styles.streakLabelRow}>
                            <Text style={[styles.cardLabel, styles.streakLabelText]}>Recovery Score</Text>
                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel="How the recovery score works"
                                hitSlop={10}
                                onPress={() => openInfoSheet("recovery")}
                            >
                                <Ionicons
                                    name="information-circle-outline"
                                    size={16}
                                    color={colors.textMuted}
                                />
                            </TouchableOpacity>
                        </View>
                        <Text style={styles.cardValue}>{recoveryScore}</Text>
                        <View style={styles.miniTrack}>
                            <View style={[styles.miniFill, { width: `${recoveryScore}%` as any }]} />
                        </View>
                        <Text style={styles.subText}>workout + food recovery</Text>
                    </View>
                    <View style={styles.miniCard}>
                        <View style={styles.streakLabelRow}>
                            <Text style={[styles.cardLabel, styles.streakLabelText]}>Daily Streak</Text>
                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel="How streaks work"
                                hitSlop={10}
                                onPress={() => openInfoSheet("streak")}
                            >
                                <Ionicons
                                    name="information-circle-outline"
                                    size={16}
                                    color={colors.textMuted}
                                />
                            </TouchableOpacity>
                        </View>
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
                    onSharePress={handleShareExerciseDetail}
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
                    onSharePress={handleShareDietDetail}
                />

                <View style={styles.chartCard}>
                    <View style={styles.chartHeader}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.chartTitle}>Aura Earned</Text>
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 }}>
                                <Text style={styles.chartSub}>
                                    {(selectedAuraActivity?.totalAura ?? 0).toLocaleString()} Aura
                                </Text>
                                <Text style={{ color: colors.textSecondary, fontSize: 10 }}>
                                    • UTC activity history
                                </Text>
                            </View>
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
                            onPress={() => setIsAuraTimeframePickerOpen(true)}
                        >
                            <Text style={{ color: colors.text, fontSize: 13, fontWeight: "600" }}>
                                {AURA_ACTIVITY_RANGES.find(r => r.key === auraActivityRange)?.label ?? "Week"}
                            </Text>
                            <Ionicons name="chevron-down" size={14} color={colors.textSecondary} />
                        </TouchableOpacity>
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

            <ShareSheet
                visible={activeSharePayload !== null}
                onClose={() => setActiveSharePayload(null)}
                payload={activeSharePayload}
                downloadOnly
                onSaved={(medium) =>
                    setToastMsg(
                        medium === "gif"
                            ? "GIF saved to your photos"
                            : "Image saved to your photos"
                    )
                }
                onError={setToastMsg}
            />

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

            <SequencedBottomSheetModal
                visible={isInfoSheetOpen}
                onClose={() => setIsInfoSheetOpen(false)}
                sheetStyle={[styles.timeframeSheet, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}
            >
                {(close) => (
                    <>
                        <View style={styles.timeframeHandle} />
                        <Text style={styles.timeframeSheetTitle}>
                            {infoSheetKind === "recovery" ? "How recovery score works" : "How streaks work"}
                        </Text>
                        {(infoSheetKind === "recovery"
                            // Mirrors calculateProfileRecoveryScore above.
                            ? [
                                {
                                    icon: "speedometer-outline" as const,
                                    title: "A score from 30 to 100",
                                    body: "Higher means your body is more ready to train hard again. It mixes how rested you are with how well you ate today.",
                                },
                                {
                                    icon: "barbell-outline" as const,
                                    title: "Rest counts most (65%)",
                                    body: "The longer since your last workout, the higher it climbs, up to 3 days. Lots of heavy volume in the last 7 days pulls it down.",
                                },
                                {
                                    icon: "restaurant-outline" as const,
                                    title: "Today's food (35%)",
                                    body: "Eating close to your calorie goal, hitting your protein goal and getting enough fiber all raise it. Protein matters most.",
                                },
                                {
                                    icon: "trending-up-outline" as const,
                                    title: "How to raise it",
                                    body: "Take a rest day after hard sessions, and log your meals so protein and calories are counted.",
                                },
                            ]
                            // Mirrors the server rules in user-streak.service.ts.
                            : [
                            {
                                icon: "checkmark-circle-outline" as const,
                                title: "Complete the day",
                                body: "A day counts when you log at least one workout and at least one meal on the same day.",
                            },
                            {
                                icon: "shield-checkmark-outline" as const,
                                title: "2 resets every week",
                                body: "Miss a day and a reset covers it automatically, so your streak keeps going. Covered days still count toward it.",
                            },
                            {
                                icon: "close-circle-outline" as const,
                                title: "A third miss ends it",
                                body: "If you miss a third day in the same week, your streak goes back to 0.",
                            },
                            {
                                icon: "refresh-outline" as const,
                                title: "Refills on Sunday",
                                body: `Your resets go back to 2 every Sunday. You have ${streakResetsRemaining} left this week.`,
                            },
                            {
                                icon: "time-outline" as const,
                                title: "Today is still open",
                                body: "Until you log both today, today is held by a reset. Finish it and the reset comes back.",
                            },
                            ]
                        ).map((rule) => (
                            <View key={rule.title} style={styles.streakInfoRow}>
                                <View style={styles.streakInfoIcon}>
                                    <Ionicons name={rule.icon} size={18} color={colors.accent} />
                                </View>
                                <View style={styles.streakInfoCopy}>
                                    <Text style={styles.streakInfoTitle}>{rule.title}</Text>
                                    <Text style={styles.streakInfoBody}>{rule.body}</Text>
                                </View>
                            </View>
                        ))}
                        <TouchableOpacity
                            accessibilityRole="button"
                            activeOpacity={0.86}
                            style={styles.streakInfoButton}
                            onPress={close}
                        >
                            <Text style={styles.streakInfoButtonText}>Got it</Text>
                        </TouchableOpacity>
                    </>
                )}
            </SequencedBottomSheetModal>

            <SequencedBottomSheetModal
                visible={isAuraTimeframePickerOpen}
                onClose={() => setIsAuraTimeframePickerOpen(false)}
                sheetStyle={[styles.timeframeSheet, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}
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
                        {AURA_ACTIVITY_RANGES.map((range) => {
                            const isSelected = range.key === auraActivityRange;
                            const isLocked = range.premium && isFreemiumUser;

                            return (
                                <TouchableOpacity
                                    key={range.key}
                                    accessibilityRole="button"
                                    activeOpacity={0.82}
                                    style={[
                                        styles.timeframeOption,
                                        isSelected && styles.timeframeOptionSelected,
                                        isLocked && styles.premiumTimeframeOptionLocked,
                                    ]}
                                    onPress={() => {
                                        setIsAuraTimeframePickerOpen(false);
                                        handleAuraActivityRangePress(range);
                                    }}
                                >
                                    <Text
                                        style={[
                                            styles.timeframeOptionText,
                                            isSelected && styles.timeframeOptionTextSelected,
                                        ]}
                                    >
                                        {range.label}
                                    </Text>
                                    <View style={styles.premiumTimeframeOptionRight}>
                                        {isLocked ? (
                                            <View style={styles.premiumTimeframePill}>
                                                <Ionicons
                                                    name="lock-closed-outline"
                                                    size={12}
                                                    color={colors.warning}
                                                />
                                            </View>
                                        ) : isSelected ? (
                                            <Ionicons
                                                name="checkmark-circle"
                                                size={22}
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
        </SafeAreaView>
    );
}
