import React, { useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    Modal,
    StatusBar,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import axios from "axios";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import {
    ArrowLeft,
    CalendarDays,
    CheckCircle,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Cookie,
    Dumbbell,
    Flag,
    Footprints,
    Moon,
    Pencil,
    Plus,
    SlidersHorizontal,
    Sun,
    Sunrise,
    Trash2,
    Utensils,
    X,
} from "lucide-react-native";

import SmoothScrollView from "../../components/ui/SmoothScrollView";
import AnimatedProgressRing from "../../components/ui/AnimatedProgressRing";
import TopToast from "../../components/TopToast";
import SequencedBottomSheetModal from "../../components/ui/SequencedBottomSheetModal";
import { FoodDiaryMeal } from "../../api/foodDiary";
import { getLocalOnboardingPlan, LocalOnboardingPlan } from "../../store/onboardingPlanStore";
import {
    useDeleteFoodDiaryMealMutation,
    useSetCalorieGoalMutation,
    useUpdateFoodDiaryMealMutation,
} from "../../hooks/mutations/useFoodDiaryMutation";
import {
    useFoodDiaryQuery,
    useFoodDiaryLoggedDatesMonthQuery,
    useNutritionSummaryQuery,
} from "../../hooks/queries/useFoodDiaryQuery";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import { useWorkoutHistoryQuery } from "../../hooks/queries/useWorkoutQuery";
import { useStepCaloriesQuery } from "../../hooks/queries/useStepsQuery";
import { useAuthStore } from "../../store/authStore";
import { RootStackParamList } from "../../types/types";
import styles from "../../styling/fooddiary/DiaryScreen.css";
import { colors, getStatusBarStyle } from "../../styling/theme";

type MealType = FoodDiaryMeal["mealType"];
type DiaryNavigation = NativeStackNavigationProp<RootStackParamList, "DiaryScreen">;

type MealSection = {
    type: MealType;
    title: string;
    recommendedCalories: number;
    icon: React.ComponentType<{ color?: string; size?: number }>;
};

const CALORIE_RING_SIZE = 86;
const CALORIE_RING_STROKE = 8;
const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const MEAL_SECTIONS: MealSection[] = [
    { type: "breakfast", title: "Breakfast", recommendedCalories: 360, icon: Sunrise },
    { type: "lunch", title: "Lunch", recommendedCalories: 360, icon: Sun },
    { type: "dinner", title: "Dinner", recommendedCalories: 300, icon: Moon },
    { type: "snack", title: "Snack / other", recommendedCalories: 180, icon: Cookie },
];

const padDatePart = (value: number) => String(value).padStart(2, "0");

const getLocalDateKey = (date = new Date()) =>
    `${date.getFullYear()}-${padDatePart(date.getMonth() + 1)}-${padDatePart(date.getDate())}`;

const parseDateKey = (dateKey: string) => {
    const [year, month, day] = dateKey.split("-").map(Number);
    return new Date(year, month - 1, day);
};

const formatDateLabel = (dateKey: string) => {
    if (dateKey === getLocalDateKey()) {
        return "Today";
    }

    return parseDateKey(dateKey).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
};

const formatMonthLabel = (date: Date) =>
    date.toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
    });

const getCalendarMonthKey = (date: Date) =>
    `${date.getFullYear()}-${padDatePart(date.getMonth() + 1)}`;

const formatRoundedNumber = (value: number) => Math.round(value).toLocaleString();

const clampPercent = (value: number) => Math.max(0, Math.min(100, value));

const formatQuantity = (value: number) =>
    Number.isInteger(value) ? String(value) : value.toFixed(1);

const formatServingAmount = (quantity: number, unit: FoodDiaryMeal["unit"]) => {
    const pluralUnits = new Set([
        "piece",
        "slice",
        "serving",
        "scoop",
        "packet",
        "cup",
        "tbsp",
        "tsp",
    ]);
    const suffix = quantity !== 1 && pluralUnits.has(unit) ? "s" : "";
    return `${formatQuantity(quantity)} ${unit}${suffix}`;
};

const getMealCalories = (meals: FoodDiaryMeal[]) =>
    meals.reduce((total, meal) => total + meal.calories, 0);

const shiftMonth = (date: Date, numberOfMonths: number) =>
    new Date(date.getFullYear(), date.getMonth() + numberOfMonths, 1);

const getCalendarDays = (visibleMonth: Date, selectedDate: string) => {
    const monthStart = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);
    const gridStart = new Date(monthStart);
    gridStart.setDate(monthStart.getDate() - monthStart.getDay());
    const todayKey = getLocalDateKey();

    return Array.from({ length: 42 }, (_item, index) => {
        const date = new Date(gridStart);
        date.setDate(gridStart.getDate() + index);
        const dateKey = getLocalDateKey(date);

        return {
            dateKey,
            dayNumber: date.getDate(),
            isCurrentMonth: date.getMonth() === visibleMonth.getMonth(),
            isSelected: dateKey === selectedDate,
            isToday: dateKey === todayKey,
        };
    });
};

const getCalorieGoalErrorMessage = (error: unknown) => {
    if (axios.isAxiosError<{ message?: string }>(error)) {
        return error.response?.data?.message ?? "Could not save your nutrition goal.";
    }

    return "Could not save your nutrition goal.";
};

const parseOptionalMacroGoal = (value: string) => {
    const trimmedValue = value.trim();

    if (!trimmedValue) {
        return 0;
    }

    const numberValue = Number(trimmedValue);
    return Number.isInteger(numberValue) && numberValue >= 0 ? numberValue : null;
};

