import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
    Camera,
    CheckCircle,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    ChevronUp,
    Cookie,
    Dumbbell,
    Flag,
    Footprints,
    Moon,
    Pencil,
    Plus,
    ScanBarcode,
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
import {
    FoodDiaryMeal,
    FoodDiaryNutrients,
    FoodDiaryNutrientSnapshot,
} from "../../api/foodDiary";
import { getLocalOnboardingPlan, LocalOnboardingPlan } from "../../store/onboardingPlanStore";
import {
    GLOBAL_DAILY_NUTRIENT_TARGETS,
    NUTRIENT_GOAL_FIELDS,
    type GlobalDailyNutrientTargetKey,
    type NutrientGoalOverrides,
} from "../../constants/nutritionTargets";
import {
    useAddFoodDiaryMealMutation,
    useDeleteFoodDiaryMealMutation,
    useSetCalorieGoalMutation,
    useUpdateFoodDiaryMealMutation,
} from "../../hooks/mutations/useFoodDiaryMutation";
import { parseAiServing, scanFoodText, getTextFoodScanUsage, type TextFoodScanUsage } from "../../api/textFoodScan";
import { useUsageUnlock } from "../../hooks/useUsageUnlock";
import UnlockWithCoinsSheet from "../../components/ui/UnlockWithCoinsSheet";
import { getResetLabel, getUsageResetLabel } from "../../utils/usageReset";
import { toDiaryNutrients } from "../../utils/scanNutrients";
import {
    useFoodDiaryQuery,
    useFoodDiaryLoggedDatesMonthQuery,
    useNutritionSummaryQuery,
} from "../../hooks/queries/useFoodDiaryQuery";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import { useWorkoutHistoryQuery } from "../../hooks/queries/useWorkoutQuery";
import { useStepCaloriesQuery } from "../../hooks/queries/useStepsQuery";
import { useDiaryComposerStore } from "../../store/diaryComposerStore";
import ScanProgress from "../../components/ui/ScanProgress";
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
// Text logs usually answer in a few seconds (Groq), longer on the fallback.
const TEXT_SCAN_EXPECTED_MS = 6000;
const TEXT_SCAN_STEPS = [
    "Understanding your meal",
    "Estimating portions",
    "Calculating nutrients",
];
// Breathing room left between the open composer and the top of the keyboard.
const COMPOSER_KEYBOARD_GAP = 60;
// Long enough for the card to finish growing around the composer before its
// measured height is used to scroll.
const COMPOSER_SCROLL_DELAY_MS = 120;

const CALORIE_RING_SIZE = 86;
const CALORIE_RING_STROKE = 8;
const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Everything the edit sheet can change on a logged food. `core` values live on
// the diary row itself; the rest only exist inside its nutrient snapshot.
const EDIT_NUTRIENT_FIELDS = [
    { key: "calories", group: "macro", label: "Calories (kcal)", core: true },
    { key: "protein", group: "macro", label: "Protein (g)", core: true },
    { key: "carbs", group: "macro", label: "Carbs (g)", core: true },
    { key: "fat", group: "macro", label: "Fat (g)", core: true },
    { key: "fiber", group: "macro", label: "Fiber (g)", core: false },
    { key: "sugar", group: "macro", label: "Sugar (g)", core: false },
    { key: "saturatedFat", group: "macro", label: "Sat fat (g)", core: false },
    { key: "transFat", group: "macro", label: "Trans fat (g)", core: false },
    { key: "cholesterol", group: "micro", label: "Cholesterol (mg)", core: false },
    { key: "sodium", group: "micro", label: "Sodium (mg)", core: false },
    { key: "potassium", group: "micro", label: "Potassium (mg)", core: false },
    { key: "calcium", group: "micro", label: "Calcium (mg)", core: false },
    { key: "iron", group: "micro", label: "Iron (mg)", core: false },
    { key: "vitaminA", group: "micro", label: "Vitamin A (mcg)", core: false },
    { key: "vitaminC", group: "micro", label: "Vitamin C (mg)", core: false },
    { key: "vitaminD", group: "micro", label: "Vitamin D (mcg)", core: false },
    { key: "vitaminB12", group: "micro", label: "Vitamin B12 (mcg)", core: false },
] as const;

type EditNutrientKey = (typeof EDIT_NUTRIENT_FIELDS)[number]["key"];

const NUTRIENT_GOAL_MACRO_FIELDS = NUTRIENT_GOAL_FIELDS.filter(
    (field) => field.group === "macro"
);
const NUTRIENT_GOAL_MICRO_FIELDS = NUTRIENT_GOAL_FIELDS.filter(
    (field) => field.group === "micro"
);

const EMPTY_NUTRIENT_GOAL_INPUTS = Object.fromEntries(
    NUTRIENT_GOAL_FIELDS.map((field) => [field.key, ""])
) as Record<GlobalDailyNutrientTargetKey, string>;

const MACRO_EDIT_FIELDS = EDIT_NUTRIENT_FIELDS.filter((field) => field.group === "macro");
const MICRO_EDIT_FIELDS = EDIT_NUTRIENT_FIELDS.filter((field) => field.group === "micro");

