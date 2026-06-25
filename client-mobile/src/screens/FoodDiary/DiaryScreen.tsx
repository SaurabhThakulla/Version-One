import React, { useMemo, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Modal,
    Platform,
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
    ChevronLeft,
    ChevronRight,
    Cookie,
    Moon,
    Plus,
    Sun,
    Sunrise,
    Trash2,
    X,
} from "lucide-react-native";

import SmoothScrollView from "../../components/ui/SmoothScrollView";
import AnimatedProgressRing from "../../components/ui/AnimatedProgressRing";
import TopToast from "../../components/TopToast";
import { FoodDiaryMeal } from "../../api/foodDiary";
import {
    useDeleteFoodDiaryMealMutation,
    useSetCalorieGoalMutation,
} from "../../hooks/mutations/useFoodDiaryMutation";
import {
    useFoodDiaryQuery,
    useNutritionSummaryQuery,
} from "../../hooks/queries/useFoodDiaryQuery";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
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

const CALORIE_RING_SIZE = 126;
const CALORIE_RING_STROKE = 8;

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

const shiftDate = (dateKey: string, numberOfDays: number) => {
    const date = parseDateKey(dateKey);
    date.setDate(date.getDate() + numberOfDays);
    return getLocalDateKey(date);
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

const formatDateSubLabel = (dateKey: string) =>
    parseDateKey(dateKey).toLocaleDateString(undefined, {
        weekday: "long",
        month: "short",
        day: "numeric",
    });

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

const DiaryScreen: React.FC = () => {
    const navigation = useNavigation<DiaryNavigation>();
    const token = useAuthStore((state) => state.accessToken);
    const [selectedDate, setSelectedDate] = useState(getLocalDateKey);
    const [isCalorieGoalModalVisible, setIsCalorieGoalModalVisible] = useState(false);
    const [calorieGoalInput, setCalorieGoalInput] = useState("");
    const [proteinGoalInput, setProteinGoalInput] = useState("");
    const [carbsGoalInput, setCarbsGoalInput] = useState("");
    const [fatGoalInput, setFatGoalInput] = useState("");
    const [calorieGoalFeedback, setCalorieGoalFeedback] = useState("");
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [deletingMealId, setDeletingMealId] = useState<string | null>(null);
    const diaryQuery = useFoodDiaryQuery(selectedDate);
    const nutritionQuery = useNutritionSummaryQuery(selectedDate);
    const setCalorieGoalMutation = useSetCalorieGoalMutation();
    const deleteFoodMutation = useDeleteFoodDiaryMealMutation(selectedDate);
    const meals = diaryQuery.data?.meals ?? [];
    const nutrition = nutritionQuery.data;

    useRefreshOnFocus(diaryQuery.refetch, Boolean(token));
    useRefreshOnFocus(nutritionQuery.refetch, Boolean(token));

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
    const caloriesRemaining = Math.max(calorieGoal - caloriesConsumed, 0);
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
    const calorieProgressPercent = calorieGoal > 0
        ? clampPercent((caloriesConsumed / calorieGoal) * 100)
        : 0;
    const calorieProgress = Math.round(calorieProgressPercent);
    const isLoading = diaryQuery.isLoading || nutritionQuery.isLoading;
    const hasError = diaryQuery.isError || nutritionQuery.isError;

    const handleRetry = () => {
        void diaryQuery.refetch();
        void nutritionQuery.refetch();
    };

    const handleGoBack = () => {
        if (navigation.canGoBack()) {
            navigation.goBack();
            return;
        }

        navigation.replace("Main", { initialTab: "Home" });
    };

    const handleOpenAddFood = (
        mealType: MealType,
        initialTab: "all" | "meals" | "recipes" | "foods" = "all"
    ) => {
        navigation.navigate("SelectMealScreen", {
            mealType,
            diaryDate: selectedDate,
            initialTab,
        });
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

    const handleDeleteFood = (food: FoodDiaryMeal) => {
        if (deleteFoodMutation.isPending) {
            return;
        }

        Alert.alert(
            "Remove food?",
            "This will remove the food from your diary.",
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Remove",
                    style: "destructive",
                    onPress: () => {
                        setDeletingMealId(food.id);
                        void deleteFoodMutation.mutateAsync(food.id)
                            .then(() => setToastMsg("Food removed from diary"))
                            .catch(() => setToastMsg("Could not remove food"))
                            .finally(() => setDeletingMealId(null));
                    },
                },
            ]
        );
    };

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle={getStatusBarStyle()} backgroundColor={colors.background} />
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />

            <View style={styles.header}>
                <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                    hitSlop={8}
                    style={styles.headerIconButton}
                    onPress={handleGoBack}
                >
                    <ArrowLeft color={colors.text} size={19} />
                </TouchableOpacity>

                <View style={styles.headerCopy}>
                    <Text style={styles.headerEyebrow}>Nutrition log</Text>
                    <Text style={styles.title}>Diary</Text>
                </View>
            </View>

            <SmoothScrollView contentContainerStyle={styles.scrollContent}>
                <View style={styles.dateSelector}>
                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel="Previous day"
                        style={styles.dateArrow}
                        onPress={() => setSelectedDate((date) => shiftDate(date, -1))}
                    >
                        <ChevronLeft color={colors.text} size={20} />
                    </TouchableOpacity>

                    <View style={styles.todayBox}>
                        <CalendarDays color={colors.accent} size={16} />
                        <View>
                            <Text style={styles.todayText}>{formatDateLabel(selectedDate)}</Text>
                            <Text style={styles.todaySubText}>{formatDateSubLabel(selectedDate)}</Text>
                        </View>
                    </View>

                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel="Next day"
                        style={styles.dateArrow}
                        onPress={() => setSelectedDate((date) => shiftDate(date, 1))}
                    >
                        <ChevronRight color={colors.text} size={20} />
                    </TouchableOpacity>
                </View>

                <View style={styles.calorieCard}>
                    <View style={styles.calorieCardGlow} />

                    <View style={styles.calorieHeaderRow}>
                        <View>
                            <Text style={styles.sectionEyebrow}>Daily target</Text>
                            <Text style={styles.calorieHeading}>Calories remaining</Text>
                        </View>
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Edit calorie goal"
                            activeOpacity={0.86}
                            style={styles.calorieGoalBtn}
                            onPress={handleOpenCalorieGoal}
                        >
                            <Text style={styles.calorieGoalBtnText}>
                                {calorieGoal > 0 ? "Edit goal" : "Set goal"}
                            </Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.calorieTop}>
                        <View style={styles.calorieHero}>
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
                            <Text style={styles.goalText}>
                                {formatRoundedNumber(caloriesConsumed)} / {formatRoundedNumber(calorieGoal)} kcal
                            </Text>
                        </View>

                        <View style={styles.macroPanel}>
                            {macroRows.map((macro) => {
                                const macroProgress = macro.goal > 0
                                    ? clampPercent((macro.value / macro.goal) * 100)
                                    : 0;

                                return (
                                    <View key={macro.label} style={styles.macroRow}>
                                        <View style={styles.macroHeader}>
                                            <Text style={styles.macroLabel}>{macro.label}</Text>
                                            <Text style={styles.macroValue}>
                                                {formatRoundedNumber(macro.value)}g
                                                {macro.goal > 0 ? ` / ${formatRoundedNumber(macro.goal)}g` : ""}
                                            </Text>
                                        </View>
                                        <View style={styles.macroTrack}>
                                            <View style={[styles.macroFill, { width: `${macroProgress}%` }]} />
                                        </View>
                                    </View>
                                );
                            })}
                        </View>
                    </View>

                    <View style={styles.calorieStatsRow}>
                        <View style={styles.calorieStatPill}>
                            <Text style={styles.statValue}>{formatRoundedNumber(caloriesConsumed)}</Text>
                            <Text style={styles.statLabel}>Consumed</Text>
                        </View>
                        <View style={styles.calorieStatPill}>
                            <Text style={styles.statValue}>{formatRoundedNumber(calorieGoal)}</Text>
                            <Text style={styles.statLabel}>Goal</Text>
                        </View>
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
                                {meals.length} item{meals.length === 1 ? "" : "s"}
                            </Text>
                        </View>

                        {MEAL_SECTIONS.map((section) => {
                            const sectionMeals = mealsByType[section.type];
                            const MealIcon = section.icon;
                            const sectionCalories = getMealCalories(sectionMeals);

                            return (
                                <View key={section.type} style={styles.mealCard}>
                                    <TouchableOpacity
                                        accessibilityRole="button"
                                        accessibilityLabel={`Open ${section.title} food log`}
                                        activeOpacity={0.86}
                                        style={styles.mealHeader}
                                        onPress={() => handleOpenAddFood(section.type, "all")}
                                    >
                                        <View style={styles.mealTitleRow}>
                                            <View style={styles.mealIconWrap}>
                                                <MealIcon color={colors.accent} size={17} />
                                            </View>
                                            <View>
                                                <Text style={styles.mealTitle}>{section.title}</Text>
                                                <Text style={styles.mealHelper}>
                                                    Recommended: {section.recommendedCalories} kcal
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={styles.mealHeaderActions}>
                                            {sectionCalories > 0 ? (
                                                <View style={styles.mealLoggedBadge}>
                                                    <Text style={styles.mealLoggedText}>
                                                        {formatRoundedNumber(sectionCalories)} kcal
                                                    </Text>
                                                </View>
                                            ) : null}
                                            <View style={styles.mealNavigateButton}>
                                                <Plus
                                                    color={colors.accent}
                                                    size={17}
                                                    strokeWidth={2.4}
                                                />
                                            </View>
                                        </View>
                                    </TouchableOpacity>

                                    {sectionMeals.length > 0 ? (
                                        <View style={styles.foodList}>
                                            {sectionMeals.map((food) => (
                                                <View key={food.id} style={styles.foodRow}>
                                                    <View style={styles.foodLeft}>
                                                        <View style={styles.foodCopy}>
                                                            <View style={styles.foodNameRow}>
                                                                <Text style={styles.foodName} numberOfLines={1}>
                                                                    {food.name}
                                                                </Text>
                                                                {food.isVerified ? (
                                                                    <CheckCircle
                                                                        color={colors.accent}
                                                                        fill={colors.accentSoft}
                                                                        size={14}
                                                                        strokeWidth={2.4}
                                                                    />
                                                                ) : null}
                                                            </View>
                                                            <Text
                                                                style={styles.foodSubtitle}
                                                                numberOfLines={1}
                                                            >
                                                                {food.ingredients?.length
                                                                    ? food.ingredients
                                                                        .map((ingredient) => ingredient.name)
                                                                        .join(" + ")
                                                                    : formatServingAmount(
                                                                        food.quantity,
                                                                        food.unit
                                                                    )}
                                                            </Text>
                                                            <Text style={styles.foodMacroText} numberOfLines={1}>
                                                                P {formatRoundedNumber(food.proteinGrams)}g / C{" "}
                                                                {formatRoundedNumber(food.carbsGrams)}g / F{" "}
                                                                {formatRoundedNumber(food.fatGrams)}g
                                                            </Text>
                                                        </View>
                                                    </View>

                                                    <View style={styles.foodActions}>
                                                        <View style={styles.foodRight}>
                                                            <Text style={styles.foodKcal}>
                                                                {formatRoundedNumber(food.calories)}
                                                            </Text>
                                                            <Text style={styles.foodKcalText}>kcal</Text>
                                                        </View>
                                                        <TouchableOpacity
                                                            accessibilityRole="button"
                                                            accessibilityLabel={`Remove ${food.name}`}
                                                            hitSlop={7}
                                                            style={styles.deleteFoodButton}
                                                            disabled={deleteFoodMutation.isPending}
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
                                                                    size={15}
                                                                    strokeWidth={1.9}
                                                                />
                                                            )}
                                                        </TouchableOpacity>
                                                    </View>
                                                </View>
                                            ))}
                                        </View>
                                    ) : null}
                                </View>
                            );
                        })}
                    </View>
                )}
            </SmoothScrollView>

            <Modal
                visible={isCalorieGoalModalVisible}
                transparent
                animationType="slide"
                onRequestClose={handleCloseCalorieGoal}
            >
                <KeyboardAvoidingView
                    style={styles.modalBackdrop}
                    behavior={Platform.OS === "ios" ? "padding" : undefined}
                >
                    <View style={styles.modalCard}>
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
                                onPress={handleCloseCalorieGoal}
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
                                onPress={handleCloseCalorieGoal}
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
                    </View>
                </KeyboardAvoidingView>
            </Modal>
        </SafeAreaView>
    );
};

export default DiaryScreen;