type DiaryScreenProps = {
    /** True when rendered as the Meal tab inside MainShell. */
    embedded?: boolean;
};

const DiaryScreen: React.FC<DiaryScreenProps> = ({ embedded = false }) => {
    const navigation = useNavigation<DiaryNavigation>();
    const token = useAuthStore((state) => state.accessToken);
    const [selectedDate, setSelectedDate] = useState(getLocalDateKey);
    const [isCalendarVisible, setIsCalendarVisible] = useState(false);
    const [visibleCalendarMonth, setVisibleCalendarMonth] = useState(() =>
        parseDateKey(getLocalDateKey())
    );
    const [isCalorieGoalModalVisible, setIsCalorieGoalModalVisible] = useState(false);
    const [calorieGoalInput, setCalorieGoalInput] = useState("");
    const [proteinGoalInput, setProteinGoalInput] = useState("");
    const [carbsGoalInput, setCarbsGoalInput] = useState("");
    const [fatGoalInput, setFatGoalInput] = useState("");
    const [calorieGoalFeedback, setCalorieGoalFeedback] = useState("");
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [deletingMealId, setDeletingMealId] = useState<string | null>(null);
    const [pendingDeleteFood, setPendingDeleteFood] = useState<FoodDiaryMeal | null>(null);
    const [editingFood, setEditingFood] = useState<FoodDiaryMeal | null>(null);
    const [editQuantityInput, setEditQuantityInput] = useState("");
    const [editFoodFeedback, setEditFoodFeedback] = useState("");
    const [localPlan, setLocalPlan] = useState<LocalOnboardingPlan | null>(null);
    const appliedLocalPlanRef = useRef(false);
    const diaryQuery = useFoodDiaryQuery(selectedDate);
    const nutritionQuery = useNutritionSummaryQuery(selectedDate);
    const visibleCalendarMonthKey = useMemo(
        () => getCalendarMonthKey(visibleCalendarMonth),
        [visibleCalendarMonth]
    );
    const loggedDatesQuery = useFoodDiaryLoggedDatesMonthQuery(
        visibleCalendarMonthKey,
        isCalendarVisible
    );
    const setCalorieGoalMutation = useSetCalorieGoalMutation();
    const updateFoodMutation = useUpdateFoodDiaryMealMutation(selectedDate);
    const deleteFoodMutation = useDeleteFoodDiaryMealMutation(selectedDate);
    const workoutHistoryQuery = useWorkoutHistoryQuery(Boolean(token));
    const stepCaloriesQuery = useStepCaloriesQuery(selectedDate);
    const meals = diaryQuery.data?.meals ?? [];
    const nutrition = nutritionQuery.data;

    useRefreshOnFocus(diaryQuery.refetch, Boolean(token));
    useRefreshOnFocus(nutritionQuery.refetch, Boolean(token));
    useRefreshOnFocus(workoutHistoryQuery.refetch, Boolean(token));
    useRefreshOnFocus(stepCaloriesQuery.refetch, true);

    const mealsByType = useMemo(() => {
        const groupedMeals: Record<MealType, FoodDiaryMeal[]> = {
            breakfast: [],
            lunch: [],
            dinner: [],
            snack: [],
        };

        meals.forEach((meal) => groupedMeals[meal.mealType].push(meal));
        return groupedMeals;
    }, [meals]);

    const caloriesConsumed = nutrition?.caloriesConsumed ?? getMealCalories(meals);
    const calorieGoal = nutrition?.calorieGoal ?? 0;
    const workoutCalories = useMemo(function () {
        const sessions = workoutHistoryQuery.data?.sessions ?? [];
        return sessions.reduce(function (total, session) {
            const reference = session.finishedAt ?? session.startedAt;
            const sessionDateKey = reference ? getLocalDateKey(new Date(reference)) : null;
            return sessionDateKey === selectedDate
                ? total + Math.max(0, Math.round(session.caloriesBurned ?? 0))
                : total;
        }, 0);
    }, [selectedDate, workoutHistoryQuery.data?.sessions]);
    const stepCalories = stepCaloriesQuery.data ?? 0;
    const activityCalories = workoutCalories + stepCalories;
    // Exercise and steps add to today's budget: remaining = goal - food + activity.
    const adjustedCalorieGoal = calorieGoal > 0 ? calorieGoal + activityCalories : 0;
    const caloriesRemaining = Math.max(adjustedCalorieGoal - caloriesConsumed, 0);
    const proteinGrams = nutrition?.proteinGrams ?? meals.reduce((total, meal) => total + meal.proteinGrams, 0);
    const carbsGrams = nutrition?.carbsGrams ?? meals.reduce((total, meal) => total + meal.carbsGrams, 0);
    const fatGrams = nutrition?.fatGrams ?? meals.reduce((total, meal) => total + meal.fatGrams, 0);
    const proteinGoal = nutrition?.proteinGoal ?? 0;
    const carbsGoal = nutrition?.carbsGoal ?? 0;
    const fatGoal = nutrition?.fatGoal ?? 0;
    const macroRows = [
        { label: "Protein", value: proteinGrams, goal: proteinGoal },
        { label: "Carbs", value: carbsGrams, goal: carbsGoal },
        { label: "Fat", value: fatGrams, goal: fatGoal },
    ];
    const calorieProgressPercent = adjustedCalorieGoal > 0
        ? clampPercent((caloriesConsumed / adjustedCalorieGoal) * 100)
        : 0;
    const calorieProgress = Math.round(calorieProgressPercent);
    const isLoading = diaryQuery.isLoading || nutritionQuery.isLoading;
    const hasError = diaryQuery.isError || nutritionQuery.isError;
    const calendarDays = useMemo(
        () => getCalendarDays(visibleCalendarMonth, selectedDate),
        [selectedDate, visibleCalendarMonth]
    );
    const loggedDateSet = useMemo(() => {
        const dates = new Set(loggedDatesQuery.data?.dates ?? []);

        if (selectedDate.startsWith(`${visibleCalendarMonthKey}-`)) {
            if (meals.length > 0) {
                dates.add(selectedDate);
            } else if (diaryQuery.data?.date === selectedDate && !diaryQuery.isFetching) {
                dates.delete(selectedDate);
            }
        }

        return dates;
    }, [
        diaryQuery.data?.date,
        diaryQuery.isFetching,
        loggedDatesQuery.data?.dates,
        meals.length,
        selectedDate,
        visibleCalendarMonthKey,
    ]);
    const editQuantity = Number(editQuantityInput);
    const editScale = editingFood && Number.isFinite(editQuantity) && editQuantity > 0 && editingFood.quantity > 0
        ? editQuantity / editingFood.quantity
        : 1;
    const editPreviewCalories = editingFood
        ? Math.round(editingFood.calories * editScale)
        : 0;

    useEffect(function () {
        if (workoutHistoryQuery.isError || stepCaloriesQuery.isError) {
            setToastMsg("Couldn't load your activity calories.");
        }
    }, [workoutHistoryQuery.isError, stepCaloriesQuery.isError]);

    useEffect(function () {
        let isMounted = true;

        void getLocalOnboardingPlan().then(function (plan) {
            if (isMounted) {
                setLocalPlan(plan);
            }
        });

        return function () {
            isMounted = false;
        };
    }, []);

    useEffect(function () {
        if (
            appliedLocalPlanRef.current ||
            !token ||
            !localPlan ||
            selectedDate !== getLocalDateKey() ||
            nutritionQuery.isLoading ||
            nutritionQuery.isError ||
            setCalorieGoalMutation.isPending
        ) {
            return;
        }

        if (calorieGoal > 0) {
            appliedLocalPlanRef.current = true;
            return;
        }

        appliedLocalPlanRef.current = true;
        void setCalorieGoalMutation.mutateAsync({
            calories: localPlan.calorieGoal,
            protein: localPlan.proteinGoal,
            carbs: localPlan.carbsGoal,
            fat: localPlan.fatGoal,
            effectiveDate: selectedDate,
        }).catch(function () {
            appliedLocalPlanRef.current = false;
        });
    }, [
        calorieGoal,
        localPlan,
        nutritionQuery.isError,
        nutritionQuery.isLoading,
        selectedDate,
        setCalorieGoalMutation,
        token,
    ]);

    const handleRetry = () => {
        void diaryQuery.refetch();
        void nutritionQuery.refetch();
    };

    // As the Meal tab there is nothing to return to, so the arrow only shows on
    // the pushed instance. `navigation.canGoBack()` cannot tell these apart: the
    // tab reports true whenever Main itself was pushed, e.g. after login.
    const handleGoBack = () => {
        if (navigation.canGoBack()) {
            navigation.goBack();
            return;
        }

        // Reached via a reset (barcode scanner), so there is no history to pop.
        navigation.replace("Main", { initialTab: "Home" });
    };

    const handleOpenAddFood = (
        mealType: MealType,
        initialTab: "all" | "recipes" | "foods" = "all"
    ) => {
        navigation.navigate("SelectMealScreen", {
            mealType,
            diaryDate: selectedDate,
            initialTab,
        });
    };

    const handleOpenCalendar = () => {
        setVisibleCalendarMonth(parseDateKey(selectedDate));
        setIsCalendarVisible(true);
    };

    const handleSelectCalendarDate = (dateKey: string) => {
        setSelectedDate(dateKey);
        setVisibleCalendarMonth(parseDateKey(dateKey));
        setIsCalendarVisible(false);
    };

    const handleJumpToToday = () => {
        const todayKey = getLocalDateKey();
        setSelectedDate(todayKey);
        setVisibleCalendarMonth(parseDateKey(todayKey));
        setIsCalendarVisible(false);
    };

    const handleOpenCalorieGoal = () => {
        setCalorieGoalInput(calorieGoal > 0 ? String(Math.round(calorieGoal)) : "");
        setProteinGoalInput(proteinGoal > 0 ? String(Math.round(proteinGoal)) : "");
        setCarbsGoalInput(carbsGoal > 0 ? String(Math.round(carbsGoal)) : "");
        setFatGoalInput(fatGoal > 0 ? String(Math.round(fatGoal)) : "");
        setCalorieGoalFeedback("");
        setIsCalorieGoalModalVisible(true);
    };

    const handleCloseCalorieGoal = () => {
        if (!setCalorieGoalMutation.isPending) {
            setIsCalorieGoalModalVisible(false);
        }
    };

    const handleSaveCalorieGoal = async () => {
        const calories = Number(calorieGoalInput);
        const protein = parseOptionalMacroGoal(proteinGoalInput);
        const carbs = parseOptionalMacroGoal(carbsGoalInput);
        const fat = parseOptionalMacroGoal(fatGoalInput);

        if (!token || setCalorieGoalMutation.isPending) {
            return;
        }

        if (!Number.isInteger(calories) || calories <= 0) {
            setCalorieGoalFeedback("Enter a valid calorie goal.");
            return;
        }

        if (protein === null || carbs === null || fat === null) {
            setCalorieGoalFeedback("Optional macro goals must be whole grams.");
            return;
        }

        setCalorieGoalFeedback("");

        try {
            const response = await setCalorieGoalMutation.mutateAsync({
                calories,
                protein,
                carbs,
                fat,
                effectiveDate: selectedDate,
            });

            setIsCalorieGoalModalVisible(false);
            setToastMsg(response.message);
        } catch (error) {
            setCalorieGoalFeedback(getCalorieGoalErrorMessage(error));
        }
    };

    const handleOpenEditFood = (food: FoodDiaryMeal) => {
        if (deleteFoodMutation.isPending || updateFoodMutation.isPending) {
            return;
        }

        setEditingFood(food);
        setEditQuantityInput(formatQuantity(food.quantity));
        setEditFoodFeedback("");
    };

    const handleCloseEditFood = () => {
        if (!updateFoodMutation.isPending) {
            setEditingFood(null);
            setEditQuantityInput("");
            setEditFoodFeedback("");
        }
    };

    const handleSaveFoodEdit = async () => {
        if (!editingFood || !token || updateFoodMutation.isPending) {
            return;
        }

        const quantity = Number(editQuantityInput);
        if (!Number.isFinite(quantity) || quantity <= 0) {
            setEditFoodFeedback("Enter a valid amount.");
            return;
        }

        const scale = editingFood.quantity > 0 ? quantity / editingFood.quantity : 1;
        setEditFoodFeedback("");

        try {
            const response = await updateFoodMutation.mutateAsync({
                mealId: editingFood.id,
                payload: {
                    quantity,
                    unit: editingFood.unit,
                    ...(editingFood.servingOptionId ? { servingOptionId: editingFood.servingOptionId } : {}),
                    ...(editingFood.calculatedGrams
                        ? { calculatedGrams: editingFood.calculatedGrams * scale }
                        : {}),
                    calories: Math.max(0, editingFood.calories * scale),
                    protein: Math.max(0, editingFood.proteinGrams * scale),
                    carbs: Math.max(0, editingFood.carbsGrams * scale),
                    fat: Math.max(0, editingFood.fatGrams * scale),
                },
            });

            setEditingFood(null);
            setEditQuantityInput("");
            setToastMsg(response.message || "Food updated");
        } catch (error) {
            setEditFoodFeedback("Could not update food.");
        }
    };

    const handleDeleteFood = (food: FoodDiaryMeal) => {
        if (deleteFoodMutation.isPending || updateFoodMutation.isPending) {
            return;
        }

        setPendingDeleteFood(food);
    };

    const confirmDeleteFood = () => {
        const food = pendingDeleteFood;
        if (!food || deleteFoodMutation.isPending || updateFoodMutation.isPending) {
            return;
        }

        setPendingDeleteFood(null);
        setDeletingMealId(food.id);
        void deleteFoodMutation.mutateAsync(food.id)
            .then(() => setToastMsg("Food removed from diary"))
            .catch(() => setToastMsg("Could not remove food"))
            .finally(() => setDeletingMealId(null));
    };

    return (
        // Rendered as the Meal tab inside MainShell, which already applies the
        // top inset for TopNavbar and the bottom inset for the navbar. Claiming
        // those edges here would pad the header a second time.
        <SafeAreaView edges={["left", "right"]} style={styles.container}>
            <StatusBar barStyle={getStatusBarStyle()} />
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />

            <View style={styles.header}>
                {embedded ? null : (
                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel="Go back"
                        hitSlop={8}
                        style={styles.headerIconButton}
                        onPress={handleGoBack}
                    >
                        <ArrowLeft color={colors.text} size={19} />
                    </TouchableOpacity>
                )}

                <View style={styles.headerCopy}>
                    <Text style={styles.headerEyebrow}>Nutrition log</Text>
                    <Text style={styles.title}>Diary</Text>
                </View>

                <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Open diary calendar"
                    activeOpacity={0.86}
                    style={styles.datePill}
                    onPress={handleOpenCalendar}
                >
                    <CalendarDays color={colors.accent} size={13} />
                    <Text style={styles.datePillText} numberOfLines={1} ellipsizeMode="tail">
                        {formatDateLabel(selectedDate)}
                    </Text>
                    <ChevronDown color={colors.textMuted} size={13} />
                </TouchableOpacity>
            </View>

            <SmoothScrollView contentContainerStyle={styles.scrollContent}>
                <View style={styles.calorieCard}>
                    <View style={styles.calorieHeaderRow}>
                        <View>
                            <Text style={styles.sectionEyebrow}>Daily target</Text>
                            <Text style={styles.calorieHeading}>Calories left</Text>
                        </View>
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Edit calorie goal"
                            activeOpacity={0.86}
                            style={styles.calorieGoalBtn}
                            onPress={handleOpenCalorieGoal}
                        >
                            <SlidersHorizontal color={colors.accent} size={12} />
                            <Text style={styles.calorieGoalBtnText}>
                                {calorieGoal > 0 ? "Edit goal" : "Set goal"}
                            </Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.calorieTop}>
                        <View style={styles.calorieRingBlock}>
                            <View style={styles.circleWrap}>
                                <AnimatedProgressRing
                                    progress={calorieProgress}
                                    size={CALORIE_RING_SIZE}
                                    strokeWidth={CALORIE_RING_STROKE}
                                    progressColor={colors.accent}
                                    trackColor={colors.border}
                                />
                                <View style={styles.circleCenter}>
                                    <Text style={styles.circleText}>
                                        {formatRoundedNumber(caloriesRemaining)}
                                    </Text>
                                    <Text style={styles.circleLabel}>kcal left</Text>
                                </View>
                            </View>
                        </View>

                        <View style={styles.targetStats}>
                            <View style={styles.targetStatRow}>
                                <View style={[styles.targetStatIcon, styles.targetStatIconBase]}>
                                    <Flag color={colors.textMuted} size={12} />
                                </View>
                                <Text style={styles.targetStatLabel}>Base goal</Text>
                                <Text style={styles.targetStatValue}>
                                    {formatRoundedNumber(calorieGoal)}
                                </Text>
                            </View>
                            <View style={styles.targetStatRow}>
                                <View style={[styles.targetStatIcon, styles.targetStatIconFood]}>
                                    <Utensils color={colors.accent} size={12} />
                                </View>
                                <Text style={styles.targetStatLabel}>Food</Text>
                                <Text style={styles.targetStatValue}>
                                    -{formatRoundedNumber(caloriesConsumed)}
                                </Text>
                            </View>
                            <View style={styles.targetStatRow}>
                                <View style={[styles.targetStatIcon, styles.targetStatIconExercise]}>
                                    <Dumbbell color={colors.success} size={12} />
                                </View>
                                <Text style={styles.targetStatLabel}>Exercise</Text>
                                <Text style={styles.targetStatValue}>
                                    +{formatRoundedNumber(workoutCalories)}
                                </Text>
                            </View>
                            <View style={styles.targetStatRow}>
                                <View style={[styles.targetStatIcon, styles.targetStatIconSteps]}>
                                    <Footprints color={colors.warning} size={12} />
                                </View>
                                <Text style={styles.targetStatLabel}>Steps</Text>
                                <Text style={styles.targetStatValue}>
                                    +{formatRoundedNumber(stepCalories)}
                                </Text>
                            </View>
                        </View>
                    </View>

                    <View style={styles.cardDivider} />

                    <View style={styles.macroSummaryRow}>
                        {macroRows.map((macro, index) => {
                            const macroProgress = macro.goal > 0
                                ? clampPercent((macro.value / macro.goal) * 100)
                                : 0;
                            const macroFillStyle = index === 0
                                ? styles.macroFillProtein
                                : index === 1
                                    ? styles.macroFillCarbs
                                    : styles.macroFillFat;

                            return (
                                <View key={macro.label} style={styles.macroSummaryItem}>
                                    <View style={styles.macroTextLine}>
                                        <Text style={styles.macroLabel}>{macro.label}</Text>
                                        <Text style={styles.macroValue}>
                                            {formatRoundedNumber(macro.value)}
                                            {macro.goal > 0
                                                ? ` / ${formatRoundedNumber(macro.goal)}g`
                                                : "g"}
                                        </Text>
                                    </View>
                                    <View style={styles.macroTrack}>
                                        <View
                                            style={[
                                                styles.macroFill,
                                                macroFillStyle,
                                                { width: `${macroProgress}%` },
                                            ]}
                                        />
                                    </View>
                                </View>
                            );
                        })}
                    </View>
                </View>

                {isLoading ? (
                    <View style={styles.loadingCard}>
                        <ActivityIndicator color={colors.accent} />
                        <Text style={styles.loadingText}>Loading diary...</Text>
                    </View>
                ) : hasError ? (
                    <View style={styles.loadingCard}>
                        <Text style={styles.errorText}>Could not load this diary date.</Text>
                        <TouchableOpacity style={styles.retryBtn} onPress={handleRetry}>
                            <Text style={styles.retryText}>Retry</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    <View style={styles.mealsList}>
                        <View style={styles.sectionHeader}>
                            <View>
                                <Text style={styles.sectionEyebrow}>Food intake</Text>
                                <Text style={styles.sectionTitle}>Meals</Text>
                            </View>
                            <Text style={styles.mealCountText}>
                                {formatRoundedNumber(caloriesConsumed)} / {formatRoundedNumber(calorieGoal)} kcal
                            </Text>
                        </View>

                        {MEAL_SECTIONS.map((section) => {
                            const sectionMeals = mealsByType[section.type];
                            const MealIcon = section.icon;
                            const sectionCalories = getMealCalories(sectionMeals);
                            const sectionProgress = section.recommendedCalories > 0
                                ? clampPercent((sectionCalories / section.recommendedCalories) * 100)
                                : 0;
                            const hasLoggedFood = sectionMeals.length > 0;

                            return (
                                <View
                                    key={section.type}
                                    style={[
                                        styles.mealCard,
                                        hasLoggedFood && styles.mealCardLogged,
                                    ]}
                                >
                                    {hasLoggedFood ? (
                                        <>
                                            <TouchableOpacity
                                                accessibilityRole="button"
                                                accessibilityLabel={`Add food to ${section.title}`}
                                                activeOpacity={0.86}
                                                style={styles.loggedMealHeader}
                                                onPress={() => handleOpenAddFood(section.type, "all")}
                                            >
                                                <View style={styles.mealTitleRow}>
                                                    <View style={styles.mealIconWrap}>
                                                        <MealIcon color={colors.accent} size={17} />
                                                    </View>
                                                    <View style={styles.loggedMealTitleBlock}>
                                                        <Text style={styles.mealTitle}>{section.title}</Text>
                                                        <View style={styles.mealProgressTrack}>
                                                            <View
                                                                style={[
                                                                    styles.mealProgressFill,
                                                                    { width: `${sectionProgress}%` },
                                                                ]}
                                                            />
                                                        </View>
                                                    </View>
                                                </View>

                                                <View style={styles.mealCaloriesBlock}>
                                                    <Text style={styles.mealCaloriesText}>
                                                        {formatRoundedNumber(sectionCalories)}
                                                    </Text>
                                                    <Text style={styles.mealGoalText}>
                                                        of {formatRoundedNumber(section.recommendedCalories)}
                                                    </Text>
                                                </View>
                                            </TouchableOpacity>

                                            <View style={styles.foodList}>
                                                {sectionMeals.map((food) => (
                                                    <View key={food.id} style={styles.foodRow}>
                                                        <TouchableOpacity
                                                            accessibilityRole="button"
                                                            accessibilityLabel={`Edit ${food.name}`}
                                                            activeOpacity={0.82}
                                                            style={styles.foodCopy}
                                                            onPress={() => handleOpenEditFood(food)}
                                                        >
                                                            <View style={styles.foodNameRow}>
                                                                <Text style={styles.foodName} numberOfLines={1}>
                                                                    {food.name}
                                                                </Text>
                                                                {food.isVerified ? (
                                                                    <CheckCircle
                                                                        color={colors.accent}
                                                                        fill={colors.accentSoft}
                                                                        size={13}
                                                                        strokeWidth={2.4}
                                                                    />
                                                                ) : null}
                                                            </View>
                                                            <Text style={styles.foodSubtitle} numberOfLines={1}>
                                                                {`${formatServingAmount(food.quantity, food.unit)} - P:${formatRoundedNumber(food.proteinGrams)} C:${formatRoundedNumber(food.carbsGrams)} F:${formatRoundedNumber(food.fatGrams)}`}
                                                            </Text>
                                                        </TouchableOpacity>

                                                        <View style={styles.foodActions}>
                                                            <Text style={styles.foodKcal}>
                                                                {formatRoundedNumber(food.calories)}
                                                            </Text>
                                                            <TouchableOpacity
                                                                accessibilityRole="button"
                                                                accessibilityLabel={`Edit ${food.name}`}
                                                                hitSlop={7}
                                                                style={styles.editFoodButton}
                                                                disabled={deleteFoodMutation.isPending || updateFoodMutation.isPending}
                                                                onPress={() => handleOpenEditFood(food)}
                                                            >
                                                                <Pencil
                                                                    color={colors.accent}
                                                                    size={13}
                                                                    strokeWidth={2}
                                                                />
                                                            </TouchableOpacity>
                                                            <TouchableOpacity
                                                                accessibilityRole="button"
                                                                accessibilityLabel={`Remove ${food.name}`}
                                                                hitSlop={7}
                                                                style={styles.deleteFoodButton}
                                                                disabled={deleteFoodMutation.isPending || updateFoodMutation.isPending}
                                                                onPress={() => handleDeleteFood(food)}
                                                            >
                                                                {deletingMealId === food.id ? (
                                                                    <ActivityIndicator
                                                                        size="small"
                                                                        color={colors.textMuted}
                                                                    />
                                                                ) : (
                                                                    <Trash2
                                                                        color={colors.textMuted}
                                                                        size={14}
                                                                        strokeWidth={1.9}
                                                                    />
                                                                )}
                                                            </TouchableOpacity>
                                                        </View>
                                                    </View>
                                                ))}
                                            </View>

                                            <TouchableOpacity
                                                accessibilityRole="button"
                                                accessibilityLabel={`Add food to ${section.title}`}
                                                activeOpacity={0.86}
                                                style={styles.addFoodBox}
                                                onPress={() => handleOpenAddFood(section.type, "all")}
                                            >
                                                <Plus color={colors.accent} size={14} strokeWidth={2.4} />
                                                <Text style={styles.addFoodText}>Add food</Text>
                                            </TouchableOpacity>
                                        </>
                                    ) : (
                                        <TouchableOpacity
                                            accessibilityRole="button"
                                            accessibilityLabel={`Add food to ${section.title}`}
                                            activeOpacity={0.86}
                                            style={styles.emptyMealRow}
                                            onPress={() => handleOpenAddFood(section.type, "all")}
                                        >
                                            <View style={styles.mealTitleRow}>
                                                <View style={styles.mealIconWrap}>
                                                    <MealIcon color={colors.textMuted} size={17} />
                                                </View>
                                                <View style={styles.emptyMealCopy}>
                                                    <Text style={[styles.mealTitle, styles.emptyMealTitle]}>
                                                        {section.title}
                                                    </Text>
                                                </View>
                                            </View>

                                            <View style={styles.mealNavigateButton}>
                                                <Plus
                                                    color={colors.accent}
                                                    size={18}
                                                    strokeWidth={2.4}
                                                />
                                            </View>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            );
                        })}
                    </View>
                )}
            </SmoothScrollView>

            <Modal
                visible={isCalendarVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setIsCalendarVisible(false)}
            >
                <View style={styles.calendarBackdrop}>
                    <View style={styles.calendarCard}>
                        <View style={styles.calendarHeader}>
                            <View>
                                <Text style={styles.calendarEyebrow}>Diary history</Text>
                                <Text style={styles.calendarTitle}>
                                    {formatMonthLabel(visibleCalendarMonth)}
                                </Text>
                            </View>

                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel="Close calendar"
                                style={styles.calendarCloseBtn}
                                onPress={() => setIsCalendarVisible(false)}
                                activeOpacity={0.78}
                                hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
                            >
                                <X color={colors.accent} size={20} />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.calendarControls}>
                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel="Previous month"
                                style={styles.calendarNavBtn}
                                onPress={() => setVisibleCalendarMonth((month) => shiftMonth(month, -1))}
                            >
                                <ChevronLeft color={colors.text} size={18} />
                            </TouchableOpacity>

                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel="Go to today"
                                style={styles.calendarTodayBtn}
                                onPress={handleJumpToToday}
                            >
                                <Text style={styles.calendarTodayText}>Today</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel="Next month"
                                style={styles.calendarNavBtn}
                                onPress={() => setVisibleCalendarMonth((month) => shiftMonth(month, 1))}
                            >
                                <ChevronRight color={colors.text} size={18} />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.weekdayRow}>
                            {WEEKDAY_LABELS.map((weekday) => (
                                <Text key={weekday} style={styles.weekdayText}>
                                    {weekday}
                                </Text>
                            ))}
                        </View>

                        <View style={styles.calendarGrid}>
                            {calendarDays.map((day) => {
                                const isLoggedDate = day.isCurrentMonth
                                    && loggedDateSet.has(day.dateKey);

                                return (
                                    <TouchableOpacity
                                        key={day.dateKey}
                                        accessibilityRole="button"
                                        accessibilityLabel={`Open diary for ${day.dateKey}${isLoggedDate ? ", logged" : ""}`}
                                        activeOpacity={0.82}
                                        style={[
                                            styles.calendarDay,
                                            !day.isCurrentMonth && styles.calendarDayMuted,
                                            day.isToday && styles.calendarDayToday,
                                            isLoggedDate && styles.calendarDayLogged,
                                            day.isSelected && styles.calendarDaySelected,
                                        ]}
                                        onPress={() => handleSelectCalendarDate(day.dateKey)}
                                    >
                                        <Text
                                            style={[
                                                styles.calendarDayText,
                                                !day.isCurrentMonth && styles.calendarDayMutedText,
                                                isLoggedDate && styles.calendarDayLoggedText,
                                                day.isSelected && styles.calendarDaySelectedText,
                                            ]}
                                            numberOfLines={1}
                                            ellipsizeMode="tail"
                                        >
                                            {day.dayNumber}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>
                </View>
            </Modal>


            <SequencedBottomSheetModal
                visible={editingFood !== null}
                onClose={handleCloseEditFood}
                sheetStyle={[styles.modalCard, styles.sequencedModalCard]}
                containerStyle={styles.sequencedModalContainer}
                backdropColor={colors.overlay}
                position="center"
                avoidKeyboard
            >
                {(closeSheet) => (
                    <>
                        <View style={styles.modalHeader}>
                            <View>
                                <Text style={styles.modalEyebrow}>{editingFood?.mealType ?? "Food"}</Text>
                                <Text style={styles.modalTitle}>Edit Food</Text>
                            </View>

                            <TouchableOpacity
                                style={styles.modalCloseBtn}
                                disabled={updateFoodMutation.isPending}
                                onPress={closeSheet}
                            >
                                <X color={colors.textSecondary} size={19} />
                            </TouchableOpacity>
                        </View>

                        <Text style={styles.modalDescription} numberOfLines={2}>
                            {editingFood?.name ?? "Update the logged food amount."}
                        </Text>

                        <Text style={styles.inputLabel}>Amount</Text>
                        <View style={styles.servingRow}>
                            <TextInput
                                autoFocus
                                value={editQuantityInput}
                                onChangeText={(value) => {
                                    const sanitized = value.replace(/[^0-9.]/g, "");
                                    const [whole, ...decimalParts] = sanitized.split(".");
                                    const nextValue = decimalParts.length > 0
                                        ? `${whole}.${decimalParts.join("")}`
                                        : whole;
                                    setEditQuantityInput(nextValue);
                                    setEditFoodFeedback("");
                                }}
                                keyboardType="decimal-pad"
                                placeholder="1"
                                placeholderTextColor={colors.textMuted}
                                style={[styles.modalInput, styles.servingInput]}
                            />
                            <View style={styles.unitPill}>
                                <Text style={styles.unitText}>{editingFood?.unit ?? "unit"}</Text>
                            </View>
                        </View>

                        {editingFood ? (
                            <Text style={styles.editFoodPreviewText}>
                                About {formatRoundedNumber(editPreviewCalories)} kcal
                            </Text>
                        ) : null}

                        {editFoodFeedback ? (
                            <Text style={styles.modalErrorText}>{editFoodFeedback}</Text>
                        ) : null}

                        <View style={styles.modalActions}>
                            <TouchableOpacity
                                style={styles.cancelBtn}
                                disabled={updateFoodMutation.isPending}
                                onPress={closeSheet}
                            >
                                <Text style={styles.cancelBtnText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[
                                    styles.saveFoodBtn,
                                    updateFoodMutation.isPending && styles.saveFoodBtnDisabled,
                                ]}
                                disabled={updateFoodMutation.isPending}
                                onPress={handleSaveFoodEdit}
                            >
                                {updateFoodMutation.isPending ? (
                                    <ActivityIndicator size="small" />
                                ) : (
                                    <Text style={styles.saveFoodBtnText}>Save Food</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </>
                )}
            </SequencedBottomSheetModal>

            <SequencedBottomSheetModal
                visible={isCalorieGoalModalVisible}
                onClose={handleCloseCalorieGoal}
                sheetStyle={[styles.modalCard, styles.sequencedModalCard]}
                containerStyle={styles.sequencedModalContainer}
                backdropColor={colors.overlay}
                position="center"
                avoidKeyboard
            >
                {(closeSheet) => (
                    <>
                        <View style={styles.modalHeader}>
                            <View>
                                <Text style={styles.modalEyebrow}>
                                    {formatDateLabel(selectedDate)}
                                </Text>
                                <Text style={styles.modalTitle}>Nutrition Goal</Text>
                            </View>

                            <TouchableOpacity
                                style={styles.modalCloseBtn}
                                disabled={setCalorieGoalMutation.isPending}
                                onPress={closeSheet}
                            >
                                <X color={colors.textSecondary} size={19} />
                            </TouchableOpacity>
                        </View>

                        <Text style={styles.modalDescription}>
                            Set your daily target. It applies from this date onward.
                        </Text>

                        <Text style={styles.inputLabel}>Daily calorie goal</Text>
                        <View style={styles.servingRow}>
                            <TextInput
                                autoFocus
                                value={calorieGoalInput}
                                onChangeText={(value) => {
                                    setCalorieGoalInput(value.replace(/\D/g, ""));
                                    setCalorieGoalFeedback("");
                                }}
                                keyboardType="number-pad"
                                placeholder="2000"
                                placeholderTextColor={colors.textMuted}
                                style={[styles.modalInput, styles.servingInput]}
                            />
                            <View style={styles.unitPill}>
                                <Text style={styles.unitText}>kcal</Text>
                            </View>
                        </View>

                        <Text style={styles.inputLabel}>Protein goal (optional)</Text>
                        <View style={styles.servingRow}>
                            <TextInput
                                value={proteinGoalInput}
                                onChangeText={(value) => {
                                    setProteinGoalInput(value.replace(/\D/g, ""));
                                    setCalorieGoalFeedback("");
                                }}
                                keyboardType="number-pad"
                                placeholder="150"
                                placeholderTextColor={colors.textMuted}
                                style={[styles.modalInput, styles.servingInput]}
                            />
                            <View style={styles.unitPill}>
                                <Text style={styles.unitText}>g</Text>
                            </View>
                        </View>

                        <Text style={styles.inputLabel}>Carbs goal (optional)</Text>
                        <View style={styles.servingRow}>
                            <TextInput
                                value={carbsGoalInput}
                                onChangeText={(value) => {
                                    setCarbsGoalInput(value.replace(/\D/g, ""));
                                    setCalorieGoalFeedback("");
                                }}
                                keyboardType="number-pad"
                                placeholder="225"
                                placeholderTextColor={colors.textMuted}
                                style={[styles.modalInput, styles.servingInput]}
                            />
                            <View style={styles.unitPill}>
                                <Text style={styles.unitText}>g</Text>
                            </View>
                        </View>

                        <Text style={styles.inputLabel}>Fat goal (optional)</Text>
                        <View style={styles.servingRow}>
                            <TextInput
                                value={fatGoalInput}
                                onChangeText={(value) => {
                                    setFatGoalInput(value.replace(/\D/g, ""));
                                    setCalorieGoalFeedback("");
                                }}
                                keyboardType="number-pad"
                                placeholder="70"
                                placeholderTextColor={colors.textMuted}
                                style={[styles.modalInput, styles.servingInput]}
                            />
                            <View style={styles.unitPill}>
                                <Text style={styles.unitText}>g</Text>
                            </View>
                        </View>

                        {calorieGoalFeedback ? (
                            <Text style={styles.modalErrorText}>{calorieGoalFeedback}</Text>
                        ) : null}

                        <View style={styles.modalActions}>
                            <TouchableOpacity
                                style={styles.cancelBtn}
                                disabled={setCalorieGoalMutation.isPending}
                                onPress={closeSheet}
                            >
                                <Text style={styles.cancelBtnText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[
                                    styles.saveFoodBtn,
                                    setCalorieGoalMutation.isPending &&
                                        styles.saveFoodBtnDisabled,
                                ]}
                                disabled={setCalorieGoalMutation.isPending}
                                onPress={handleSaveCalorieGoal}
                            >
                                {setCalorieGoalMutation.isPending ? (
                                    <ActivityIndicator size="small" />
                                ) : (
                                    <Text style={styles.saveFoodBtnText}>Save Goal</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </>
                )}
            </SequencedBottomSheetModal>

            <Modal
                visible={pendingDeleteFood !== null}
                transparent
                animationType="fade"
                onRequestClose={() => setPendingDeleteFood(null)}
            >
                <View style={styles.modalBackdrop}>
                    <View style={styles.modalCard}>
                        <View style={styles.modalHeader}>
                            <View>
                                <Text style={styles.modalEyebrow}>
                                    {pendingDeleteFood?.mealType ?? "Food"}
                                </Text>
                                <Text style={styles.modalTitle}>Remove food?</Text>
                            </View>

                            <TouchableOpacity
                                style={styles.modalCloseBtn}
                                disabled={deleteFoodMutation.isPending}
                                onPress={() => setPendingDeleteFood(null)}
                            >
                                <X color={colors.textSecondary} size={19} />
                            </TouchableOpacity>
                        </View>

                        <Text style={styles.modalDescription} numberOfLines={2}>
                            This will remove {pendingDeleteFood?.name ?? "this food"} from your diary.
                        </Text>

                        <View style={styles.modalActions}>
                            <TouchableOpacity
                                style={styles.cancelBtn}
                                disabled={deleteFoodMutation.isPending}
                                onPress={() => setPendingDeleteFood(null)}
                            >
                                <Text style={styles.cancelBtnText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[
                                    styles.removeFoodBtn,
                                    deleteFoodMutation.isPending && styles.saveFoodBtnDisabled,
                                ]}
                                disabled={deleteFoodMutation.isPending}
                                onPress={confirmDeleteFood}
                            >
                                {deleteFoodMutation.isPending ? (
                                    <ActivityIndicator size="small" color={colors.onDanger} />
                                ) : (
                                    <Text style={styles.removeFoodBtnText}>Remove</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
};

export default DiaryScreen;