const EMPTY_EDIT_NUTRIENT_INPUTS = Object.fromEntries(
    EDIT_NUTRIENT_FIELDS.map((field) => [field.key, ""])
) as Record<EditNutrientKey, string>;

// null means "this food never carried that nutrient", which stays blank instead
// of being written back as a zero.
const EMPTY_EDIT_NUTRIENT_VALUES = Object.fromEntries(
    EDIT_NUTRIENT_FIELDS.map((field) => [field.key, null])
) as Record<EditNutrientKey, number | null>;

const MEAL_SECTIONS: MealSection[] = [
    { type: "breakfast", title: "Breakfast", recommendedCalories: 360, icon: Sunrise },
    { type: "lunch", title: "Lunch", recommendedCalories: 360, icon: Sun },
    { type: "dinner", title: "Dinner", recommendedCalories: 300, icon: Moon },
    { type: "snack", title: "Snack / other", recommendedCalories: 180, icon: Cookie },
];

// Device-local time, so it follows the user's own timezone. Late night
// counts as a snack rather than rolling back to breakfast.
const getMealTypeForTime = (date = new Date()): MealType => {
    const hour = date.getHours();
    if (hour >= 5 && hour < 11) return "breakfast";
    if (hour >= 11 && hour < 15) return "lunch";
    if (hour >= 15 && hour < 18) return "snack";
    if (hour >= 18 && hour < 22) return "dinner";
    return "snack";
};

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

// Digits and a single decimal point, so the numeric keyboards on both platforms
// cannot produce a value the server would reject.
const sanitizeDecimalInput = (value: string) => {
    const sanitized = value.replace(/[^0-9.]/g, "");
    const [whole, ...decimalParts] = sanitized.split(".");
    return decimalParts.length > 0 ? `${whole}.${decimalParts.join("")}` : whole;
};

const formatNutrientInput = (value: number | null) => {
    if (value === null || !Number.isFinite(value)) {
        return "";
    }

    // Two decimals below 10 so trace micronutrients (0.04 mcg of B12) survive a
    // round trip through the sheet; one is plenty for 2300 mg of sodium.
    const precision = Math.abs(value) < 10 ? 100 : 10;
    return String(Math.round(value * precision) / precision);
};

const parseNutrientInput = (value: string) => {
    const trimmedValue = value.trim();

    if (!trimmedValue) {
        return undefined;
    }

    const numberValue = Number(trimmedValue);
    return Number.isFinite(numberValue) && numberValue >= 0 ? numberValue : null;
};

const readSnapshotNutrient = (
    group: Record<string, number | undefined> | undefined,
    key: string
) => {
    const rawValue = group?.[key];
    const numberValue = Number(rawValue);

    return rawValue === undefined || rawValue === null || !Number.isFinite(numberValue)
        ? null
        : Math.max(0, numberValue);
};

