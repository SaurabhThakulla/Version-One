import React, { useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    Image,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    StatusBar,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import axios from "axios";
import { useNavigation } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";
import {
    ArrowLeft,
    CalendarDays,
    ChevronLeft,
    ChevronRight,
    Cookie,
    Crown,
    Droplets,
    Flame,
    Heart,
    Leaf,
    Moon,
    MoreVertical,
    PieChart,
    Plus,
    Search,
    Sun,
    Sunrise,
    X,
    Zap,
} from "lucide-react-native";

import SmoothScrollView from "../../components/ui/SmoothScrollView";
import TopToast from "../../components/TopToast";
import {
    FoodDiaryMeal,
    FoodDiarySearchResult,
} from "../../api/foodDiary";
import {
    useAddSelectedFoodDiaryMealMutation,
    useSetCalorieGoalMutation,
} from "../../hooks/mutations/useFoodDiaryMutation";
import {
    useFoodDiaryFoodSearchQuery,
    useFoodDiaryQuery,
    useNutritionSummaryQuery,
} from "../../hooks/queries/useFoodDiaryQuery";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import { useAuthStore } from "../../store/authStore";
import styles from "../../styling/fooddiary/DiaryScreen.css";

type MealType = FoodDiaryMeal["mealType"];

type MealSection = {
    type: MealType;
    title: string;
    icon: React.ComponentType<{ color?: string; size?: number }>;
};

const FOOD_IMAGE_PLACEHOLDER =
    "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?q=80&w=300";
const CALORIE_RING_SIZE = 65;
const CALORIE_RING_STROKE = 6;
const CALORIE_RING_RADIUS = (CALORIE_RING_SIZE - CALORIE_RING_STROKE) / 2;
const CALORIE_RING_CIRCUMFERENCE = 2 * Math.PI * CALORIE_RING_RADIUS;

const MEAL_SECTIONS: MealSection[] = [
    { type: "breakfast", title: "Breakfast", icon: Sunrise },
    { type: "lunch", title: "Lunch", icon: Sun },
    { type: "dinner", title: "Dinner", icon: Moon },
    { type: "snack", title: "Snacks", icon: Cookie },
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

const formatRoundedNumber = (value: number) => Math.round(value).toLocaleString();

const formatQuantity = (value: number) =>
    Number.isInteger(value) ? String(value) : value.toFixed(1);

const getMealCalories = (meals: FoodDiaryMeal[]) =>
    meals.reduce((total, meal) => total + meal.calories, 0);

const getAddFoodErrorMessage = (error: unknown) => {
    if (axios.isAxiosError<{ message?: string }>(error)) {
        return error.response?.data?.message ?? "Could not add this food.";
    }

    return "Could not add this food.";
};

const getCalorieGoalErrorMessage = (error: unknown) => {
    if (axios.isAxiosError<{ message?: string }>(error)) {
        return error.response?.data?.message ?? "Could not save your calorie goal.";
    }

    return "Could not save your calorie goal.";
};

const DiaryScreen: React.FC = () => {
    const navigation = useNavigation();
    const token = useAuthStore((state) => state.token);
    const [selectedDate, setSelectedDate] = useState(getLocalDateKey);
    const [addFoodMealType, setAddFoodMealType] = useState<MealType | null>(null);
    const [foodSearchQuery, setFoodSearchQuery] = useState("");
    const [debouncedFoodSearchQuery, setDebouncedFoodSearchQuery] = useState("");
    const [selectedFood, setSelectedFood] = useState<FoodDiarySearchResult | null>(null);
    const [servingSizeInput, setServingSizeInput] = useState("");
    const [addFoodFeedback, setAddFoodFeedback] = useState("");
    const [isCalorieGoalModalVisible, setIsCalorieGoalModalVisible] = useState(false);
    const [calorieGoalInput, setCalorieGoalInput] = useState("");
    const [calorieGoalFeedback, setCalorieGoalFeedback] = useState("");
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const diaryQuery = useFoodDiaryQuery(selectedDate);
    const nutritionQuery = useNutritionSummaryQuery(selectedDate);
    const foodSearchQueryResult = useFoodDiaryFoodSearchQuery(debouncedFoodSearchQuery);
    const addSelectedFoodMutation = useAddSelectedFoodDiaryMealMutation(selectedDate);
    const setCalorieGoalMutation = useSetCalorieGoalMutation();
    const meals = diaryQuery.data?.meals ?? [];
    const nutrition = nutritionQuery.data;

    useRefreshOnFocus(diaryQuery.refetch, Boolean(token));
    useRefreshOnFocus(nutritionQuery.refetch, Boolean(token));

    useEffect(() => {
        const normalizedQuery = foodSearchQuery.trim();
        if (normalizedQuery.length < 2) {
            setDebouncedFoodSearchQuery("");
            return;
        }

        const timeout = setTimeout(() => {
            setDebouncedFoodSearchQuery(normalizedQuery);
        }, 450);

        return () => clearTimeout(timeout);
    }, [foodSearchQuery]);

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

    const mealNutrition = useMemo(() => meals.reduce(
        (totals, meal) => ({
            calories: totals.calories + meal.calories,
            protein: totals.protein + meal.proteinGrams,
            carbs: totals.carbs + meal.carbsGrams,
            fat: totals.fat + meal.fatGrams,
        }),
        { calories: 0, protein: 0, carbs: 0, fat: 0 }
    ), [meals]);

    const caloriesConsumed = nutrition?.caloriesConsumed ?? mealNutrition.calories;
    const calorieGoal = nutrition?.calorieGoal ?? 0;
    const caloriesRemaining = Math.max(calorieGoal - caloriesConsumed, 0);
    const calorieProgressPercent = calorieGoal > 0
        ? Math.min((caloriesConsumed / calorieGoal) * 100, 100)
        : 0;
    const calorieProgress = Math.round(calorieProgressPercent);
    const calorieRingDashOffset = CALORIE_RING_CIRCUMFERENCE
        - (CALORIE_RING_CIRCUMFERENCE * calorieProgressPercent) / 100;
    const proteinGrams = nutrition?.proteinGrams ?? mealNutrition.protein;
    const carbsGrams = nutrition?.carbsGrams ?? mealNutrition.carbs;
    const fatGrams = nutrition?.fatGrams ?? mealNutrition.fat;
    const proteinCalories = proteinGrams * 4;
    const carbsCalories = carbsGrams * 4;
    const fatCalories = fatGrams * 9;
    const macroCalories = proteinCalories + carbsCalories + fatCalories;
    const macroBarCalories = Math.max(caloriesConsumed, macroCalories);
    const getMacroBarPercent = (calories: number) =>
        macroBarCalories > 0 ? (calories / macroBarCalories) * 100 : 0;
    const proteinBarPercent = getMacroBarPercent(proteinCalories);
    const carbsBarPercent = getMacroBarPercent(carbsCalories);
    const fatBarPercent = getMacroBarPercent(fatCalories);
    const proteinPercent = Math.round(proteinBarPercent);
    const carbsPercent = Math.round(carbsBarPercent);
    const fatPercent = Math.round(fatBarPercent);
    const macroTrackedBarPercent = proteinBarPercent + carbsBarPercent + fatBarPercent;
    const untrackedCaloriesPercent = Math.max(100 - macroTrackedBarPercent, 0);
    const macroBarProgress = calorieGoal > 0
        ? calorieProgressPercent
        : caloriesConsumed > 0
            ? 100
            : 0;
    const macroBarAccessibilityLabel = calorieGoal > 0
        ? `${calorieProgress}% of calorie goal consumed`
        : `${formatRoundedNumber(caloriesConsumed)} calories consumed; no calorie goal set`;
    const isLoading = diaryQuery.isLoading || nutritionQuery.isLoading;
    const hasError = diaryQuery.isError || nutritionQuery.isError;

    const handleRetry = () => {
        void diaryQuery.refetch();
        void nutritionQuery.refetch();
    };

    const handleOpenAddFood = (mealType: MealType) => {
        setAddFoodMealType(mealType);
        setFoodSearchQuery("");
        setDebouncedFoodSearchQuery("");
        setSelectedFood(null);
        setServingSizeInput("");
        setAddFoodFeedback("");
    };

    const handleOpenCalorieGoal = () => {
        setCalorieGoalInput(calorieGoal > 0 ? String(Math.round(calorieGoal)) : "");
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

        if (!token || setCalorieGoalMutation.isPending) {
            return;
        }

        if (!Number.isInteger(calories) || calories <= 0) {
            setCalorieGoalFeedback("Enter a valid calorie goal.");
            return;
        }

        setCalorieGoalFeedback("");

        try {
            const response = await setCalorieGoalMutation.mutateAsync({
                calories,
                effectiveDate: selectedDate,
            });

            setIsCalorieGoalModalVisible(false);
            setToastMsg(response.message);
        } catch (error) {
            setCalorieGoalFeedback(getCalorieGoalErrorMessage(error));
        }
    };

    const handleCloseAddFood = () => {
        if (!addSelectedFoodMutation.isPending) {
            setAddFoodMealType(null);
        }
    };

    const handleSelectFood = (food: FoodDiarySearchResult) => {
        setSelectedFood(food);
        setServingSizeInput(formatQuantity(food.servingSize));
        setAddFoodFeedback("");
    };

    const handleAddFood = async () => {
        const servingSize = Number(servingSizeInput);

        if (!addFoodMealType || !token) {
            return;
        }

        if (!selectedFood) {
            setAddFoodFeedback("Pick a food from the search results.");
            return;
        }

        if (!Number.isFinite(servingSize) || servingSize <= 0) {
            setAddFoodFeedback("Enter a valid amount in grams.");
            return;
        }

        setAddFoodFeedback("");

        try {
            const response = await addSelectedFoodMutation.mutateAsync({
                food: {
                    id: selectedFood.id,
                    source: selectedFood.source,
                },
                servingSize,
                servingUnit: "g",
                mealType: addFoodMealType,
                diaryDate: selectedDate,
            });

            setAddFoodMealType(null);
            setToastMsg(response.message);
        } catch (error) {
            setAddFoodFeedback(getAddFoodErrorMessage(error));
        }
    };

    const activeMealTitle = MEAL_SECTIONS.find(
        (section) => section.type === addFoodMealType
    )?.title;
    const searchResults = foodSearchQueryResult.data?.foods ?? [];
    const normalizedFoodSearchQuery = foodSearchQuery.trim();

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor="#020617" />
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />

            <View style={styles.header}>
                <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                    hitSlop={8}
                    style={styles.backBtn}
                    onPress={() => navigation.goBack()}
                >
                    <ArrowLeft color="#fff" size={19} />
                    <Text style={styles.backBtnText}>Back</Text>
                </TouchableOpacity>

                <Text style={styles.title}>Diary</Text>

                <View style={styles.headerRight}>
                    <View style={styles.streakBox}>
                        <Zap color="#ffbe3b" size={13} fill="#ffbe3b" />
                        <Text style={styles.streakText}>11</Text>
                    </View>
                    <PieChart color="#bfc7d5" size={24} strokeWidth={2} />
                    <MoreVertical color="#bfc7d5" size={24} />
                </View>
            </View>

            <SmoothScrollView contentContainerStyle={styles.scrollContent}>
                <View style={styles.dateSelector}>
                    <TouchableOpacity
                        style={styles.dateArrow}
                        onPress={() => setSelectedDate((date) => shiftDate(date, -1))}
                    >
                        <ChevronLeft color="#fff" size={24} />
                    </TouchableOpacity>

                    <View style={styles.todayBox}>
                        <Text style={styles.todayText}>{formatDateLabel(selectedDate)}</Text>
                        <CalendarDays color="#fff" size={20} />
                    </View>

                    <TouchableOpacity
                        style={styles.dateArrow}
                        onPress={() => setSelectedDate((date) => shiftDate(date, 1))}
                    >
                        <ChevronRight color="#fff" size={24} />
                    </TouchableOpacity>
                </View>

                <View style={styles.calorieCard}>
                    <View style={styles.calorieHeaderRow}>
                        <Text style={styles.calorieHeading}>CALORIES REMAINING</Text>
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
                        <View>
                            <Text style={styles.calorieBig}>
                                {formatRoundedNumber(caloriesRemaining)}
                            </Text>
                            <Text style={styles.goalText}>
                                {calorieGoal > 0
                                    ? `of ${formatRoundedNumber(calorieGoal)} kcal goal`
                                    : "No calorie goal set"}
                            </Text>
                        </View>

                        <View style={styles.circleWrap}>
                            <Svg width={CALORIE_RING_SIZE} height={CALORIE_RING_SIZE}>
                                <Circle
                                    cx={CALORIE_RING_SIZE / 2}
                                    cy={CALORIE_RING_SIZE / 2}
                                    r={CALORIE_RING_RADIUS}
                                    stroke="rgba(255,255,255,0.16)"
                                    strokeWidth={CALORIE_RING_STROKE}
                                    fill="none"
                                />
                                <Circle
                                    cx={CALORIE_RING_SIZE / 2}
                                    cy={CALORIE_RING_SIZE / 2}
                                    r={CALORIE_RING_RADIUS}
                                    stroke="#89f0c7"
                                    strokeWidth={CALORIE_RING_STROKE}
                                    fill="none"
                                    strokeLinecap="round"
                                    strokeDasharray={`${CALORIE_RING_CIRCUMFERENCE} ${CALORIE_RING_CIRCUMFERENCE}`}
                                    strokeDashoffset={calorieRingDashOffset}
                                    rotation="-90"
                                    origin={`${CALORIE_RING_SIZE / 2}, ${CALORIE_RING_SIZE / 2}`}
                                />
                            </Svg>
                            <View style={styles.circleCenter}>
                                <Text style={styles.circleText}>{calorieProgress}%</Text>
                            </View>
                        </View>
                    </View>

                    <View style={styles.progressLabels}>
                        <Text style={styles.progressText}>0</Text>
                        <Text style={styles.progressText}>
                            {formatRoundedNumber(caloriesConsumed)} consumed
                        </Text>
                        <Text style={styles.progressText}>
                            {formatRoundedNumber(calorieGoal)}
                        </Text>
                    </View>

                    <View style={styles.progressBg}>
                        <View style={[styles.progressFill, { width: `${calorieProgressPercent}%` }]} />
                    </View>
                </View>

                <View style={styles.macrosCard}>
                    <View style={styles.macroRow}>
                        <View style={styles.macroItem}>
                            <Flame color="#ff7b2f" size={28} fill="#ff7b2f" />
                            <View>
                                <Text style={styles.macroValue}>
                                    {formatRoundedNumber(caloriesConsumed)}
                                </Text>
                                <Text style={styles.macroLabel}>kcal</Text>
                                <Text style={styles.macroSub}>Consumed</Text>
                            </View>
                        </View>

                        <View style={styles.verticalLine} />

                        <View style={styles.macroItem}>
                            <Leaf color="#73ff5c" size={28} />
                            <View>
                                <Text style={styles.macroValue}>{formatRoundedNumber(proteinGrams)}g</Text>
                                <Text style={styles.macroSub}>Protein</Text>
                                <Text style={styles.macroPercent}>{proteinPercent}%</Text>
                            </View>
                        </View>

                        <View style={styles.verticalLine} />

                        <View style={styles.macroItem}>
                            <Droplets color="#ffd233" size={28} fill="#ffd233" />
                            <View>
                                <Text style={styles.macroValue}>{formatRoundedNumber(carbsGrams)}g</Text>
                                <Text style={styles.macroSub}>Carbs</Text>
                                <Text style={styles.macroPercent}>{carbsPercent}%</Text>
                            </View>
                        </View>

                        <View style={styles.verticalLine} />

                        <View style={styles.macroItem}>
                            <Heart color="#e16eff" size={28} fill="#e16eff" />
                            <View>
                                <Text style={styles.macroValue}>{formatRoundedNumber(fatGrams)}g</Text>
                                <Text style={styles.macroSub}>Fats</Text>
                                <Text style={styles.macroPercent}>{fatPercent}%</Text>
                            </View>
                        </View>
                    </View>

                    <View
                        accessibilityLabel={macroBarAccessibilityLabel}
                        style={styles.macroBar}
                    >
                        <View style={[styles.macroBarFill, { width: `${macroBarProgress}%` }]}>
                            <View style={[styles.bluePart, { width: `${proteinBarPercent}%` }]} />
                            <View style={[styles.yellowPart, { width: `${carbsBarPercent}%` }]} />
                            <View style={[styles.purplePart, { width: `${fatBarPercent}%` }]} />
                            <View
                                style={[
                                    styles.untrackedCaloriesPart,
                                    { width: `${untrackedCaloriesPercent}%` },
                                ]}
                            />
                        </View>
                    </View>
                </View>

                {isLoading ? (
                    <View style={styles.loadingCard}>
                        <ActivityIndicator color="#89f0c7" />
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
                    MEAL_SECTIONS.map((section) => {
                        const sectionMeals = mealsByType[section.type];
                        const MealIcon = section.icon;

                        return (
                            <View key={section.type} style={styles.mealCard}>
                                <View style={styles.mealHeader}>
                                    <View style={styles.mealTitleRow}>
                                        <MealIcon color="#ffbe3b" size={16} />
                                        <Text style={styles.mealTitle}>{section.title}</Text>
                                    </View>

                                    <Text style={styles.mealKcal}>
                                        {formatRoundedNumber(getMealCalories(sectionMeals))}{" "}
                                        <Text style={styles.kcalSmall}>kcal</Text>
                                    </Text>
                                </View>

                                {sectionMeals.length === 0 ? (
                                    <Text style={styles.emptyMealText}>No foods logged yet</Text>
                                ) : (
                                    sectionMeals.map((food) => (
                                        <View key={food.id} style={styles.foodRow}>
                                            <View style={styles.foodLeft}>
                                                <Image
                                                    source={{ uri: food.image || FOOD_IMAGE_PLACEHOLDER }}
                                                    style={styles.foodImage}
                                                />

                                                <View style={styles.foodCopy}>
                                                    <Text style={styles.foodName} numberOfLines={1}>
                                                        {food.name}
                                                    </Text>
                                                    <Text style={styles.foodSubtitle}>
                                                        {formatQuantity(food.quantity)} {food.unit}
                                                    </Text>
                                                </View>
                                            </View>

                                            <View style={styles.foodRight}>
                                                <Text style={styles.foodKcal}>
                                                    {formatRoundedNumber(food.calories)}
                                                </Text>
                                                <Text style={styles.foodKcalText}>kcal</Text>
                                            </View>
                                        </View>
                                    ))
                                )}

                                <TouchableOpacity
                                    style={styles.addFoodBtn}
                                    onPress={() => handleOpenAddFood(section.type)}
                                >
                                    <Plus color="#3b82f6" size={22} />
                                    <Text style={styles.addFoodText}>Add Food</Text>
                                </TouchableOpacity>
                            </View>
                        );
                    })
                )}
            </SmoothScrollView>

            <Modal
                visible={isCalorieGoalModalVisible}
                transparent
                animationType="fade"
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
                                <Text style={styles.modalTitle}>Calorie Goal</Text>
                            </View>

                            <TouchableOpacity
                                style={styles.modalCloseBtn}
                                disabled={setCalorieGoalMutation.isPending}
                                onPress={handleCloseCalorieGoal}
                            >
                                <X color="#d1d5db" size={19} />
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
                                placeholderTextColor="#64748b"
                                style={[styles.modalInput, styles.servingInput]}
                            />
                            <View style={styles.unitPill}>
                                <Text style={styles.unitText}>kcal</Text>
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
                                    <ActivityIndicator size="small" color="#fff" />
                                ) : (
                                    <Text style={styles.saveFoodBtnText}>Save Goal</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>

            <Modal
                visible={addFoodMealType !== null}
                transparent
                animationType="fade"
                onRequestClose={handleCloseAddFood}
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
                                <Text style={styles.modalTitle}>
                                    Add {activeMealTitle ?? "Food"}
                                </Text>
                            </View>

                            <TouchableOpacity
                                style={styles.modalCloseBtn}
                                disabled={addSelectedFoodMutation.isPending}
                                onPress={handleCloseAddFood}
                            >
                                <X color="#d1d5db" size={19} />
                            </TouchableOpacity>
                        </View>

                        <Text style={styles.modalDescription}>
                            Search for a food and log the amount you ate.
                        </Text>

                        <Text style={styles.inputLabel}>Search food</Text>
                        <View style={styles.searchInputWrap}>
                            <TextInput
                                autoFocus
                                value={foodSearchQuery}
                                onChangeText={(value) => {
                                    setFoodSearchQuery(value);
                                    setSelectedFood(null);
                                    setServingSizeInput("");
                                    setAddFoodFeedback("");
                                }}
                                placeholder="Example: banana"
                                placeholderTextColor="#64748b"
                                style={[styles.modalInput, styles.searchInput]}
                            />
                            <View style={styles.searchIconWrap}>
                                {foodSearchQueryResult.isFetching ? (
                                    <ActivityIndicator size="small" color="#89f0c7" />
                                ) : (
                                    <Search color="#89f0c7" size={18} />
                                )}
                            </View>
                        </View>

                        <Text style={styles.inputLabel}>Related foods</Text>
                        <View style={styles.searchResultsFrame}>
                            {normalizedFoodSearchQuery.length < 2 ? (
                                <Text style={styles.searchHintText}>
                                    Type at least 2 letters to search.
                                </Text>
                            ) : foodSearchQueryResult.isError ? (
                                <Text style={styles.modalErrorText}>
                                    Could not search foods right now.
                                </Text>
                            ) : foodSearchQueryResult.isFetching && searchResults.length === 0 ? (
                                <ActivityIndicator color="#89f0c7" />
                            ) : searchResults.length === 0 ? (
                                <Text style={styles.searchHintText}>
                                    No matching foods found.
                                </Text>
                            ) : (
                                <ScrollView
                                    style={styles.searchResultsList}
                                    keyboardShouldPersistTaps="handled"
                                    nestedScrollEnabled
                                >
                                    {searchResults.map((food) => {
                                        const isSelected =
                                            selectedFood?.id === food.id &&
                                            selectedFood.source === food.source;

                                        return (
                                            <TouchableOpacity
                                                key={`${food.source}-${food.id}`}
                                                style={[
                                                    styles.searchResultCard,
                                                    isSelected && styles.searchResultCardSelected,
                                                ]}
                                                activeOpacity={0.86}
                                                onPress={() => handleSelectFood(food)}
                                            >
                                                <View style={styles.searchResultCopy}>
                                                    <Text
                                                        style={styles.searchResultName}
                                                        numberOfLines={2}
                                                    >
                                                        {food.name}
                                                    </Text>
                                                    <Text
                                                        style={styles.searchResultBrand}
                                                        numberOfLines={1}
                                                    >
                                                        {food.brandname || "USDA food database"}
                                                    </Text>
                                                    <Text style={styles.searchResultNutrition}>
                                                        {formatRoundedNumber(food.calories)} kcal per{" "}
                                                        {formatQuantity(food.servingSize)} g
                                                    </Text>
                                                </View>
                                                <Text
                                                    style={[
                                                        styles.selectFoodText,
                                                        isSelected && styles.selectFoodTextSelected,
                                                    ]}
                                                >
                                                    {isSelected ? "Selected" : "Pick"}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </ScrollView>
                            )}
                        </View>

                        {selectedFood ? (
                            <>
                                <Text style={styles.inputLabel}>Amount to log in grams</Text>
                                <View style={styles.servingRow}>
                                    <TextInput
                                        value={servingSizeInput}
                                        onChangeText={(value) => {
                                            setServingSizeInput(value.replace(/[^0-9.]/g, ""));
                                        }}
                                        keyboardType="decimal-pad"
                                        placeholder={formatQuantity(selectedFood.servingSize)}
                                        placeholderTextColor="#64748b"
                                        style={[styles.modalInput, styles.servingInput]}
                                    />
                                    <View style={styles.unitPill}>
                                        <Text style={styles.unitText}>g</Text>
                                    </View>
                                </View>
                            </>
                        ) : null}

                        {addFoodFeedback ? (
                            <Text style={styles.modalErrorText}>{addFoodFeedback}</Text>
                        ) : null}

                        <View style={styles.modalActions}>
                            <TouchableOpacity
                                style={styles.cancelBtn}
                                disabled={addSelectedFoodMutation.isPending}
                                onPress={handleCloseAddFood}
                            >
                                <Text style={styles.cancelBtnText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[
                                    styles.saveFoodBtn,
                                    (!selectedFood ||
                                        addSelectedFoodMutation.isPending) &&
                                        styles.saveFoodBtnDisabled,
                                ]}
                                disabled={
                                    !selectedFood ||
                                    addSelectedFoodMutation.isPending
                                }
                                onPress={handleAddFood}
                            >
                                {addSelectedFoodMutation.isPending ? (
                                    <ActivityIndicator size="small" color="#fff" />
                                ) : (
                                    <Text style={styles.saveFoodBtnText}>Add Food</Text>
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
