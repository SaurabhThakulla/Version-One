import React, { useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    Keyboard,
    LayoutChangeEvent,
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
import Animated, {
    FadeInUp,
    FadeOutUp,
    LinearTransition,
} from "react-native-reanimated";
import {
    ArrowLeft,
    ArrowUp,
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
    useAddFoodDiaryMealMutation,
    useDeleteFoodDiaryMealMutation,
    useSetCalorieGoalMutation,
    useUpdateFoodDiaryMealMutation,
} from "../../hooks/mutations/useFoodDiaryMutation";
import { parseAiServing, scanFoodText, getTextFoodScanUsage, type TextFoodScanUsage } from "../../api/textFoodScan";
import { getResetLabel, getUsageResetLabel } from "../../utils/usageReset";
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

// Cycled through the describe-food composer so the expected shape of an entry
// is obvious without a separate help line.
const FOOD_DESCRIPTION_PLACEHOLDERS = [
    "Eggs 3 piece boiled",
    "2 chapati with dal",
    "Grilled chicken breast 200g",
    "1 bowl curd rice",
    "Banana shake 1 glass",
    "Paneer tikka 6 pieces",
    "Oats with milk 1 cup",
    "2 slices brown bread toast",
    "Rajma chawal 1 plate",
    "Black coffee 1 cup",
];
const FOOD_PLACEHOLDER_INTERVAL_MS = 2500;
// Breathing room left between the open composer and the top of the keyboard.
const COMPOSER_KEYBOARD_GAP = 16;
// Long enough for the card to finish growing around the composer before its
// measured height is used to scroll.
const COMPOSER_SCROLL_DELAY_MS = 120;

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

// Surfaces the server's own message for the AI text-scan composer - the daily
// limit response ("Daily limit reached. You can analyse up to 2 descriptions
// per day.") is more useful than a generic fallback.
const getDescriptionScanErrorMessage = (error: unknown) => {
    if (axios.isAxiosError<{ message?: string }>(error)) {
        return error.response?.data?.message ?? "Couldn't add that. Please try again.";
    }

    return "Couldn't add that. Please try again.";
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

/** The slice of the ScrollView this screen drives. */
type ScrollToHandle = {
    scrollTo: (options: { y: number; animated: boolean }) => void;
};

const DiaryScreen: React.FC<DiaryScreenProps> = ({ embedded = false }) => {
    const navigation = useNavigation<DiaryNavigation>();
    const token = useAuthStore((state) => state.accessToken);
    const [selectedDate, setSelectedDate] = useState(getLocalDateKey);
    const [isCalendarVisible, setIsCalendarVisible] = useState(false);
    // The composer collects a free-text description ("banana shake 1 glass"),
    // sends it to the AI text-scan endpoint, and logs the estimated items.
    const [describeMealType, setDescribeMealType] = useState<MealType | null>(null);
    const [foodDescription, setFoodDescription] = useState("");
    const [isSubmittingDescription, setIsSubmittingDescription] = useState(false);
    const [descriptionScanUsage, setDescriptionScanUsage] = useState<TextFoodScanUsage | null>(null);
    const [placeholderIndex, setPlaceholderIndex] = useState(0);
    const [keyboardHeight, setKeyboardHeight] = useState(0);
    const [scrollViewHeight, setScrollViewHeight] = useState(0);
    const scrollViewRef = useRef<ScrollToHandle | null>(null);
    const mealsListTopRef = useRef(0);
    const mealCardLayoutsRef = useRef<
        Partial<Record<MealType, { y: number; height: number }>>
    >({});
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
    const addFoodMutation = useAddFoodDiaryMealMutation(selectedDate);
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

    // Only runs while the composer is open and the field is untouched, so a
    // user mid-sentence never has the example shift under them.
    useEffect(() => {
        if (!describeMealType || foodDescription.length > 0) return;

        const timer = setInterval(() => {
            setPlaceholderIndex((current) =>
                (current + 1) % FOOD_DESCRIPTION_PLACEHOLDERS.length
            );
        }, FOOD_PLACEHOLDER_INTERVAL_MS);

        return () => clearInterval(timer);
    }, [describeMealType, foodDescription.length]);

    useEffect(() => {
        const showSubscription = Keyboard.addListener(
            Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
            (event) => setKeyboardHeight(event.endCoordinates.height)
        );
        const hideSubscription = Keyboard.addListener(
            Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
            () => setKeyboardHeight(0)
        );

        return () => {
            showSubscription.remove();
            hideSubscription.remove();
        };
    }, []);

    // The composer is part of the list rather than a sheet above it, so once the
    // keyboard is up the card it belongs to has to be pulled clear of whatever
    // covers the bottom of the screen.
    useEffect(() => {
        if (!describeMealType || keyboardHeight === 0 || scrollViewHeight === 0) {
            return;
        }

        const timer = setTimeout(() => {
            const cardLayout = mealCardLayoutsRef.current[describeMealType];

            if (!cardLayout) {
                return;
            }

            // Android resizes the window, so the measured height already leaves
            // the keyboard out; iOS keeps its height and overlays instead. The
            // navbar stands itself down while the keyboard is up, so nothing
            // else is covering the list at this point.
            const visibleHeight = Platform.OS === "ios"
                ? scrollViewHeight - keyboardHeight
                : scrollViewHeight;
            const cardBottom = mealsListTopRef.current + cardLayout.y + cardLayout.height;
            const targetY = cardBottom + COMPOSER_KEYBOARD_GAP - visibleHeight;

            scrollViewRef.current?.scrollTo({
                y: Math.max(targetY, 0),
                animated: true,
            });
        }, COMPOSER_SCROLL_DELAY_MS);

        return () => clearTimeout(timer);
    }, [describeMealType, keyboardHeight, scrollViewHeight]);

    const handleMealCardLayout = (mealType: MealType, event: LayoutChangeEvent) => {
        const { y, height } = event.nativeEvent.layout;
        mealCardLayoutsRef.current[mealType] = { y, height };
    };

    const closeDescribeFood = () => {
        setDescribeMealType(null);
        setFoodDescription("");
    };

    // Sends the typed description to the AI text-scan endpoint, then logs each
    // estimated item into the composing meal. AI estimates are logged as manual
    // entries (no food_id) - the same path the "add food manually" flow uses.
    const handleSubmitDescription = async (mealType: MealType) => {
        const description = foodDescription.trim();
        if (!description || !token || isSubmittingDescription) {
            return;
        }
        if (descriptionScanUsage && descriptionScanUsage.remaining <= 0) {
            setToastMsg(`No scans left today - ${getResetLabel(descriptionScanUsage.resetAt)}`);
            return;
        }

        setIsSubmittingDescription(true);
        try {
            const response = await scanFoodText(token, description);
            // Reflects the scan that was just spent, without waiting on a
            // separate usage fetch.
            setDescriptionScanUsage(response.data.usage);
            const items = response.data.result.items.filter(
                (item) => item.name.trim().toLowerCase() !== "unknown" && item.calories > 0
            );

            if (items.length === 0) {
                setToastMsg("Couldn't recognise any food in that. Try rephrasing.");
                return;
            }

            // Log sequentially so a mid-list failure still leaves the earlier
            // items saved, and the last success refreshes the diary.
            for (const item of items) {
                // Real serving from the AI's quantity string ("400 g", "1 slice")
                // so the entry shows the actual amount, not a flat "100 g".
                const serving = parseAiServing(item.quantity);
                await addFoodMutation.mutateAsync({
                    name: item.name.trim().slice(0, 100),
                    calories: Math.round(item.calories),
                    proteinGrams: item.protein,
                    carbsGrams: item.carbs,
                    fatGrams: item.fat,
                    quantity: serving.quantity,
                    unit: serving.unit,
                    // Keep the full profile the AI returned, not just P/C/F.
                    ...(item.fiber !== undefined ? { fiberGrams: item.fiber } : {}),
                    ...(item.addedSugar !== undefined ? { sugarGrams: item.addedSugar } : {}),
                    ...(item.sodium !== undefined ? { sodiumMg: item.sodium } : {}),
                    ...(item.saturatedFat !== undefined ? { saturatedFatGrams: item.saturatedFat } : {}),
                    ...(item.transFat !== undefined ? { transFatGrams: item.transFat } : {}),
                    ...(item.cholesterol !== undefined ? { cholesterolMg: item.cholesterol } : {}),
                    mealType,
                    date: selectedDate,
                });
            }

            setToastMsg(items.length === 1 ? "Added 1 item." : `Added ${items.length} items.`);
            closeDescribeFood();
        } catch (error) {
            setToastMsg(getDescriptionScanErrorMessage(error));
        } finally {
            setIsSubmittingDescription(false);
        }
    };

    // The composer lives inside the meal card, so the same control that opens
    // it also closes it. Only one meal composes at a time.
    const handleToggleAddFood = (mealType: MealType) => {
        if (describeMealType === mealType) {
            closeDescribeFood();
            return;
        }

        setFoodDescription("");
        setPlaceholderIndex(0);
        setDescribeMealType(mealType);

        // Shown before the user even types, so the daily limit is visible
        // up front rather than only after they hit it.
        if (token) {
            void getTextFoodScanUsage(token)
                .then((response) => setDescriptionScanUsage(response.data))
                .catch(() => undefined);
        }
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

            <SmoothScrollView
                contentContainerStyle={styles.scrollContent}
                scrollRef={(node) => {
                    scrollViewRef.current = node;
                }}
                onLayout={(event) => setScrollViewHeight(event.nativeEvent.layout.height)}
                // The composer is part of the list, so a tap on its send button
                // has to land instead of only dismissing the keyboard.
                keyboardShouldPersistTaps="handled"
                automaticallyAdjustKeyboardInsets
            >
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
                    <View
                        style={styles.mealsList}
                        onLayout={(event) => {
                            mealsListTopRef.current = event.nativeEvent.layout.y;
                        }}
                    >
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
                            const isComposing = describeMealType === section.type;
                            // Drops out from under the row it was opened from and
                            // retracts the same way, so it reads as the card
                            // expanding rather than a panel appearing.
                            const composer = !isComposing ? null : (
                                <Animated.View
                                    entering={FadeInUp.duration(160)}
                                    exiting={FadeOutUp.duration(120)}
                                    style={[
                                        styles.composerBlock,
                                        !hasLoggedFood && styles.composerBlockStandalone,
                                    ]}
                                >
                                    {/* The meal row's own plus rotates into a
                                        cross while this is open, so it already
                                        closes the composer - a second cross
                                        here would just duplicate it. */}
                                    <View style={styles.composerHintRow}>
                                        <Pencil color={colors.accent} size={11} strokeWidth={2.2} />
                                        <Text style={styles.composerHint} numberOfLines={2}>
                                            Describe what you ate, including how much.
                                        </Text>

                                        <TouchableOpacity
                                            accessibilityRole="button"
                                            accessibilityLabel={`Add food to ${section.title} manually`}
                                            activeOpacity={0.8}
                                            hitSlop={8}
                                            style={styles.composerManualBtn}
                                            onPress={() => {
                                                closeDescribeFood();
                                                navigation.navigate("SelectMealScreen", {
                                                    mealType: section.type,
                                                    diaryDate: selectedDate,
                                                });
                                            }}
                                        >
                                            <Text style={styles.composerManualText}>Add manually</Text>
                                        </TouchableOpacity>
                                    </View>

                                    <View style={styles.foodComposer}>
                                        <TextInput
                                            autoFocus
                                            value={foodDescription}
                                            onChangeText={setFoodDescription}
                                            placeholder={FOOD_DESCRIPTION_PLACEHOLDERS[placeholderIndex]}
                                            placeholderTextColor={colors.textMuted}
                                            selectionColor={colors.accent}
                                            style={styles.foodComposerInput}
                                            accessibilityLabel={`Describe what you ate for ${section.title}`}
                                            multiline
                                            autoCorrect={false}
                                        />

                                        <TouchableOpacity
                                            accessibilityRole="button"
                                            accessibilityLabel={`Add food to ${section.title}`}
                                            activeOpacity={0.82}
                                            style={[
                                                styles.composerSendBtn,
                                                (!foodDescription.trim()
                                                    || isSubmittingDescription
                                                    || descriptionScanUsage?.remaining === 0)
                                                    && styles.composerSendBtnDisabled,
                                            ]}
                                            disabled={
                                                !foodDescription.trim()
                                                || isSubmittingDescription
                                                || descriptionScanUsage?.remaining === 0
                                            }
                                            onPress={() => void handleSubmitDescription(section.type)}
                                        >
                                            {isSubmittingDescription ? (
                                                <ActivityIndicator size="small" color={colors.onAccent} />
                                            ) : (
                                                <ArrowUp
                                                    color={
                                                        foodDescription.trim()
                                                            ? colors.onAccent
                                                            : colors.textMuted
                                                    }
                                                    size={16}
                                                    strokeWidth={2.6}
                                                />
                                            )}
                                        </TouchableOpacity>
                                    </View>

                                    {descriptionScanUsage ? (
                                        <Text style={styles.composerUsageHint}>
                                            {descriptionScanUsage.remaining > 0
                                                ? getUsageResetLabel(descriptionScanUsage, "description")
                                                : `No entry left today Try adding manually- ${getResetLabel(descriptionScanUsage.resetAt)}`}
                                        </Text>
                                    ) : null}
                                </Animated.View>
                            );

                            return (
                                <Animated.View
                                    key={section.type}
                                    // Grows and shrinks with the composer instead
                                    // of snapping to the new height.
                                    layout={LinearTransition.duration(180)}
                                    onLayout={(event) => handleMealCardLayout(section.type, event)}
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
                                                accessibilityState={{ expanded: isComposing }}
                                                activeOpacity={0.86}
                                                style={styles.loggedMealHeader}
                                                onPress={() => handleToggleAddFood(section.type)}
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

                                            {composer ?? (
                                                <TouchableOpacity
                                                    accessibilityRole="button"
                                                    accessibilityLabel={`Add food to ${section.title}`}
                                                    activeOpacity={0.86}
                                                    style={styles.addFoodBox}
                                                    onPress={() => handleToggleAddFood(section.type)}
                                                >
                                                    <Plus color={colors.accent} size={14} strokeWidth={2.4} />
                                                    <Text style={styles.addFoodText}>Add food</Text>
                                                </TouchableOpacity>
                                            )}
                                        </>
                                    ) : (
                                        <>
                                            <TouchableOpacity
                                                accessibilityRole="button"
                                                accessibilityLabel={`Add food to ${section.title}`}
                                                accessibilityState={{ expanded: isComposing }}
                                                activeOpacity={0.86}
                                                style={styles.emptyMealRow}
                                                onPress={() => handleToggleAddFood(section.type)}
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

                                                {/* Turns into a close cross while
                                                    the composer is dropped open. */}
                                                <View
                                                    style={[
                                                        styles.mealNavigateButton,
                                                        isComposing && styles.mealNavigateButtonOpen,
                                                    ]}
                                                >
                                                    <Plus
                                                        color={colors.accent}
                                                        size={18}
                                                        strokeWidth={2.4}
                                                    />
                                                </View>
                                            </TouchableOpacity>

                                            {composer}
                                        </>
                                    )}
                                </Animated.View>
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