const scaleNutrientInputs = (
    values: Record<EditNutrientKey, number | null>,
    scale: number
) => Object.fromEntries(
    EDIT_NUTRIENT_FIELDS.map((field) => {
        const value = values[field.key];
        return [field.key, formatNutrientInput(value === null ? null : value * scale)];
    })
) as Record<EditNutrientKey, string>;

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
    const [describeMealType, setDescribeMealType] = useState<MealType | null>(() => getMealTypeForTime());
    const [foodDescription, setFoodDescription] = useState("");
    const [isSubmittingDescription, setIsSubmittingDescription] = useState(false);
    const [descriptionScanUsage, setDescriptionScanUsage] = useState<TextFoodScanUsage | null>(null);
    // Running out of text scans offers a coin unlock rather than a dead end.
    const textScanUnlock = useUsageUnlock("text_scan");
    // The submission the unlock should retry, held because the sheet closes the
    // composer's own context behind it.
    const pendingDescriptionRef = useRef<{ description: string; mealType: MealType } | null>(null);
    const [placeholderIndex, setPlaceholderIndex] = useState(0);
    // The composer is open by default now, so "open" no longer means "in use".
    // Focus does: it gates the placeholder rotation, which re-renders the whole
    // screen and would otherwise tick forever on a tab nobody is looking at.
    const [isComposerFocused, setIsComposerFocused] = useState(false);
    const [keyboardHeight, setKeyboardHeight] = useState(0);
    const keyboardHeightRef = useRef(0);
    const scrollViewRef = useRef<ScrollToHandle | null>(null);
    const mealsListTopRef = useRef(0);
    // Read at scroll time rather than from state, which can still hold the
    // pre-keyboard height on the first open. The full height is the tallest
    // seen with no keyboard up, to tell whether the window already shrank.
    const scrollViewHeightRef = useRef(0);
    const fullScrollViewHeightRef = useRef(0);
    const mealCardLayoutsRef = useRef<
        Partial<Record<MealType, { y: number; height: number }>>
    >({});
    const composerInputRefs = useRef<Partial<Record<MealType, TextInput | null>>>({});
    // `NodeJS.Timeout` is not in scope here: the client does not include node
    // types, so the global NodeJS namespace React Native declares has no
    // Timeout member. This is the same handle, named from the function itself.
    const scrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [visibleCalendarMonth, setVisibleCalendarMonth] = useState(() =>
        parseDateKey(getLocalDateKey())
    );
    const [isCalorieGoalModalVisible, setIsCalorieGoalModalVisible] = useState(false);
    const [calorieGoalInput, setCalorieGoalInput] = useState("");
    const [proteinGoalInput, setProteinGoalInput] = useState("");
    const [carbsGoalInput, setCarbsGoalInput] = useState("");
    const [fatGoalInput, setFatGoalInput] = useState("");
    const [nutrientGoalInputs, setNutrientGoalInputs] = useState(EMPTY_NUTRIENT_GOAL_INPUTS);
    const [areNutrientGoalMicrosVisible, setAreNutrientGoalMicrosVisible] = useState(false);
    const [calorieGoalFeedback, setCalorieGoalFeedback] = useState("");
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [deletingMealId, setDeletingMealId] = useState<string | null>(null);
    const [pendingDeleteFood, setPendingDeleteFood] = useState<FoodDiaryMeal | null>(null);
    const [editingFood, setEditingFood] = useState<FoodDiaryMeal | null>(null);
    const [editQuantityInput, setEditQuantityInput] = useState("");
    const [editFoodFeedback, setEditFoodFeedback] = useState("");
    const [editNutrientInputs, setEditNutrientInputs] = useState(EMPTY_EDIT_NUTRIENT_INPUTS);
    const [areEditMicrosVisible, setAreEditMicrosVisible] = useState(false);
    // The nutrient profile for one unit of the logged serving. Changing the
    // amount rescales from here, and typing over a value rewrites it, so the two
    // controls never fight each other.
    const editNutrientBaseRef = useRef(EMPTY_EDIT_NUTRIENT_VALUES);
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
    const defaultNutrientTargets = nutrition?.globalNutrientTargets ?? GLOBAL_DAILY_NUTRIENT_TARGETS;
    // Servers before per-user nutrient targets only send the defaults.
    const nutrientTargets = nutrition?.nutrientTargets ?? defaultNutrientTargets;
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
        if (!describeMealType || !isComposerFocused || foodDescription.length > 0) return;

        const timer = setInterval(() => {
            setPlaceholderIndex((current) =>
                (current + 1) % FOOD_DESCRIPTION_PLACEHOLDERS.length
            );
        }, FOOD_PLACEHOLDER_INTERVAL_MS);

        return () => clearInterval(timer);
    }, [describeMealType, isComposerFocused, foodDescription.length]);

    const scrollComposerIntoView = useCallback(
        (mealType: MealType, currentKeyboardHeight = keyboardHeight, delay = 60) => {
            if (scrollTimeoutRef.current) {
                clearTimeout(scrollTimeoutRef.current);
            }

            scrollTimeoutRef.current = setTimeout(() => {
                const cardLayout = mealCardLayoutsRef.current[mealType];
                const currentHeight = scrollViewHeightRef.current;
                if (!cardLayout || currentHeight === 0) {
                    return;
                }

                // Android resizes the window for the keyboard, so the scroll
                // view has often shrunk already -- subtracting the keyboard
                // again scrolled far past the composer. Only subtract when the
                // view is still at its full height (iOS, or before the resize).
                const fullHeight = fullScrollViewHeightRef.current || currentHeight;
                const alreadyResized = currentHeight < fullHeight - 80;
                const effectiveKeyboardHeight = currentKeyboardHeight > 0 ? currentKeyboardHeight : 320;
                const visibleHeight = alreadyResized
                    ? currentHeight
                    : Math.max(120, currentHeight - effectiveKeyboardHeight);
                const cardBottom = mealsListTopRef.current + cardLayout.y + cardLayout.height;
                const targetY = cardBottom + COMPOSER_KEYBOARD_GAP - visibleHeight;

                scrollViewRef.current?.scrollTo({
                    y: Math.max(targetY, 0),
                    animated: true,
                });
            }, delay);
        },
        [keyboardHeight]
    );

    useEffect(() => {
        const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
        const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

        const showSubscription = Keyboard.addListener(showEvent, (event) => {
            const height = event.endCoordinates?.height ?? 0;
            keyboardHeightRef.current = height;
            setKeyboardHeight(height);
            // Only for this screen's own input: the diary stays mounted as a
            // tab, and a keyboard opened anywhere else must not scroll it.
            if (describeMealType && composerInputRefs.current[describeMealType]?.isFocused()) {
                scrollComposerIntoView(describeMealType, height, 40);
            }
        });
        const hideSubscription = Keyboard.addListener(hideEvent, () => {
            keyboardHeightRef.current = 0;
            setKeyboardHeight(0);
        });

        return () => {
            showSubscription.remove();
            hideSubscription.remove();
        };
    }, [describeMealType, scrollComposerIntoView]);

    const handleMealCardLayout = (mealType: MealType, event: LayoutChangeEvent) => {
        const { y, height } = event.nativeEvent.layout;
        mealCardLayoutsRef.current[mealType] = { y, height };
    };

    const closeDescribeFood = () => {
        Keyboard.dismiss();
        setDescribeMealType(null);
        setFoodDescription("");
    };

    // Sends the typed description to the AI text-scan endpoint, then logs each
    // estimated item into the composing meal. AI estimates are logged as manual
    // entries (no food_id) - the same path the "add food manually" flow uses.
    const handleSubmitDescription = async (
        mealType: MealType,
        // Set by the retry after a coin unlock: the usage snapshot below is
        // still the pre-unlock one at that point (React has not re-rendered),
        // so honouring it would bounce straight back to the sheet.
        options?: { ignoreLocalUsage?: boolean }
    ) => {
        const description = foodDescription.trim();
        if (!description || !token || isSubmittingDescription) {
            return;
        }

        // Dismiss keyboard immediately and blur input so it does not pop back up
        Keyboard.dismiss();
        composerInputRefs.current[mealType]?.blur();

        pendingDescriptionRef.current = { description, mealType };

        // Out of free scans: offer to spend coins for one more rather than
        // simply refusing until midnight.
        if (
            !options?.ignoreLocalUsage &&
            descriptionScanUsage &&
            descriptionScanUsage.remaining <= 0
        ) {
            textScanUnlock.openSheet();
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
                    ...toDiaryNutrients(item),
                    mealType,
                    date: selectedDate,
                });
            }

            setToastMsg(items.length === 1 ? "Added 1 item." : `Added ${items.length} items.`);
            closeDescribeFood();
        } catch (error) {
            // The daily cap opens the coin sheet; anything else is a real error.
            if (!(await textScanUnlock.handleLimitError(error))) {
                setToastMsg(getDescriptionScanErrorMessage(error));
            }
        } finally {
            setIsSubmittingDescription(false);
            Keyboard.dismiss();
        }
    };

    const handleUnlockDescriptionScan = async () => {
        if (!(await textScanUnlock.unlock())) {
            return;
        }

        // The unlock raised today's limit, so the local usage snapshot that
        // blocked the submit above is now stale.
        setDescriptionScanUsage((current) =>
            current
                ? {
                    ...current,
                    limit: current.limit + 1,
                    remaining: current.remaining + 1,
                }
                : current
        );

        const pending = pendingDescriptionRef.current;
        if (pending) {
            await handleSubmitDescription(pending.mealType, { ignoreLocalUsage: true });
        }
    };

    // The composer lives inside the meal card, so the same control that opens
    // it also closes it. Only one meal composes at a time.
    const handleToggleAddFood = (mealType: MealType) => {
        if (describeMealType === mealType) {
            closeDescribeFood();
            return;
        }

        openComposer(mealType);
    };

    const openComposer = (mealType: MealType) => {
        setFoodDescription("");
        setPlaceholderIndex(0);
        setDescribeMealType(mealType);

        // Immediate and brief staged focus keeps the keyboard active seamlessly.
        requestAnimationFrame(() => {
            composerInputRefs.current[mealType]?.focus();
        });
        setTimeout(() => {
            composerInputRefs.current[mealType]?.focus();
        }, 30);

        scrollComposerIntoView(mealType, keyboardHeight, 80);
        setTimeout(() => {
            scrollComposerIntoView(mealType, keyboardHeight, 0);
        }, 220);

        // Shown before the user even types, so the daily limit is visible
        // up front rather than only after they hit it.
        if (token) {
            void getTextFoodScanUsage(token)
                .then((response) => setDescriptionScanUsage(response.data))
                .catch(() => undefined);
        }
    };

    // The composer starts open on the meal for the current time of day, so
    // load the scan usage it shows without waiting for a tap.
    useEffect(() => {
        if (!token) return;
        void getTextFoodScanUsage(token)
            .then((response) => setDescriptionScanUsage(response.data))
            .catch(() => undefined);
    }, [token]);

    // Set by the "Text to Log" quick action. A single timed focus() was lost:
    // the quick-action modal is still dismissing, and on a fresh mount the
    // diary is behind a loader, so the input may not exist yet. Keep trying
    // until the input actually holds focus (or give up after ~3s).
    const isComposerFocusRequested = useDiaryComposerStore((state) => state.isFocusRequested);
    const focusRetryRef = useRef<ReturnType<typeof setInterval> | null>(null);
    useEffect(() => {
        if (!isComposerFocusRequested) return;
        useDiaryComposerStore.getState().consumeComposerFocus();

        const mealType = getMealTypeForTime();
        setSelectedDate(getLocalDateKey());
        setFoodDescription("");
        setPlaceholderIndex(0);
        setDescribeMealType(mealType);

        if (focusRetryRef.current) clearInterval(focusRetryRef.current);
        let attempts = 0;
        focusRetryRef.current = setInterval(() => {
            attempts += 1;
            const input = composerInputRefs.current[mealType];
            if (input?.isFocused() || attempts > 20) {
                if (focusRetryRef.current) clearInterval(focusRetryRef.current);
                focusRetryRef.current = null;
                return;
            }
            input?.focus();
        }, 150);
    }, [isComposerFocusRequested]);

    useEffect(() => () => {
        if (focusRetryRef.current) clearInterval(focusRetryRef.current);
    }, []);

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
        // Only a target the user actually changed is prefilled. One left on the
        // app default stays blank, with that default shown as the placeholder.
        setNutrientGoalInputs(
            Object.fromEntries(
                NUTRIENT_GOAL_FIELDS.map((field) => {
                    const target = nutrientTargets[field.key];
                    return [
                        field.key,
                        target === defaultNutrientTargets[field.key] ? "" : String(target),
                    ];
                })
            ) as Record<GlobalDailyNutrientTargetKey, string>
        );
        setAreNutrientGoalMicrosVisible(false);
        setCalorieGoalFeedback("");
        setIsCalorieGoalModalVisible(true);
    };

    const handleCloseCalorieGoal = () => {
        if (!setCalorieGoalMutation.isPending) {
            setIsCalorieGoalModalVisible(false);
        }
    };

    const handleNutrientGoalChange = (key: GlobalDailyNutrientTargetKey, value: string) => {
        setNutrientGoalInputs((current) => ({
            ...current,
            [key]: sanitizeDecimalInput(value),
        }));
        setCalorieGoalFeedback("");
    };

    const renderNutrientGoalField = (field: (typeof NUTRIENT_GOAL_FIELDS)[number]) => (
        <View key={field.key} style={styles.nutrientField}>
            <Text style={styles.nutrientFieldLabel}>
                {`${field.label} (${field.unit})`}
            </Text>
            <TextInput
                value={nutrientGoalInputs[field.key]}
                onChangeText={(value) => handleNutrientGoalChange(field.key, value)}
                keyboardType="decimal-pad"
                // The default doubles as the placeholder, so an untouched field
                // still tells the user what they are being scored against.
                placeholder={String(defaultNutrientTargets[field.key])}
                placeholderTextColor={colors.textMuted}
                accessibilityLabel={`${field.label} daily target in ${field.unit}`}
                style={[styles.modalInput, styles.nutrientInput]}
            />
        </View>
    );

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

        // A cleared field sends null, which drops that nutrient back onto the
        // app default rather than leaving a stale override behind.
        const nutrientGoals: NutrientGoalOverrides = {};
        let hasInvalidNutrientGoal = false;

        NUTRIENT_GOAL_FIELDS.forEach((field) => {
            const input = nutrientGoalInputs[field.key].trim();

            if (!input) {
                nutrientGoals[field.key] = null;
                return;
            }

            const value = Number(input);
            if (!Number.isFinite(value) || value <= 0) {
                hasInvalidNutrientGoal = true;
                return;
            }

            nutrientGoals[field.key] = value;
        });

        if (hasInvalidNutrientGoal) {
            setCalorieGoalFeedback("Nutrient targets must be greater than zero.");
            return;
        }

        setCalorieGoalFeedback("");

        try {
            const response = await setCalorieGoalMutation.mutateAsync({
                calories,
                protein,
                carbs,
                fat,
                nutrientTargets: nutrientGoals,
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

        const snapshot = food.nutrientsSnapshot as FoodDiaryNutrientSnapshot | null | undefined;
        const baseValues = { ...EMPTY_EDIT_NUTRIENT_VALUES };

        EDIT_NUTRIENT_FIELDS.forEach((field) => {
            baseValues[field.key] = readSnapshotNutrient(
                field.group === "macro" ? snapshot?.macro : snapshot?.micro,
                field.key
            );
        });

        // The diary row's own columns are what the totals are summed from, so
        // they win over the snapshot for the four headline values.
        baseValues.calories = food.calories;
        baseValues.protein = food.proteinGrams;
        baseValues.carbs = food.carbsGrams;
        baseValues.fat = food.fatGrams;

        editNutrientBaseRef.current = baseValues;
        setEditNutrientInputs(scaleNutrientInputs(baseValues, 1));
        setAreEditMicrosVisible(false);
        setEditingFood(food);
        setEditQuantityInput(formatQuantity(food.quantity));
        setEditFoodFeedback("");
    };

    const handleCloseEditFood = () => {
        if (!updateFoodMutation.isPending) {
            setEditingFood(null);
            setEditQuantityInput("");
            setEditFoodFeedback("");
            setEditNutrientInputs(EMPTY_EDIT_NUTRIENT_INPUTS);
            editNutrientBaseRef.current = EMPTY_EDIT_NUTRIENT_VALUES;
        }
    };

    // Amount is still the quick path: every nutrient below follows it, unless the
    // user has already typed their own value for one.
    const handleEditQuantityChange = (value: string) => {
        const nextValue = sanitizeDecimalInput(value);
        setEditQuantityInput(nextValue);
        setEditFoodFeedback("");

        const quantity = Number(nextValue);
        if (!editingFood || !Number.isFinite(quantity) || quantity <= 0 || editingFood.quantity <= 0) {
            return;
        }

        setEditNutrientInputs(
            scaleNutrientInputs(editNutrientBaseRef.current, quantity / editingFood.quantity)
        );
    };

    const handleEditNutrientChange = (key: EditNutrientKey, value: string) => {
        const nextValue = sanitizeDecimalInput(value);
        setEditNutrientInputs((current) => ({ ...current, [key]: nextValue }));
        setEditFoodFeedback("");

        // Re-anchor the baseline to what was typed so a later amount change
        // scales the user's value rather than the one it replaced.
        const parsedValue = parseNutrientInput(nextValue);
        if (parsedValue === null) {
            return;
        }

        editNutrientBaseRef.current = {
            ...editNutrientBaseRef.current,
            [key]: parsedValue === undefined ? null : parsedValue / editScale,
        };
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

        const values: Partial<Record<EditNutrientKey, number>> = {};
        const hasInvalidNutrient = EDIT_NUTRIENT_FIELDS.some((field) => {
            const parsedValue = parseNutrientInput(editNutrientInputs[field.key]);

            if (parsedValue === null) {
                return true;
            }

            if (parsedValue !== undefined) {
                values[field.key] = parsedValue;
            }

            return false;
        });

        if (hasInvalidNutrient) {
            setEditFoodFeedback("Enter valid nutrition values.");
            return;
        }

        // A blank optional nutrient is left out of the snapshot entirely, which
        // is how "not tracked" is distinguished from a real zero.
        const macro: FoodDiaryNutrients["macro"] = {
            calories: values.calories ?? 0,
            protein: values.protein ?? 0,
            carbs: values.carbs ?? 0,
            fat: values.fat ?? 0,
            ...(values.fiber === undefined ? {} : { fiber: values.fiber }),
            ...(values.sugar === undefined ? {} : { sugar: values.sugar }),
            ...(values.saturatedFat === undefined ? {} : { saturatedFat: values.saturatedFat }),
            ...(values.transFat === undefined ? {} : { transFat: values.transFat }),
        };
        const micro: FoodDiaryNutrients["micro"] = {
            ...(values.cholesterol === undefined ? {} : { cholesterol: values.cholesterol }),
            ...(values.sodium === undefined ? {} : { sodium: values.sodium }),
            ...(values.potassium === undefined ? {} : { potassium: values.potassium }),
            ...(values.calcium === undefined ? {} : { calcium: values.calcium }),
            ...(values.iron === undefined ? {} : { iron: values.iron }),
            ...(values.vitaminA === undefined ? {} : { vitaminA: values.vitaminA }),
            ...(values.vitaminC === undefined ? {} : { vitaminC: values.vitaminC }),
            ...(values.vitaminD === undefined ? {} : { vitaminD: values.vitaminD }),
            ...(values.vitaminB12 === undefined ? {} : { vitaminB12: values.vitaminB12 }),
        };

        const snapshot = editingFood.nutrientsSnapshot as FoodDiaryNutrientSnapshot | null | undefined;
        // Manually logged foods keep their name here, so dropping it would rename
        // the entry to "Custom food".
        const snapshotName = snapshot?.name?.trim();
        // Sent back untouched apart from the bounds the server validates against,
        // so an AI-scanned meal keeps the item list it was logged with.
        const ingredients = (snapshot?.ingredients ?? editingFood.ingredients ?? [])
            .filter((ingredient) => ingredient.name?.trim() && ingredient.quantity > 0)
            .slice(0, 50)
            .map((ingredient) => ({
                ...ingredient,
                name: ingredient.name.trim().slice(0, 100),
            }));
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
                    calories: macro.calories,
                    protein: macro.protein,
                    carbs: macro.carbs,
                    fat: macro.fat,
                    nutrientsSnapshot: {
                        ...(snapshotName ? { name: snapshotName } : {}),
                        ...(ingredients.length > 0 ? { ingredients } : {}),
                        macro,
                        micro,
                    },
                },
            });

            setEditingFood(null);
            setEditQuantityInput("");
            setEditNutrientInputs(EMPTY_EDIT_NUTRIENT_INPUTS);
            editNutrientBaseRef.current = EMPTY_EDIT_NUTRIENT_VALUES;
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
        <SafeAreaView
            edges={embedded ? ["left", "right"] : ["top", "left", "right"]}
            style={styles.container}
        >
            <StatusBar barStyle={getStatusBarStyle()} />
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />

            <SmoothScrollView
                contentContainerStyle={styles.scrollContent}
                // Annotated because React 19's ref prop is a union, so the
                // callback's parameter no longer infers from it. This screen
                // only ever drives `scrollTo`, which is what ScrollToHandle is.
                scrollRef={(node: ScrollToHandle | null) => {
                    scrollViewRef.current = node;
                }}
                onLayout={(event) => {
                    const { height } = event.nativeEvent.layout;
                    scrollViewHeightRef.current = height;
                    if (keyboardHeightRef.current === 0) {
                        fullScrollViewHeightRef.current = Math.max(fullScrollViewHeightRef.current, height);
                    }
                }}
                // The composer is part of the list, so a tap on its send button
                // has to land instead of only dismissing the keyboard.
                keyboardShouldPersistTaps="handled"
            >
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
                                    </View>

                                    <View style={styles.foodComposer}>
                                        <TextInput
                                            ref={(node) => {
                                                composerInputRefs.current[section.type] = node;
                                            }}
                                            value={foodDescription}
                                            onChangeText={setFoodDescription}
                                            onBlur={() => setIsComposerFocused(false)}
                                            onFocus={() => {
                                                setIsComposerFocused(true);
                                                // Keyboard not up yet: its show event scrolls with the
                                                // real height instead of a guessed one.
                                                if (keyboardHeightRef.current > 0) {
                                                    scrollComposerIntoView(section.type, keyboardHeightRef.current, 40);
                                                }
                                            }}
                                            placeholder={FOOD_DESCRIPTION_PLACEHOLDERS[placeholderIndex]}
                                            placeholderTextColor={colors.textMuted}
                                            selectionColor={colors.accent}
                                            style={styles.foodComposerInput}
                                            accessibilityLabel={`Describe what you ate for ${section.title}`}
                                            multiline
                                            editable={!isSubmittingDescription}
                                            autoCorrect={false}
                                        />

                                        <TouchableOpacity
                                            accessibilityRole="button"
                                            accessibilityLabel={`Add food to ${section.title}`}
                                            activeOpacity={0.82}
                                            style={[
                                                styles.composerSendBtn,
                                                (!foodDescription.trim() || isSubmittingDescription)
                                                    && styles.composerSendBtnDisabled,
                                            ]}
                                            disabled={
                                                !foodDescription.trim() || isSubmittingDescription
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

                                    {isSubmittingDescription ? (
                                        <ScanProgress
                                            compact
                                            expectedMs={TEXT_SCAN_EXPECTED_MS}
                                            steps={TEXT_SCAN_STEPS}
                                        />
                                    ) : null}

                                    {/* The other ways into this meal, sitting under
                                        the box rather than beside the hint: typing
                                        a description is one option of three, and
                                        the scanners were previously reachable only
                                        from elsewhere in the app. */}
                                    <View style={styles.composerActions}>
                                        {[
                                            {
                                                key: "scan-meal",
                                                label: "Scan meal",
                                                Icon: Camera,
                                                onPress: () =>
                                                    navigation.navigate("MealScanScreen", {
                                                        mealType: section.type,
                                                        diaryDate: selectedDate,
                                                    }),
                                            },
                                            {
                                                key: "scan-barcode",
                                                label: "Scan barcode",
                                                Icon: ScanBarcode,
                                                onPress: () =>
                                                    navigation.navigate("BarcodeScannerScreen", {
                                                        mealType: section.type,
                                                        diaryDate: selectedDate,
                                                    }),
                                            },
                                            {
                                                key: "manual",
                                                label: "Manual",
                                                Icon: Pencil,
                                                onPress: () =>
                                                    navigation.navigate("SelectMealScreen", {
                                                        mealType: section.type,
                                                        diaryDate: selectedDate,
                                                    }),
                                            },
                                        ].map(({ key, label, Icon, onPress }) => (
                                            <TouchableOpacity
                                                key={key}
                                                accessibilityRole="button"
                                                accessibilityLabel={`${label} for ${section.title}`}
                                                activeOpacity={0.82}
                                                style={styles.composerActionBtn}
                                                onPress={() => {
                                                    closeDescribeFood();
                                                    onPress();
                                                }}
                                            >
                                                <Icon
                                                    color={colors.accent}
                                                    size={14}
                                                    strokeWidth={2.2}
                                                />
                                                <Text
                                                    style={styles.composerActionText}
                                                    numberOfLines={1}
                                                >
                                                    {label}
                                                </Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>

                                    {descriptionScanUsage ? (
                                        <Text style={styles.composerUsageHint}>
                                            {descriptionScanUsage.remaining > 0
                                                ? getUsageResetLabel(descriptionScanUsage, "description")
                                                : `No entry left today - send to unlock one more with coins, use Scan meal, Scan barcode or Manual above, or wait ${getResetLabel(descriptionScanUsage.resetAt)}`}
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
                                <X color={colors.textSecondary} size={18} />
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

                        <SmoothScrollView
                            // The sheet is already animating in; a second fade
                            // underneath it reads as a stutter.
                            withEntranceAnimation={false}
                            style={styles.sheetScroll}
                            contentContainerStyle={styles.sheetScrollContent}
                            keyboardShouldPersistTaps="handled"
                        >
                            <Text style={styles.inputLabel}>Amount</Text>
                            <View style={styles.servingRow}>
                                <TextInput
                                    autoFocus
                                    value={editQuantityInput}
                                    onChangeText={handleEditQuantityChange}
                                    keyboardType="decimal-pad"
                                    placeholder="1"
                                    placeholderTextColor={colors.textMuted}
                                    style={[styles.modalInput, styles.servingInput]}
                                />
                                <View style={styles.unitPill}>
                                    <Text style={styles.unitText}>{editingFood?.unit ?? "unit"}</Text>
                                </View>
                            </View>

                            <Text style={styles.editFoodPreviewText}>
                                Changing the amount rescales the values below. Edit any of them
                                to set your own.
                            </Text>

                            <Text style={styles.nutrientSectionTitle}>Macros</Text>
                            <View style={styles.nutrientGrid}>
                                {MACRO_EDIT_FIELDS.map((field) => (
                                    <View key={field.key} style={styles.nutrientField}>
                                        <Text style={styles.nutrientFieldLabel}>{field.label}</Text>
                                        <TextInput
                                            value={editNutrientInputs[field.key]}
                                            onChangeText={(value) =>
                                                handleEditNutrientChange(field.key, value)
                                            }
                                            keyboardType="decimal-pad"
                                            placeholder={field.core ? "0" : "Not tracked"}
                                            placeholderTextColor={colors.textMuted}
                                            accessibilityLabel={field.label}
                                            style={[styles.modalInput, styles.nutrientInput]}
                                        />
                                    </View>
                                ))}
                            </View>

                            {/* Nine more fields would bury the amount, so they stay
                                folded away until asked for. */}
                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityState={{ expanded: areEditMicrosVisible }}
                                activeOpacity={0.82}
                                style={styles.microToggle}
                                onPress={() => setAreEditMicrosVisible((current) => !current)}
                            >
                                <Text style={styles.microToggleText}>
                                    {areEditMicrosVisible
                                        ? "Hide micronutrients"
                                        : "Edit micronutrients"}
                                </Text>
                                {areEditMicrosVisible ? (
                                    <ChevronUp color={colors.accent} size={14} strokeWidth={2.2} />
                                ) : (
                                    <ChevronDown color={colors.accent} size={14} strokeWidth={2.2} />
                                )}
                            </TouchableOpacity>

                            {areEditMicrosVisible ? (
                                <View style={styles.nutrientGrid}>
                                    {MICRO_EDIT_FIELDS.map((field) => (
                                        <View key={field.key} style={styles.nutrientField}>
                                            <Text style={styles.nutrientFieldLabel}>
                                                {field.label}
                                            </Text>
                                            <TextInput
                                                value={editNutrientInputs[field.key]}
                                                onChangeText={(value) =>
                                                    handleEditNutrientChange(field.key, value)
                                                }
                                                keyboardType="decimal-pad"
                                                placeholder="Not tracked"
                                                placeholderTextColor={colors.textMuted}
                                                accessibilityLabel={field.label}
                                                style={[styles.modalInput, styles.nutrientInput]}
                                            />
                                        </View>
                                    ))}
                                </View>
                            ) : null}
                        </SmoothScrollView>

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

                        <SmoothScrollView
                            withEntranceAnimation={false}
                            style={styles.sheetScroll}
                            contentContainerStyle={styles.sheetScrollContent}
                            keyboardShouldPersistTaps="handled"
                        >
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

                            <Text style={styles.nutrientSectionTitle}>Other macros</Text>
                            <Text style={styles.nutrientGoalHint}>
                                Leave a field blank to keep the recommended daily amount
                                shown in it.
                            </Text>
                            <View style={styles.nutrientGrid}>
                                {NUTRIENT_GOAL_MACRO_FIELDS.map(renderNutrientGoalField)}
                            </View>

                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityState={{ expanded: areNutrientGoalMicrosVisible }}
                                activeOpacity={0.82}
                                style={styles.microToggle}
                                onPress={() =>
                                    setAreNutrientGoalMicrosVisible((current) => !current)
                                }
                            >
                                <Text style={styles.microToggleText}>
                                    {areNutrientGoalMicrosVisible
                                        ? "Hide micronutrients"
                                        : "Set micronutrient targets"}
                                </Text>
                                {areNutrientGoalMicrosVisible ? (
                                    <ChevronUp color={colors.accent} size={14} strokeWidth={2.2} />
                                ) : (
                                    <ChevronDown color={colors.accent} size={14} strokeWidth={2.2} />
                                )}
                            </TouchableOpacity>

                            {areNutrientGoalMicrosVisible ? (
                                <View style={styles.nutrientGrid}>
                                    {NUTRIENT_GOAL_MICRO_FIELDS.map(renderNutrientGoalField)}
                                </View>
                            ) : null}
                        </SmoothScrollView>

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

            <UnlockWithCoinsSheet
                visible={textScanUnlock.isSheetVisible}
                feature="text_scan"
                credits={textScanUnlock.credits}
                coinBalance={textScanUnlock.coinBalance}
                isPurchasing={textScanUnlock.isPurchasing}
                error={textScanUnlock.error}
                onClose={textScanUnlock.closeSheet}
                onUnlock={() => void handleUnlockDescriptionScan()}
            />
        </SafeAreaView>
    );
};

export default DiaryScreen;
