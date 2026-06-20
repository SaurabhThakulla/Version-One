import React, { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import {
    ActivityIndicator,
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
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { styles } from "../../styling/Page/profileStyles";
import TopToast from "../../components/TopToast";
import WeeklyActivityBars from "../../components/profile/WeeklyActivityBars";
import ProfilePostsList, {
    ProfilePostListItem,
} from "../../components/profile/ProfilePostsList";
import ImageUploadButton from "../../components/profile/ImageUploadButton";
import ProfileCard from "../../components/profile/ProfileCard";
import { useAuthStore } from "../../store/authStore";
import { useThemeStore } from "../../store/themeStore";
import { normalizeLevel } from "../../styling/users_pugs/banner";
import type { Profile, ProfileImagePayload } from "../../api/profile";
import { FoodDiaryMeal, NutritionSummaryResponse } from "../../api/foodDiary";
import { WorkoutCatalogExercise, WorkoutSplit } from "../../api/workout";
import { useProfileQuery } from "../../hooks/queries/useProfileQuery";
import { useFoodDiaryQuery, useNutritionSummaryQuery } from "../../hooks/queries/useFoodDiaryQuery";
import { useWorkoutCatalogQuery, useWorkoutSplitsQuery } from "../../hooks/queries/useWorkoutQuery";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import {
    useDeleteProfilePostMutation,
    useEditProfilePostMutation,
    useEquipProfileFrameMutation,
    useUpdateProfileMutation,
    useUpdatePrivacyMutation,
    useUploadProfileAvatarMutation,
    useUploadProfileBannerMutation,
} from "../../hooks/mutations/useProfileMutation";
import { useProfileFramesQuery } from "../../hooks/queries/useShopQuery";
import { queryClient } from "../../lib/queryClient";
import { colors } from "../../styling/theme";
import type { MainTabKey } from "../../types/types";
import {
    createNotificationChannel,
    getAuraReminderStatus,
    requestNotificationPermission,
    sendAuraReminderTestNotification,
    startAuraReminderNotification,
    stopAuraReminderNotification,
} from "../../services/notifications/auraReminderNotification";

type ProfileMetric = {
    label: string;
    value: number;
};

type DetailTimeframe = "Last week" | "Last month" | "Last 3 months" | "Last year";

type DetailChartCardProps = {
    title: string;
    subtitle: string;
    tint: string;
    fill: string;
    metrics: ProfileMetric[];
    expandedMetrics: ProfileMetric[];
    isExpanded: boolean;
    onToggleExpanded: () => void;
    isFreemium?: boolean;
    onUpgradePress?: () => void;
    showOnlyExpandedMetricsWhenExpanded?: boolean;
};

type ProfileScreenProps = {
    onTabPress?: (tab: MainTabKey) => void;
};

const DETAIL_TIMEFRAMES: DetailTimeframe[] = [
    "Last week",
    "Last month",
    "Last 3 months",
    "Last year",
];

const FREE_DETAIL_TIMEFRAME: DetailTimeframe = "Last week";
const PAID_DETAIL_TIMEFRAME: DetailTimeframe = "Last month";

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
    Lats: "Back",
    Traps: "Back",
    "Lower Back": "Back",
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
};

type FoodDiaryNutrientSnapshot = {
    macro?: {
        calories?: number;
        protein?: number;
        carbs?: number;
        fat?: number;
        fiber?: number;
        sugar?: number;
    };
    micro?: {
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

const NUTRIENT_TARGETS = {
    fiber: 30,
    sugar: 50,
    sodium: 2300,
    potassium: 3500,
    calcium: 1000,
    iron: 18,
    vitaminA: 900,
    vitaminC: 90,
    vitaminD: 20,
    vitaminB12: 2.4,
};

const EXPANDED_DIET_NUTRIENTS: Array<{
    label: string;
    group: NutrientGroup;
    key: keyof NonNullable<FoodDiaryNutrientSnapshot["macro"]> | keyof NonNullable<FoodDiaryNutrientSnapshot["micro"]>;
    target: number;
}> = [
    { label: "Fiber", group: "macro", key: "fiber", target: NUTRIENT_TARGETS.fiber },
    { label: "Sugar", group: "macro", key: "sugar", target: NUTRIENT_TARGETS.sugar },
    { label: "Sodium", group: "micro", key: "sodium", target: NUTRIENT_TARGETS.sodium },
    { label: "Potassium", group: "micro", key: "potassium", target: NUTRIENT_TARGETS.potassium },
    { label: "Calcium", group: "micro", key: "calcium", target: NUTRIENT_TARGETS.calcium },
    { label: "Iron", group: "micro", key: "iron", target: NUTRIENT_TARGETS.iron },
    { label: "Vitamin A", group: "micro", key: "vitaminA", target: NUTRIENT_TARGETS.vitaminA },
    { label: "Vitamin C", group: "micro", key: "vitaminC", target: NUTRIENT_TARGETS.vitaminC },
    { label: "Vitamin D", group: "micro", key: "vitaminD", target: NUTRIENT_TARGETS.vitaminD },
    { label: "B12", group: "micro", key: "vitaminB12", target: NUTRIENT_TARGETS.vitaminB12 },
];

const clampPercent = (value: number) => Math.max(0, Math.min(100, value));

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

    if (!groupValue || typeof groupValue !== "object") {
        return 0;
    }

    return readNutrientNumber((groupValue as Record<string, unknown>)[key]);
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

function averagePercent(values: number[]) {
    const availableValues = values.filter((value) => value > 0);
    if (availableValues.length === 0) {
        return 0;
    }

    return Math.round(
        availableValues.reduce((sum, value) => sum + value, 0) / availableValues.length
    );
}

function buildDietDetailMetrics(
    nutritionSummary: NutritionSummaryResponse | undefined,
    meals: FoodDiaryMeal[]
) {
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

    const expandedMetrics = EXPANDED_DIET_NUTRIENTS.map((nutrient) => ({
        label: nutrient.label,
        value: percentOfTarget(
            sumNutrientValue(meals, nutrient.group, String(nutrient.key)),
            nutrient.target
        ),
    }));
    const valueByLabel = new Map(expandedMetrics.map((metric) => [metric.label, metric.value]));
    const vitaminsScore = averagePercent([
        valueByLabel.get("Vitamin A") ?? 0,
        valueByLabel.get("Vitamin C") ?? 0,
        valueByLabel.get("Vitamin D") ?? 0,
        valueByLabel.get("B12") ?? 0,
    ]);
    const mineralsScore = averagePercent([
        valueByLabel.get("Potassium") ?? 0,
        valueByLabel.get("Calcium") ?? 0,
        valueByLabel.get("Iron") ?? 0,
        valueByLabel.get("Sodium") ?? 0,
    ]);

    return {
        metrics: [
            { label: "Protein", value: Math.round((proteinCalories / calorieBase) * 100) },
            { label: "Carbs", value: Math.round((carbsCalories / calorieBase) * 100) },
            { label: "Fats", value: Math.round((fatCalories / calorieBase) * 100) },
            { label: "Fiber", value: valueByLabel.get("Fiber") ?? 0 },
            { label: "Vitamins", value: vitaminsScore },
            { label: "Minerals", value: mineralsScore },
        ],
        expandedMetrics,
    };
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
            const catalogExercise = exercise.exerciseCatalogId
                ? catalogById.get(exercise.exerciseCatalogId)
                : null;

            if (catalogExercise?.targets.length) {
                catalogExercise.targets.forEach((target) => {
                    const weight = target.percentage / 100;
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
                addMetricValue(parentCounts, targetLabel, 1);
            } else {
                addMetricValue(childCounts, targetLabel, 1);
                addMetricValue(parentCounts, CHILD_PARENT_BY_LABEL[targetLabel], 1);
            }
            totalWeight += 1;
        });
    });

    const safeTotal = Math.max(totalWeight, 1);
    const toMetric = (label: string): ProfileMetric => ({
        label,
        value: Math.round(((parentCounts.get(label) ?? childCounts.get(label) ?? 0) / safeTotal) * 100),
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

function DetailChartCard({
    title,
    subtitle,
    tint,
    fill,
    metrics,
    expandedMetrics,
    isExpanded,
    onToggleExpanded,
    isFreemium = false,
    onUpgradePress,
    showOnlyExpandedMetricsWhenExpanded = false,
}: DetailChartCardProps) {
    const size = 300;
    const center = size / 2;
    const radius = 92;
    const labelRadius = 122;
    const visibleTileMetrics = isExpanded
        ? showOnlyExpandedMetricsWhenExpanded
            ? expandedMetrics
            : getUniqueMetricsByLabel([...metrics, ...expandedMetrics])
        : metrics;
    const graphMetrics = visibleTileMetrics;
    const total = graphMetrics.length;
    const shapePoints = graphMetrics
        .map((metric, index) => {
            const point = getChartPoint(index, total, radius * (clampPercent(metric.value) / 100), center);
            return `${point.x},${point.y}`;
        })
        .join(" ");
    const [selectedTimeframe, setSelectedTimeframe] =
        useState<DetailTimeframe>(() => isFreemium ? FREE_DETAIL_TIMEFRAME : PAID_DETAIL_TIMEFRAME);
    const [isTimeframePickerOpen, setIsTimeframePickerOpen] = useState(false);

    useEffect(() => {
        if (isFreemium && selectedTimeframe !== FREE_DETAIL_TIMEFRAME) {
            setSelectedTimeframe(FREE_DETAIL_TIMEFRAME);
        }
    }, [isFreemium, selectedTimeframe]);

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

            <View style={styles.detailChartWrap}>
                <Svg width={size} height={size}>
                    {[0.17, 0.33, 0.5, 0.67, 0.83, 1].map((scale) => {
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
                                stroke={colors.borderSoft}
                                strokeWidth={1}
                            />
                        );
                    })}
                    {graphMetrics.map((metric, index) => {
                        const edge = getChartPoint(index, total, radius, center);
                        const label = getChartPoint(index, total, labelRadius, center);
                        const anchor = label.x < center - 56
                            ? "start"
                            : label.x > center + 56
                                ? "end"
                                : "middle";
                        const metricKey = getMetricRenderKey(metric, index);

                        return (
                            <React.Fragment key={`axis-${metricKey}`}>
                                <Line x1={center} y1={center} x2={edge.x} y2={edge.y} stroke={colors.borderSoft} strokeWidth={1} />
                                <SvgText
                                    x={label.x}
                                    y={label.y + 4}
                                    fill={colors.text}
                                    fontSize={isExpanded ? "9" : "12"}
                                    fontWeight="500"
                                    textAnchor={anchor}
                                >
                                    {metric.label}
                                </SvgText>
                            </React.Fragment>
                        );
                    })}
                    <Polygon points={shapePoints} fill={fill} stroke={tint} strokeWidth={2} />
                    <Circle cx={center} cy={center} r={4} fill={tint} />
                </Svg>
            </View>

            <View style={styles.metricGrid}>
                {visibleTileMetrics.map((metric, index) => (
                    <View key={`pill-${getMetricRenderKey(metric, index)}`} style={styles.metricPill}>
                        <Text style={styles.metricLabel}>{metric.label}</Text>
                        <Text style={[styles.metricValue, { color: tint }]}>{clampPercent(metric.value)}%</Text>
                    </View>
                ))}
            </View>

            <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ expanded: !isFreemium && isExpanded }}
                accessibilityLabel={isFreemium ? "More details, Premium only" : "More details"}
                accessibilityHint={isFreemium ? "Opens the Shop screen to view premium pass options." : undefined}
                activeOpacity={0.82}
                style={styles.moreDetailsButton}
                onPress={() => {
                    if (isFreemium) {
                        onUpgradePress?.();
                        return;
                    }

                    onToggleExpanded();
                }}
            >
                <Text style={styles.moreDetailsButtonText}>
                    {!isFreemium && isExpanded ? "Show less" : "More details"}
                </Text>
                {isFreemium ? (
                    <View style={styles.moreDetailsPremiumPill}>
                        <Ionicons
                            name="lock-closed-outline"
                            size={10}
                            color={colors.accent}
                        />
                        <Text style={styles.moreDetailsPremiumPillText}>
                            Premium
                        </Text>
                    </View>
                ) : (
                    <Ionicons
                        name={isExpanded ? "chevron-up" : "chevron-down"}
                        size={16}
                        color={tint}
                    />
                )}
            </TouchableOpacity>

            <Modal
                visible={isTimeframePickerOpen}
                transparent
                animationType="slide"
                onRequestClose={() => setIsTimeframePickerOpen(false)}
            >
                <View style={styles.timeframeModalRoot}>
                    <Pressable
                        style={styles.timeframeBackdrop}
                        onPress={() => setIsTimeframePickerOpen(false)}
                    />
                    <View style={styles.timeframeSheet}>
                        <View style={styles.timeframeHandle} />
                        <Text style={styles.timeframeSheetTitle}>Select timeframe</Text>
                        {DETAIL_TIMEFRAMES.map((timeframe) => {
                            const isSelected = timeframe === selectedTimeframe;
                            const isPremiumOnly = isFreemium && timeframe !== FREE_DETAIL_TIMEFRAME;

                            return (
                                <TouchableOpacity
                                    key={timeframe}
                                    accessibilityRole="button"
                                    accessibilityLabel={isPremiumOnly ? `${timeframe}, Premium only` : timeframe}
                                    accessibilityHint={isPremiumOnly ? "Opens the Shop screen to view premium pass options." : undefined}
                                    activeOpacity={0.82}
                                    style={[
                                        styles.timeframeOption,
                                        isSelected && styles.timeframeOptionSelected,
                                        isPremiumOnly && styles.premiumTimeframeOptionLocked,
                                    ]}
                                    onPress={() => {
                                        if (isPremiumOnly) {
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
                                        {isPremiumOnly ? (
                                            <View style={styles.premiumTimeframePill}>
                                                <Ionicons
                                                    name="lock-closed-outline"
                                                    size={10}
                                                    color={colors.accent}
                                                />
                                                <Text style={styles.premiumTimeframePillText}>
                                                    Premium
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
                    </View>
                </View>
            </Modal>
        </View>
    );
}

export default function ProfileScreen({ onTabPress }: ProfileScreenProps) {
    const insets = useSafeAreaInsets();
    const token = useAuthStore((state) => state.token);
    const isHydrated = useAuthStore((state) => state.isHydrated);
    const clearToken = useAuthStore((state) => state.clearToken);
    const colorScheme = useThemeStore((state) => state.scheme);
    const setColorScheme = useThemeStore((state) => state.setScheme);
    const todayDate = getLocalDateKey();
    const profileQuery = useProfileQuery();
    const workoutSplitsQuery = useWorkoutSplitsQuery();
    const workoutCatalogQuery = useWorkoutCatalogQuery(Boolean(isHydrated && token));
    const foodDiaryQuery = useFoodDiaryQuery(todayDate);
    const nutritionSummaryQuery = useNutritionSummaryQuery(todayDate);
    const editPostMutation = useEditProfilePostMutation();
    const deletePostMutation = useDeleteProfilePostMutation();
    const updateProfileMutation = useUpdateProfileMutation();
    const uploadAvatarMutation = useUploadProfileAvatarMutation();
    const uploadBannerMutation = useUploadProfileBannerMutation();
    const equipFrameMutation = useEquipProfileFrameMutation();
    const updatePrivacyMutation = useUpdatePrivacyMutation();
    const profile = profileQuery.data?.profile ?? null;
    const loading = profileQuery.isLoading;
    const savingPost = editPostMutation.isPending;
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [editingPost, setEditingPost] = useState<Profile["posts"][number] | null>(null);
    const [editTitle, setEditTitle] = useState("");
    const [editDescription, setEditDescription] = useState("");
    const [deletingPostId, setDeletingPostId] = useState<string | null>(null);
    const [postPendingDelete, setPostPendingDelete] = useState<Profile["posts"][number] | null>(null);
    const [isSettingsVisible, setIsSettingsVisible] = useState(false);
    const [isEditProfileVisible, setIsEditProfileVisible] = useState(false);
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
    const settingsBackdropOpacity = useRef(new Animated.Value(0)).current;
    const settingsTranslateY = useRef(new Animated.Value(260)).current;
    const [refreshing, setRefreshing] = useState(false);
    const profileFramesQuery = useProfileFramesQuery(isEditProfileVisible);
    useRefreshOnFocus(profileQuery.refetch, Boolean(isHydrated && token));
    useRefreshOnFocus(workoutSplitsQuery.refetch, Boolean(isHydrated && token));
    useRefreshOnFocus(workoutCatalogQuery.refetch, Boolean(isHydrated && token));
    useRefreshOnFocus(foodDiaryQuery.refetch, Boolean(isHydrated && token));
    useRefreshOnFocus(nutritionSummaryQuery.refetch, Boolean(isHydrated && token));

    const handleRefresh = useCallback(async () => {
        if (refreshing || !token) return;

        try {
            setRefreshing(true);
            await Promise.all([
                profileQuery.refetch(),
                workoutSplitsQuery.refetch(),
                workoutCatalogQuery.refetch(),
                foodDiaryQuery.refetch(),
                nutritionSummaryQuery.refetch(),
            ]);
        } finally {
            setRefreshing(false);
        }
    }, [
        foodDiaryQuery,
        nutritionSummaryQuery,
        profileQuery,
        refreshing,
        token,
        workoutCatalogQuery,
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

    const handleAuraReminderToggle = async (shouldEnable: boolean) => {
        if (isAuraReminderUpdating) return;

        setIsAuraReminderUpdating(true);

        try {
            if (shouldEnable) {
                const hasPermission = await requestNotificationPermission();

                if (!hasPermission) {
                    setIsAuraReminderEnabled(false);
                    setToastMsg("Allow notifications to enable AURA reminders.");
                    return;
                }

                await createNotificationChannel();
                await startAuraReminderNotification();
                setIsAuraReminderEnabled(true);
                setToastMsg("AURA reminders enabled.");
                return;
            }

            await stopAuraReminderNotification();
            setIsAuraReminderEnabled(false);
            setToastMsg("AURA reminders disabled.");
        } catch {
            const currentStatus = await getAuraReminderStatus();
            setIsAuraReminderEnabled(currentStatus);
            setToastMsg("Could not update AURA reminders. Please try again.");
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
            <SafeAreaView
                style={[styles.container, { alignItems: "center", justifyContent: "center" }]}
                edges={["left", "right"]}
            >
                <ActivityIndicator color={colors.accent} />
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

    const userLevel = normalizeLevel(profile?.level || 1);
    const profileName = profile?.username || "User";
    const avatarInitials = profileName.trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() || "").join("") || "U";

    // Build weekly chart — fill missing days with 0
    const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const activityMap: Record<string, number> = {};
    profile?.weeklyActivity.forEach(d => { activityMap[d.day] = Number(d.count); });
    const values = DAYS.map(d => activityMap[d] ?? 0);
    const max = Math.max(...values, 1);
    const weeklyTotal = values.reduce((sum, value) => sum + value, 0);
    const currentStreakDays = profile?.currentStreak ?? 0;
    const weeklyStreak = Math.floor(currentStreakDays / 7);
    const recoveryScore = Math.min(98, Math.max(42, 72 + Math.min(weeklyTotal, 10) * 2 - Math.min(currentStreakDays, 14)));
    const isFreemiumUser = profile?.role === "freemium";
    const exerciseDetail = buildExerciseDetailMetrics(
        workoutSplitsQuery.data?.splits ?? [],
        workoutCatalogQuery.data?.exercises ?? []
    );
    const dietDetail = buildDietDetailMetrics(
        nutritionSummaryQuery.data,
        foodDiaryQuery.data?.meals ?? []
    );

    const handleUpgradePress = () => {
        if (onTabPress) {
            onTabPress("Shop");
            return;
        }

        setToastMsg("Upgrade to premium to unlock longer profile detail history.");
    };

    const xpPercent = profile ? (profile.xp / profile.xpForNextLevel) * 100 : 0;

    const myPostItems: ProfilePostListItem[] = (profile?.posts ?? []).map((post) => {
        const hoursAgo = Math.floor((Date.now() - new Date(post.createdAt).getTime()) / 36e5);
        const timeLabel = hoursAgo < 1 ? "just now" : `${hoursAgo}h ago`;
        const isEdited = new Date(post.updatedAt).getTime() - new Date(post.createdAt).getTime() > 1000;

        return {
            id: post.id,
            title: post.title,
            description: post.description,
            votes: post.votes,
            showMeta: true,
            isEdited,
            timeLabel,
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
                <ProfileCard
                    username={profileName}
                    role={profile?.role}
                    avatarUrl={profile?.avatarUrl}
                    bannerUrl={profile?.bannerUrl}
                    activeFrame={profile?.activeFrame}
                    initials={avatarInitials}
                    level={userLevel}
                    streak={profile?.currentStreak ?? 0}
                    detailText={`${profile?.tasksDoneToday ?? 0} tasks done today`}
                    rightAction={
                        <TouchableOpacity
                            accessibilityLabel="Open profile settings"
                            accessibilityRole="button"
                            activeOpacity={0.84}
                            style={styles.settingsButton}
                            onPress={() => setIsSettingsVisible(true)}
                        >
                            <Ionicons name="settings-outline" size={18} color={colors.accent} />
                        </TouchableOpacity>
                    }
                >
                    <View style={styles.xpWrap}>
                        <View style={styles.xpLabel}>
                            <Text style={styles.xpText}>Profile Progress</Text>
                            <Text style={styles.xpValue}>
                                {profile?.xp ?? 0} / {profile?.xpForNextLevel ?? 100} XP
                            </Text>
                        </View>
                        <View style={styles.xpTrack}>
                            <View style={[styles.xpFill, { width: `${xpPercent}%` as any }]} />
                        </View>
                    </View>
                </ProfileCard>

                {/* MINI GRID */}
                <View style={styles.miniGrid}>
                    <View style={styles.miniCard}>
                        <Text style={styles.cardLabel}>Recovery Score</Text>
                        <Text style={styles.cardValue}>{recoveryScore}</Text>
                        <View style={styles.miniTrack}>
                            <View style={[styles.miniFill, { width: `${recoveryScore}%` as any }]} />
                        </View>
                        <Text style={styles.subText}>based on weekly activity</Text>
                    </View>
                    <View style={styles.miniCard}>
                        <Text style={styles.cardLabel}>Weekly Streak</Text>
                        <Text style={styles.cardValue}>{weeklyStreak}</Text>
                        <Text style={styles.subText}>complete weeks, not days</Text>
                    </View>
                </View>

                <DetailChartCard
                    title="Exercise Detail"
                    subtitle="Muscle focus balance"
                    tint={colors.accent}
                    fill={colors.accentSoft}
                    metrics={exerciseDetail.metrics}
                    expandedMetrics={exerciseDetail.expandedMetrics}
                    isExpanded={isExerciseDetailsExpanded}
                    onToggleExpanded={() => setIsExerciseDetailsExpanded((current) => !current)}
                    isFreemium={false}
                    onUpgradePress={handleUpgradePress}
                    showOnlyExpandedMetricsWhenExpanded
                />

                <DetailChartCard
                    title="Diet Detail"
                    subtitle="Food diary nutrition balance"
                    tint={colors.accent}
                    fill={colors.accentSoft}
                    metrics={dietDetail.metrics}
                    expandedMetrics={dietDetail.expandedMetrics}
                    isExpanded={isDietDetailsExpanded}
                    onToggleExpanded={() => setIsDietDetailsExpanded((current) => !current)}
                    isFreemium={isFreemiumUser}
                    onUpgradePress={handleUpgradePress}
                />

                {/* WEEKLY CHART */}
                <View style={styles.chartCard}>
                    <View style={styles.chartHeader}>
                        <Text style={styles.chartTitle}>Weekly Activity</Text>
                        <Text style={styles.chartSub}>Last 7 days</Text>
                    </View>
                    <WeeklyActivityBars values={values} days={DAYS} highlightLastDay />
                </View>

                {/* USER POSTS */}
                <ProfilePostsList
                    title="My Posts"
                    countLabel={`${profile?.posts.length ?? 0} posts`}
                    emptyText="No posts yet"
                    posts={myPostItems}
                />
            </SmoothScrollView>

            <Modal
                visible={!!editingPost}
                transparent
                animationType="fade"
                onRequestClose={closeEditPost}
            >
                <View style={styles.modalBackdrop}>
                    <View style={styles.editModalCard}>
                        <Text style={styles.editModalTitle}>Edit Post</Text>
                        <TextInput
                            value={editTitle}
                            onChangeText={setEditTitle}
                            placeholder="Post title"
                            placeholderTextColor={colors.textSecondary}
                            style={styles.editInput}
                        />
                        <TextInput
                            value={editDescription}
                            onChangeText={setEditDescription}
                            placeholder="Post description"
                            placeholderTextColor={colors.textSecondary}
                            style={[styles.editInput, styles.editTextArea]}
                            multiline
                            textAlignVertical="top"
                        />
                        <View style={styles.editActions}>
                            <TouchableOpacity style={styles.cancelEditButton} onPress={closeEditPost}>
                                <Text style={styles.cancelEditText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.saveEditButton} onPress={handleSavePost} disabled={savingPost}>
                                <Text style={styles.saveEditText}>{savingPost ? "Saving..." : "Save"}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            <Modal
                visible={!!postPendingDelete}
                transparent
                animationType="fade"
                onRequestClose={closeDeletePost}
            >
                <View style={styles.modalBackdrop}>
                    <View style={styles.editModalCard}>
                        <Text style={styles.editModalTitle}>Delete Post?</Text>
                        <Text style={styles.deleteConfirmText}>
                            Are you sure you want to delete this post? This action cannot be undone.
                        </Text>
                        {postPendingDelete && (
                            <Text style={styles.deleteConfirmTitle} numberOfLines={2}>
                                {postPendingDelete.title}
                            </Text>
                        )}
                        <View style={styles.editActions}>
                            <TouchableOpacity style={styles.cancelEditButton} onPress={closeDeletePost}>
                                <Text style={styles.cancelEditText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.confirmDeleteButton}
                                onPress={handleDeletePost}
                                disabled={!!deletingPostId}
                            >
                                <Text style={styles.confirmDeleteText}>
                                    {deletingPostId ? "Deleting..." : "Delete"}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            <Modal
                visible={isEditProfileVisible}
                transparent
                animationType="fade"
                onRequestClose={closeEditProfile}
            >
                <View style={styles.modalBackdrop}>
                    <View style={styles.editProfileCard}>
                        <View style={styles.editProfileHeader}>
                            <View>
                                <Text style={styles.editModalTitle}>Edit Profile</Text>
                                <Text style={styles.editProfileSubtitle}>
                                    Update your identity and profile style
                                </Text>
                            </View>
                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel="Close edit profile"
                                style={styles.editProfileCloseButton}
                                onPress={closeEditProfile}
                            >
                                <Ionicons name="close" size={18} color={colors.textSecondary} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView
                            keyboardShouldPersistTaps="handled"
                            showsVerticalScrollIndicator={false}
                            contentContainerStyle={styles.editProfileScroll}
                        >
                            <TextInput
                                value={profileNameDraft}
                                onChangeText={setProfileNameDraft}
                                placeholder="Name"
                                placeholderTextColor={colors.textSecondary}
                                style={styles.editInput}
                            />
                            <TextInput
                                value={profileEmailDraft}
                                onChangeText={setProfileEmailDraft}
                                placeholder="Email"
                                placeholderTextColor={colors.textSecondary}
                                autoCapitalize="none"
                                keyboardType="email-address"
                                style={styles.editInput}
                            />

                            <View style={styles.uploadButtonRow}>
                                <ImageUploadButton
                                    label={uploadAvatarMutation.isPending ? "Uploading..." : "Avatar"}
                                    iconName="person-circle-outline"
                                    aspect={[1, 1]}
                                    disabled={uploadAvatarMutation.isPending}
                                    onImagePicked={handleAvatarPicked}
                                    onError={setToastMsg}
                                />
                                <ImageUploadButton
                                    label={uploadBannerMutation.isPending ? "Uploading..." : "Banner"}
                                    iconName="image-outline"
                                    aspect={[16, 9]}
                                    disabled={uploadBannerMutation.isPending}
                                    onImagePicked={handleBannerPicked}
                                    onError={setToastMsg}
                                />
                            </View>

                            <Text style={styles.editProfileSectionTitle}>Frames</Text>
                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={styles.catalogRow}
                            >
                                <TouchableOpacity
                                    activeOpacity={0.84}
                                    style={[
                                        styles.catalogItem,
                                        !profile?.activeFrame && styles.catalogItemSelected,
                                    ]}
                                    disabled={equipFrameMutation.isPending}
                                    onPress={() => void handleEquipFrame(null)}
                                >
                                    <View style={styles.catalogEmptyThumb}>
                                        <Ionicons name="remove" size={20} color={colors.textSecondary} />
                                    </View>
                                    <Text style={styles.catalogItemText}>None</Text>
                                </TouchableOpacity>
                                {ownedFrames.map((frame) => (
                                    <TouchableOpacity
                                        key={frame.id}
                                        activeOpacity={0.84}
                                        style={[
                                            styles.catalogItem,
                                            profile?.activeFrame?.id === frame.id &&
                                                styles.catalogItemSelected,
                                        ]}
                                        disabled={equipFrameMutation.isPending}
                                        onPress={() => void handleEquipFrame(frame.id)}
                                    >
                                        <View style={styles.catalogThumb}>
                                            <Image
                                                source={{ uri: frame.imageUrl }}
                                                resizeMode="contain"
                                                style={styles.catalogImage}
                                            />
                                        </View>
                                        <Text style={styles.catalogItemText} numberOfLines={1}>
                                            {frame.name}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>
                            {!profileFramesQuery.isLoading && ownedFrames.length === 0 ? (
                                <Text style={styles.catalogEmptyText}>No owned frames yet.</Text>
                            ) : null}

                        </ScrollView>

                        <View style={styles.editActions}>
                            <TouchableOpacity style={styles.cancelEditButton} onPress={closeEditProfile}>
                                <Text style={styles.cancelEditText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.saveEditButton}
                                onPress={() => void handleSaveProfile()}
                                disabled={updateProfileMutation.isPending}
                            >
                                <Text style={styles.saveEditText}>
                                    {updateProfileMutation.isPending ? "Saving..." : "Save"}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            <Modal
                visible={isSettingsVisible}
                transparent
                animationType="none"
                onRequestClose={() => closeSettings()}
            >
                <Animated.View
                    style={[
                        styles.settingsModalRoot,
                        { opacity: settingsBackdropOpacity },
                    ]}
                >
                    <Pressable
                        style={styles.settingsBackdropPressable}
                        onPress={() => closeSettings()}
                    />
                    <Animated.View
                        style={[
                            styles.settingsSheet,
                            {
                                paddingBottom: Math.max(insets.bottom, 14),
                                transform: [{ translateY: settingsTranslateY }],
                            },
                        ]}
                    >
                        <View style={styles.settingsHandle} />
                        <View style={styles.settingsSheetHeader}>
                            <Text style={styles.settingsSheetTitle}>Settings</Text>
                            <Text style={styles.settingsSheetSubtitle}>
                                Manage your profile and account
                            </Text>
                        </View>

                        <TouchableOpacity
                            activeOpacity={0.84}
                            style={styles.settingsAction}
                            onPress={handleEditProfile}
                        >
                            <View style={styles.settingsActionIcon}>
                                <Ionicons name="person-outline" size={18} color={colors.accent} />
                            </View>
                            <View style={styles.settingsActionCopy}>
                                <Text style={styles.settingsActionTitle}>Edit profile</Text>
                                <Text style={styles.settingsActionSubtitle}>
                                    Update your personal details
                                </Text>
                            </View>
                            <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                        </TouchableOpacity>

                        <View style={styles.settingsAction}>
                            <View style={styles.settingsActionIcon}>
                                <Ionicons
                                    name={colorScheme === "dark" ? "moon-outline" : "sunny-outline"}
                                    size={18}
                                    color={colors.accent}
                                />
                            </View>
                            <View style={styles.settingsActionCopy}>
                                <Text style={styles.settingsActionTitle}>Dark theme</Text>
                                <Text style={styles.settingsActionSubtitle}>
                                    {colorScheme === "dark"
                                        ? "Dark appearance is enabled"
                                        : "Light appearance is enabled"}
                                </Text>
                            </View>
                            <Switch
                                accessibilityLabel="Dark theme"
                                value={colorScheme === "dark"}
                                onValueChange={handleThemeToggle}
                                trackColor={{
                                    false: colors.inactive,
                                    true: colors.accentBorder,
                                }}
                                thumbColor={
                                    colorScheme === "dark"
                                        ? colors.accent
                                        : colors.textMuted
                                }
                                ios_backgroundColor={colors.inactive}
                            />
                        </View>

                        <View style={styles.settingsAction}>
                            <View style={styles.settingsActionIcon}>
                                <Ionicons
                                    name="notifications-outline"
                                    size={18}
                                    color={colors.accent}
                                />
                            </View>
                            <View style={styles.settingsActionCopy}>
                                <Text style={styles.settingsActionTitle}>
                                    AURA Reminder
                                </Text>
                                <Text style={styles.settingsActionSubtitle}>
                                    Get progress reminders every 15 minutes.
                                </Text>
                                {isAuraReminderEnabled ? (
                                    <TouchableOpacity
                                        accessibilityRole="button"
                                        disabled={isAuraReminderUpdating}
                                        onPress={() => {
                                            void handleAuraReminderTest();
                                        }}
                                    >
                                        <Text style={styles.settingsTestAction}>
                                            Test now
                                        </Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                            <Switch
                                accessibilityLabel="AURA Reminder"
                                disabled={
                                    isAuraReminderLoading ||
                                    isAuraReminderUpdating
                                }
                                value={isAuraReminderEnabled}
                                onValueChange={(value) => {
                                    void handleAuraReminderToggle(value);
                                }}
                                trackColor={{
                                    false: colors.inactive,
                                    true: colors.accentBorder,
                                }}
                                thumbColor={
                                    isAuraReminderEnabled
                                        ? colors.accent
                                        : colors.textMuted
                                }
                                ios_backgroundColor={colors.inactive}
                            />
                        </View>

                        <View style={styles.settingsAction}>
                            <View style={styles.settingsActionIcon}>
                                <Ionicons
                                    name={isPrivateAccount ? "lock-closed-outline" : "lock-open-outline"}
                                    size={18}
                                    color={colors.accent}
                                />
                            </View>
                            <View style={styles.settingsActionCopy}>
                                <Text style={styles.settingsActionTitle}>Private account</Text>
                                <Text style={styles.settingsActionSubtitle}>
                                    {isPrivateAccount
                                        ? "Others see only your name, level and streak"
                                        : "Others can see your full profile and posts"}
                                </Text>
                            </View>
                            <Switch
                                accessibilityLabel="Private account"
                                disabled={updatePrivacyMutation.isPending}
                                value={isPrivateAccount}
                                onValueChange={(value) => {
                                    void handlePrivacyToggle(value);
                                }}
                                trackColor={{
                                    false: colors.inactive,
                                    true: colors.accentBorder,
                                }}
                                thumbColor={
                                    isPrivateAccount ? colors.accent : colors.textMuted
                                }
                                ios_backgroundColor={colors.inactive}
                            />
                        </View>

                        <TouchableOpacity
                            activeOpacity={0.84}
                            style={[styles.settingsAction, styles.logoutAction]}
                            onPress={handleRequestLogout}
                        >
                            <View style={[styles.settingsActionIcon, styles.logoutActionIcon]}>
                                <Ionicons name="log-out-outline" size={18} color={colors.danger} />
                            </View>
                            <View style={styles.settingsActionCopy}>
                                <Text style={[styles.settingsActionTitle, styles.logoutActionTitle]}>
                                    Logout
                                </Text>
                                <Text style={styles.settingsActionSubtitle}>
                                    Sign out from this device
                                </Text>
                            </View>
                            <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                        </TouchableOpacity>
                    </Animated.View>
                </Animated.View>
            </Modal>
        </SafeAreaView>
    );
}
