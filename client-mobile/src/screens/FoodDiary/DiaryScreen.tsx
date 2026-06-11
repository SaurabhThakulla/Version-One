import React, { useMemo, useState } from "react";
import {
    ActivityIndicator,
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
import { SafeAreaView } from "react-native-safe-area-context";
import {
    ArrowLeft,
    CalendarDays,
    ChevronLeft,
    ChevronRight,
    Cookie,
    Droplets,
    Heart,
    Layers3,
    Leaf,
    Moon,
    MoreVertical,
    PieChart,
    Plus,
    Sun,
    Sunrise,
    X,
    Zap,
} from "lucide-react-native";

import SmoothScrollView from "../../components/ui/SmoothScrollView";
import { InterstitialAdManager } from "../../components/ads/InterstitialAdManager";
import AnimatedProgressRing from "../../components/ui/AnimatedProgressRing";
import TopToast from "../../components/TopToast";
import { FoodDiaryMeal } from "../../api/foodDiary";
import { useSetCalorieGoalMutation } from "../../hooks/mutations/useFoodDiaryMutation";
import {
    useFoodDiaryQuery,
    useNutritionSummaryQuery,
} from "../../hooks/queries/useFoodDiaryQuery";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import { useAdEligibility } from "../../hooks/useAdEligibility";
import { useAuthStore } from "../../store/authStore";
import styles from "../../styling/fooddiary/DiaryScreen.css";
import { colors } from "../../styling/theme";
import AddFoodSheet from "./AddFoodSheet";

type MealType = FoodDiaryMeal["mealType"];
type AddMode = "food" | "meals";

type MealSection = {
    type: MealType;
    title: string;
    icon: React.ComponentType<{ color?: string; size?: number }>;
};

type MacroTile = {
    key: "protein" | "carbs" | "fat";
    label: string;
    value: string;
    detail: string;
    percent: number;
    icon: React.ComponentType<{ color?: string; size?: number }>;
    fillStyleName: "proteinFill" | "carbsFill" | "fatFill";
    color: string;
    softColor: string;
};

const CALORIE_RING_SIZE = 74;
const CALORIE_RING_STROKE = 4;
const PROTEIN_COLOR = colors.accent;
const CARBS_COLOR = "#5CCEFF";
const FAT_COLOR = "#C78CFF";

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

const clampPercent = (value: number) => Math.max(0, Math.min(100, value));

const formatQuantity = (value: number) =>
    Number.isInteger(value) ? String(value) : value.toFixed(1);

const getMealCalories = (meals: FoodDiaryMeal[]) =>
    meals.reduce((total, meal) => total + meal.calories, 0);

const getCalorieGoalErrorMessage = (error: unknown) => {
    if (axios.isAxiosError<{ message?: string }>(error)) {
        return error.response?.data?.message ?? "Could not save your calorie goal.";
    }

    return "Could not save your calorie goal.";
};

const DiaryScreen: React.FC = () => {
    const navigation = useNavigation();
    const token = useAuthStore((state) => state.token);
    const userId = useAuthStore(function getUserId(state) {
        return state.user?.id;
    });
    const { isFreeUser } = useAdEligibility();
    const [selectedDate, setSelectedDate] = useState(getLocalDateKey);
    const [addFoodMealType, setAddFoodMealType] = useState<MealType | null>(null);
    const [addFoodInitialMode, setAddFoodInitialMode] = useState<AddMode>("food");
    const [isCalorieGoalModalVisible, setIsCalorieGoalModalVisible] = useState(false);
    const [calorieGoalInput, setCalorieGoalInput] = useState("");
    const [calorieGoalFeedback, setCalorieGoalFeedback] = useState("");
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const diaryQuery = useFoodDiaryQuery(selectedDate);
    const nutritionQuery = useNutritionSummaryQuery(selectedDate);
    const setCalorieGoalMutation = useSetCalorieGoalMutation();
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
    const proteinGrams = nutrition?.proteinGrams ?? mealNutrition.protein;
    const carbsGrams = nutrition?.carbsGrams ?? mealNutrition.carbs;
    const fatGrams = nutrition?.fatGrams ?? mealNutrition.fat;
    const proteinCalories = proteinGrams * 4;
    const carbsCalories = carbsGrams * 4;
    const fatCalories = fatGrams * 9;
    const macroCalories = proteinCalories + carbsCalories + fatCalories;
    const getMacroSplitPercent = (calories: number) =>
        macroCalories > 0 ? clampPercent((calories / macroCalories) * 100) : 0;
    const proteinBarPercent = getMacroSplitPercent(proteinCalories);
    const carbsBarPercent = getMacroSplitPercent(carbsCalories);
    const fatBarPercent = getMacroSplitPercent(fatCalories);
    const proteinPercent = Math.round(proteinBarPercent);
    const carbsPercent = Math.round(carbsBarPercent);
    const fatPercent = Math.round(fatBarPercent);
    const macroBarAccessibilityLabel = macroCalories > 0
        ? `${proteinPercent}% protein, ` +
            `${carbsPercent}% carbohydrates, and ` +
            `${fatPercent}% fats`
        : "No macronutrients logged";
    const isLoading = diaryQuery.isLoading || nutritionQuery.isLoading;
    const hasError = diaryQuery.isError || nutritionQuery.isError;

    const macroTiles: MacroTile[] = [
        {
            key: "protein",
            label: "Protein",
            value: `${formatRoundedNumber(proteinGrams)}g`,
            detail: `${formatRoundedNumber(proteinCalories)} kcal`,
            percent: proteinPercent,
            icon: Leaf,
            fillStyleName: "proteinFill",
            color: PROTEIN_COLOR,
            softColor: colors.accentSoft,
        },
        {
            key: "carbs",
            label: "Carbs",
            value: `${formatRoundedNumber(carbsGrams)}g`,
            detail: `${formatRoundedNumber(carbsCalories)} kcal`,
            percent: carbsPercent,
            icon: Droplets,
            fillStyleName: "carbsFill",
            color: CARBS_COLOR,
            softColor: "rgba(92, 206, 255, 0.12)",
        },
        {
            key: "fat",
            label: "Fats",
            value: `${formatRoundedNumber(fatGrams)}g`,
            detail: `${formatRoundedNumber(fatCalories)} kcal`,
            percent: fatPercent,
            icon: Heart,
            fillStyleName: "fatFill",
            color: FAT_COLOR,
            softColor: "rgba(199, 140, 255, 0.12)",
        },
    ];

    const handleRetry = () => {
        void diaryQuery.refetch();
        void nutritionQuery.refetch();
    };

    const handleOpenAddFood = (mealType: MealType, initialMode: AddMode = "food") => {
        setAddFoodInitialMode(initialMode);
        setAddFoodMealType(mealType);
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
        setAddFoodMealType(null);
    };

    const handleFoodFlowComplete = (message: string, didLogFood: boolean) => {
        setToastMsg(message);
        if (didLogFood) {
            void InterstitialAdManager.showAfterCompletion("food", isFreeUser, userId);
        }
    };

    const activeMealTitle = MEAL_SECTIONS.find(
        (section) => section.type === addFoodMealType
    )?.title;

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.background} />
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
                            <AnimatedProgressRing
                                progress={calorieProgressPercent}
                                size={CALORIE_RING_SIZE}
                                strokeWidth={CALORIE_RING_STROKE}
                            />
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
                    <View style={styles.sectionHeader}>
                        <View>
                            <Text style={styles.sectionEyebrow}>Daily nutrition</Text>
                            <Text style={styles.sectionTitle}>Today's fuel</Text>
                        </View>

                        <View style={styles.verticalLine} />

                        <View style={styles.macroItem}>
                            <Heart color={colors.accent} size={28} />
                            <View>
                                <Text style={styles.macroValue}>{formatRoundedNumber(fatGrams)}g</Text>
                                <Text style={styles.macroSub}>Fats</Text>
                                <Text style={styles.macroPercent}>{fatPercent}%</Text>
                            </View>
                        </View>
                    </View>
                    <View style={styles.macroBarHeader}>
                        <Text style={styles.macroBarTitle}>Macro balance</Text>
                        <Text style={styles.macroBarMeta}>
                            {macroCalories > 0
                                ? `${formatRoundedNumber(macroCalories)} macro kcal`
                                : "No macros logged"}
                        </Text>
                    </View>

                    <View
                        accessibilityLabel={macroBarAccessibilityLabel}
                        style={styles.macroBar}
                    >
                        <View style={styles.macroBarFill}>
                            <View style={[styles.proteinFill, { width: `${proteinBarPercent}%` }]} />
                            <View style={[styles.carbsFill, { width: `${carbsBarPercent}%` }]} />
                            <View style={[styles.fatFill, { width: `${fatBarPercent}%` }]} />
                        </View>
                    </View>

                    <View style={styles.macroGrid}>
                        {macroTiles.map((macro) => {
                            const MacroIcon = macro.icon;

                            return (
                                <View key={macro.key} style={styles.macroTile}>
                                    <View style={styles.macroTileHeader}>
                                        <View
                                            style={[
                                                styles.macroIconWrap,
                                                { backgroundColor: macro.softColor },
                                            ]}
                                        >
                                            <MacroIcon color={macro.color} size={16} />
                                        </View>
                                        <Text style={[styles.macroPercent, { color: macro.color }]}>
                                            {macro.percent}%
                                        </Text>
                                    </View>

                                    <Text style={styles.macroValue}>{macro.value}</Text>
                                    <Text style={styles.macroSub}>{macro.label}</Text>
                                    <Text style={styles.macroDetail}>{macro.detail}</Text>

                                    <View style={styles.macroMiniBar}>
                                        <View
                                            style={[
                                                styles.macroMiniFill,
                                                styles[macro.fillStyleName],
                                                { width: `${macro.percent}%` },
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
                    MEAL_SECTIONS.map((section) => {
                        const sectionMeals = mealsByType[section.type];
                        const MealIcon = section.icon;

                        return (
                            <View key={section.type} style={styles.mealCard}>
                                <View style={styles.mealHeader}>
                                    <View style={styles.mealTitleRow}>
                                        <MealIcon color={colors.accent} size={16} />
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
                                            <View style={styles.foodCopy}>
                                                <Text style={styles.foodName} numberOfLines={1}>
                                                    {food.name}
                                                </Text>
                                                <Text
                                                    style={styles.foodSubtitle}
                                                    numberOfLines={2}
                                                >
                                                    {food.ingredients?.length
                                                        ? food.ingredients
                                                            .map((ingredient) => ingredient.name)
                                                            .join(" + ")
                                                        : `${formatQuantity(food.quantity)} ${food.unit}`}
                                                </Text>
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

                                <View style={styles.mealActionRow}>
                                    <TouchableOpacity
                                        style={styles.addFoodBtn}
                                        onPress={() => handleOpenAddFood(section.type, "food")}
                                    >
                                        <Plus color={colors.background} size={18} strokeWidth={3} />
                                        <Text style={styles.addFoodText}>Add food</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.addMealBtn}
                                        onPress={() => handleOpenAddFood(section.type, "meals")}
                                    >
                                        <Layers3 color={colors.accent} size={17} />
                                        <Text style={styles.addMealText}>My meals</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        );
                    })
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
                                    <ActivityIndicator size="small" />
                                ) : (
                                    <Text style={styles.saveFoodBtnText}>Save Goal</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>

            <AddFoodSheet
                visible={addFoodMealType !== null}
                mealType={addFoodMealType}
                mealTitle={activeMealTitle ?? "Food"}
                diaryDate={selectedDate}
                dateLabel={formatDateLabel(selectedDate)}
                initialMode={addFoodInitialMode}
                onClose={handleCloseAddFood}
                onComplete={handleFoodFlowComplete}
            />
        </SafeAreaView>
    );
};

export default DiaryScreen;
