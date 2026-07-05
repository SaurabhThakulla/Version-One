import { createThemedStyles } from "../../styling/theme";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    Keyboard,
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
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQueryClient } from "@tanstack/react-query";
import {
    ArrowLeft,
    Barcode,
    Camera,
    CheckCircle,
    ChevronDown,
    Mic,
    Plus,
    Search,
    SlidersHorizontal,
    Utensils,
    X,
} from "lucide-react-native";

import { InterstitialAdManager } from "../../components/ads/InterstitialAdManager";
import FoodDiaryOptionPicker, {
    FoodDiaryPickerOption,
} from "../../components/foodDiary/FoodDiaryOptionPicker";
import TopToast from "../../components/TopToast";
import {
    FoodDiaryCustomMeal,
    FoodDiaryMeal,
    FoodDiaryResponse,
    FoodDiarySearchResult,
    FoodDiaryServingOption,
    NutritionSummaryResponse,
} from "../../api/foodDiary";
import {
    useAddSelectedFoodDiaryMealMutation,
    useLogFoodDiaryCustomMealMutation,
} from "../../hooks/mutations/useFoodDiaryMutation";
import {
    useFoodDiaryCustomMealsQuery,
    useFoodDiaryFoodSearchQuery,
    useFoodDiaryQuery,
    useMyFoodDiaryFoodsQuery,
} from "../../hooks/queries/useFoodDiaryQuery";
import { queryKeys } from "../../hooks/queries/queryKeys";
import { useAdEligibility } from "../../hooks/useAdEligibility";
import { useDebouncedFoodSearch } from "../../hooks/useDebouncedFoodSearch";
import {
    addMealToNutritionSummary,
    appendLocalMealToFoodDiaryResponse,
    createOfflineFoodLog,
    saveFoodToLocalCache,
} from "../../db/offlineFood";
import { useAuthStore } from "../../store/authStore";
import { RootStackParamList } from "../../types/types";
import { colors, fonts, getStatusBarStyle, radii, spacing, type } from "../../styling/theme";

type Props = NativeStackScreenProps<RootStackParamList, "SelectMealScreen">;
type MealType = FoodDiaryMeal["mealType"];
type FoodTab = "all" | "recent" | "meals" | "recipes" | "foods";
type ServingOptionPickerValue = string;

const TABS: Array<{ key: FoodTab; label: string }> = [
    { key: "all", label: "All" },
    { key: "recent", label: "Recent" },
    { key: "meals", label: "My Meals" },
    { key: "recipes", label: "My Recipes" },
    { key: "foods", label: "My Foods" },
];

const MEAL_LABELS: Record<MealType, string> = {
    breakfast: "Breakfast",
    lunch: "Lunch",
    dinner: "Dinner",
    snack: "Snacks",
};

const MEAL_GOALS: Record<MealType, number> = {
    breakfast: 500,
    lunch: 700,
    dinner: 650,
    snack: 250,
};

const MEAL_TABS: MealType[] = ["breakfast", "lunch", "dinner", "snack"];
const DEFAULT_SUGGESTION_QUERY = "rice";

const formatQuantity = (value: number) => (
    Number.isInteger(value) ? String(value) : value.toFixed(1)
);

const formatCalories = (value: number) => Math.round(value).toLocaleString();

const getFoodInitial = (name: string) => name.trim().slice(0, 1).toUpperCase() || "?";
const getCreatorLabel = (food: FoodDiarySearchResult) => (
    food.creator?.username ? `Created by ${food.creator.username}` : null
);

const formatContributionCount = (count: number) => (
    `${count.toLocaleString()} food contribution${count === 1 ? "" : "s"}`
);

const getServingOptionPickerValue = (
    option: FoodDiaryServingOption,
    index: number
): ServingOptionPickerValue => (
    option.id || `${option.label}-${option.quantity}-${option.unit}-${index}`
);

const getTodayDateKey = () => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const getDiaryDateLabel = (dateKey: string) => (
    dateKey === getTodayDateKey()
        ? "Today"
        : new Date(`${dateKey}T00:00:00`).toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
        })
);

const getMassGramWeight = (quantity: number, unit: FoodDiaryMeal["unit"]) => {
    const factors: Partial<Record<FoodDiaryMeal["unit"], number>> = {
        g: 1,
        kg: 1000,
        oz: 28.349523125,
        lb: 453.59237,
    };
    const factor = factors[unit];
    return factor === undefined ? 0 : quantity * factor;
};

const getErrorMessage = (error: unknown, fallback: string) => {
    if (axios.isAxiosError<{ message?: string }>(error)) {
        return error.response?.data?.message ?? fallback;
    }

    return fallback;
};

const getMealSearchText = (meal: FoodDiaryCustomMeal) => [
    meal.name,
    meal.description ?? "",
    ...meal.items.map((item) => item.foodName),
].join(" ").toLowerCase();

const toRecentFoodResult = (meal: FoodDiaryMeal): FoodDiarySearchResult | null => {
    if (!meal.foodId) {
        return null;
    }

    return {
        id: meal.foodId,
        source: "food_storage",
        name: meal.name,
        brandname: null,
        foodCategory: "Recently logged",
        servingSize: meal.quantity,
        servingUnit: meal.unit,
        servingLabel: `${formatQuantity(meal.quantity)} ${meal.unit}`,
        servingOptions: [{
            id: meal.servingOptionId ?? "",
            label: `${formatQuantity(meal.quantity)} ${meal.unit}`,
            quantity: meal.quantity,
            unit: meal.unit,
            gramWeight: meal.calculatedGrams
                ?? getMassGramWeight(meal.quantity, meal.unit),
            calories: meal.calories,
            isDefault: true,
        }],
        calories: meal.calories,
        proteinGrams: meal.proteinGrams,
        carbsGrams: meal.carbsGrams,
        fatGrams: meal.fatGrams,
        verification: meal.verification ?? "pending",
        isVerified: meal.isVerified,
    };
};

export default function SelectMealScreen({ navigation, route }: Props) {
    const { mealType: initialMealType, diaryDate, initialTab = "all", initialQuery = "", autoSelectFoodId } = route.params;
    const queryClient = useQueryClient();
    const [selectedMealType, setSelectedMealType] = useState<MealType>(initialMealType);
    const [activeTab, setActiveTab] = useState<FoodTab>(initialTab);
    const [searchValue, setSearchValue] = useState(initialQuery);
    const [hasFocusedSearch, setHasFocusedSearch] = useState(Boolean(initialQuery || autoSelectFoodId));
    const contentScrollRef = useRef<ScrollView>(null);
    const searchSectionY = useRef(0);
    const searchResultsSectionY = useRef(0);
    const lastAutoScrolledSearchRef = useRef("");
    const trimmedSearchValue = searchValue.trim();
    const [feedback, setFeedback] = useState("");
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [keyboardHeight, setKeyboardHeight] = useState(0);
    const [selectedFood, setSelectedFood] = useState<FoodDiarySearchResult | null>(null);
    const [selectedServingOption, setSelectedServingOption] =
        useState<FoodDiaryServingOption | null>(null);
    const [selectedServingPickerValue, setSelectedServingPickerValue] =
        useState<ServingOptionPickerValue>("");
    const [quantityInput, setQuantityInput] = useState("");
    const [isAddingOffline, setIsAddingOffline] = useState(false);
    const { isFreeUser, isPremiumUser } = useAdEligibility();
    const userId = useAuthStore((state) => state.user?.id);

    const diaryQuery = useFoodDiaryQuery(diaryDate);
    const foodSearch = useDebouncedFoodSearch(
        hasFocusedSearch ? trimmedSearchValue : "",
        { enabled: hasFocusedSearch }
    );
    const suggestionsQuery = useFoodDiaryFoodSearchQuery(DEFAULT_SUGGESTION_QUERY);
    const customMealsQuery = useFoodDiaryCustomMealsQuery();
    const myFoodsQuery = useMyFoodDiaryFoodsQuery();
    const addFoodMutation = useAddSelectedFoodDiaryMealMutation(diaryDate);
    const logMealMutation = useLogFoodDiaryCustomMealMutation(diaryDate);

    const normalizedSearchValue = trimmedSearchValue;
    const normalizedSearchLower = normalizedSearchValue.toLowerCase();
    const searchResults = normalizedSearchValue.length >= 2 ? foodSearch.foods : [];
    const suggestions = suggestionsQuery.data?.foods ?? [];
    const customMeals = customMealsQuery.data?.meals ?? [];
    const myFoods = myFoodsQuery.data?.foods ?? [];
    const isAdding = addFoodMutation.isPending || logMealMutation.isPending || isAddingOffline;
    const canUseOffline = Boolean(isPremiumUser && userId);
    const selectedQuantity = Number(quantityInput);
    const selectedCalories = selectedServingOption
        && Number.isFinite(selectedQuantity)
        && selectedQuantity > 0
        ? selectedServingOption.calories
            * selectedQuantity
            / selectedServingOption.quantity
        : 0;

    const recentFoods = useMemo(() => {
        const foodsById = new Map<string, FoodDiarySearchResult>();

        (diaryQuery.data?.meals ?? []).forEach((meal) => {
            const food = toRecentFoodResult(meal);
            if (food && !foodsById.has(food.id)) {
                foodsById.set(food.id, food);
            }
        });

        return Array.from(foodsById.values()).slice(0, 12);
    }, [diaryQuery.data?.meals]);

    const selectedMealGoal = MEAL_GOALS[selectedMealType];
    const selectedMealCalories = useMemo(() => (
        (diaryQuery.data?.meals ?? [])
            .filter((meal) => meal.mealType === selectedMealType)
            .reduce((total, meal) => total + meal.calories, 0)
    ), [diaryQuery.data?.meals, selectedMealType]);
    const selectedMealLeft = Math.max(selectedMealGoal - selectedMealCalories, 0);
    const selectedMealProgress = Math.max(
        0,
        Math.min(100, (selectedMealCalories / selectedMealGoal) * 100)
    );

    const visibleMeals = useMemo(() => {
        if (normalizedSearchValue.length < 2) {
            return customMeals;
        }

        return customMeals.filter((meal) => (
            getMealSearchText(meal).includes(normalizedSearchLower)
        ));
    }, [customMeals, normalizedSearchLower, normalizedSearchValue.length]);

    const visibleMyFoods = useMemo(() => {
        if (normalizedSearchValue.length >= 2) {
            const storageFoods = searchResults.filter((food) => food.source === "food_storage");
            return storageFoods.length > 0 ? storageFoods : searchResults;
        }

        return myFoods;
    }, [myFoods, normalizedSearchValue.length, searchResults]);

    const visibleSearchResultCount = useMemo(() => {
        if (normalizedSearchValue.length < 2) {
            return 0;
        }

        if (activeTab === "meals" || activeTab === "recipes") {
            return visibleMeals.length;
        }

        if (activeTab === "foods") {
            return visibleMyFoods.length;
        }

        if (activeTab === "all") {
            return searchResults.length;
        }

        return 0;
    }, [
        activeTab,
        normalizedSearchValue.length,
        searchResults.length,
        visibleMeals.length,
        visibleMyFoods.length,
    ]);

    const getFallbackServingOption = (food: FoodDiarySearchResult): FoodDiaryServingOption => ({
        id: "",
        label: food.servingLabel,
        quantity: food.servingSize,
        unit: food.servingUnit,
        gramWeight: getMassGramWeight(food.servingSize, food.servingUnit),
        calories: food.calories,
        isDefault: true,
    });

    const availableServingOptions = useMemo(() => (
        selectedFood?.servingOptions.length
            ? selectedFood.servingOptions
            : selectedFood
                ? [getFallbackServingOption(selectedFood)]
                : []
    ), [selectedFood]);
    const servingPickerOptions = useMemo<Array<FoodDiaryPickerOption<ServingOptionPickerValue>>>(() => (
        availableServingOptions.map((option, index) => ({
            value: getServingOptionPickerValue(option, index),
            label: option.label,
        }))
    ), [availableServingOptions]);

    const openFoodServingSelector = (food: FoodDiarySearchResult) => {
        const options = food.servingOptions.length
            ? food.servingOptions
            : [getFallbackServingOption(food)];
        const optionIndex = Math.max(
            options.findIndex((item) => item.isDefault),
            0
        );
        const option = options[optionIndex];

        setSelectedFood(food);
        setSelectedServingOption(option);
        setSelectedServingPickerValue(getServingOptionPickerValue(option, optionIndex));
        setQuantityInput(formatQuantity(option.quantity));
        setFeedback("");
    };

    const closeFoodServingSelector = () => {
        if (!addFoodMutation.isPending) {
            setSelectedFood(null);
            setSelectedServingOption(null);
            setSelectedServingPickerValue("");
            setQuantityInput("");
        }
    };

    const handleServingPickerChange = (value: ServingOptionPickerValue) => {
        const optionIndex = servingPickerOptions.findIndex((option) => option.value === value);
        const option = availableServingOptions[optionIndex];
        if (!option) {
            return;
        }

        setSelectedServingPickerValue(value);
        setSelectedServingOption(option);
        setQuantityInput(formatQuantity(option.quantity));
        setFeedback("");
    };

    // When arriving from the barcode scanner, the search is seeded with the matched
    // food's name. As soon as that food appears in the results, open its serving
    // selector automatically (once) so the user can confirm the amount and log it.
    const autoSelectedRef = useRef(false);
    useEffect(() => {
        if (!autoSelectFoodId || autoSelectedRef.current) {
            return;
        }

        const match = searchResults.find((food) => food.id === autoSelectFoodId);
        if (match) {
            autoSelectedRef.current = true;
            openFoodServingSelector(match);
        }
    }, [autoSelectFoodId, searchResults]);

    const addFood = async () => {
        if (!selectedFood || !selectedServingOption || isAdding) {
            return;
        }

        const quantity = Number(quantityInput);
        if (!Number.isFinite(quantity) || quantity <= 0) {
            setFeedback("Enter a valid amount.");
            return;
        }

        setFeedback("");

        if (!foodSearch.isOnline) {
            if (!canUseOffline || !userId) {
                setFeedback("Offline mode is available with a coin pass.");
                return;
            }

            setIsAddingOffline(true);
            try {
                const offlineMeal = await createOfflineFoodLog({
                    userId,
                    food: selectedFood,
                    servingOption: selectedServingOption,
                    quantity,
                    mealType: selectedMealType,
                    diaryDate,
                });

                queryClient.setQueryData<FoodDiaryResponse | undefined>(
                    queryKeys.foodDiary.byDate(diaryDate),
                    (current) => appendLocalMealToFoodDiaryResponse(
                        current,
                        offlineMeal,
                        diaryDate
                    )
                );
                queryClient.setQueryData<NutritionSummaryResponse | undefined>(
                    queryKeys.foodDiary.nutritionSummary(diaryDate),
                    (current) => addMealToNutritionSummary(current, offlineMeal, diaryDate)
                );
                void queryClient.invalidateQueries({ queryKey: queryKeys.home.all });
                void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
                setToastMsg("Food saved offline. We'll sync it when you're back online.");
                navigation.popTo("DiaryScreen");
            } catch (error) {
                setFeedback(
                    error instanceof Error
                        ? error.message
                        : "Could not add this food offline."
                );
            } finally {
                setIsAddingOffline(false);
            }
            return;
        }

        try {
            const response = await addFoodMutation.mutateAsync({
                food: {
                    id: selectedFood.id,
                    source: selectedFood.source,
                },
                quantity,
                servingUnit: selectedServingOption.unit,
                ...(selectedServingOption.id
                    ? { servingOptionId: selectedServingOption.id }
                    : {}),
                mealType: selectedMealType,
                diaryDate,
            });

            setToastMsg(response.message);

            if (response.success) {
                if (canUseOffline && userId) {
                    void saveFoodToLocalCache(
                        userId,
                        selectedFood,
                        response.data?.food?.id ?? null
                    ).catch((error) => {
                        console.warn("Could not save food to offline cache:", error);
                    });
                }

                void InterstitialAdManager.showAfterCompletion("food", isFreeUser, userId);
                navigation.popTo("DiaryScreen");
            }
        } catch (error) {
            setFeedback(getErrorMessage(error, "Could not add this food."));
        }
    };

    const addSavedMeal = async (mealId: string) => {
        if (isAdding) {
            return;
        }

        if (!foodSearch.isOnline) {
            setFeedback(
                canUseOffline
                    ? "Saved meals are not available offline yet."
                    : "Offline mode is available with a coin pass."
            );
            return;
        }

        setFeedback("");

        try {
            const response = await logMealMutation.mutateAsync({
                mealId,
                mealType: selectedMealType,
                diaryDate,
            });

            setToastMsg(response.message);

            if (response.success) {
                void InterstitialAdManager.showAfterCompletion("food", isFreeUser, userId);
                navigation.popTo("DiaryScreen");
            }
        } catch (error) {
            setFeedback(getErrorMessage(error, "Could not add this meal."));
        }
    };

    const showComingSoon = (feature: string) => {
        setFeedback(`${feature} is not connected yet.`);
    };

    useEffect(() => {
        const showSubscription = Keyboard.addListener("keyboardDidShow", (event) => {
            setKeyboardHeight(event.endCoordinates.height);
        });
        const hideSubscription = Keyboard.addListener("keyboardDidHide", () => {
            setKeyboardHeight(0);
        });

        return () => {
            showSubscription.remove();
            hideSubscription.remove();
        };
    }, []);

    const handleSearchFocus = () => {
        setHasFocusedSearch(true);

        const targetY = Math.max(searchSectionY.current - spacing.sm, 0);

        requestAnimationFrame(() => {
            contentScrollRef.current?.scrollTo({ y: targetY, animated: true });
        });

        setTimeout(() => {
            contentScrollRef.current?.scrollTo({ y: targetY, animated: true });
        }, 280);
    };

    const handleSearchResultsLayout: React.ComponentProps<typeof View>["onLayout"] = (event) => {
        searchResultsSectionY.current = event.nativeEvent.layout.y;
    };

    useEffect(() => {
        if (
            !hasFocusedSearch ||
            normalizedSearchValue.length < 2 ||
            visibleSearchResultCount === 0 ||
            foodSearch.isFetching
        ) {
            return;
        }

        const scrollKey = [
            activeTab,
            normalizedSearchValue,
            visibleSearchResultCount,
            keyboardHeight > 0 ? "keyboard" : "no-keyboard",
        ].join(":");

        if (lastAutoScrolledSearchRef.current === scrollKey) {
            return;
        }

        lastAutoScrolledSearchRef.current = scrollKey;

        const scrollToResults = () => {
            const targetY = Math.max(searchResultsSectionY.current - spacing.sm, 0);
            contentScrollRef.current?.scrollTo({ y: targetY, animated: true });
        };

        requestAnimationFrame(scrollToResults);
        const timeout = setTimeout(scrollToResults, keyboardHeight > 0 ? 180 : 320);

        return () => clearTimeout(timeout);
    }, [
        activeTab,
        foodSearch.isFetching,
        hasFocusedSearch,
        keyboardHeight,
        normalizedSearchValue,
        normalizedSearchValue.length,
        visibleSearchResultCount,
    ]);

    const renderFoodList = (
        title: string,
        foods: FoodDiarySearchResult[],
        emptyText: string,
        onLayout?: React.ComponentProps<typeof View>["onLayout"]
    ) => (
        <View style={styles.sectionBlock} onLayout={onLayout}>
            <View style={styles.sectionHeaderRow}>
                <View>
                    <Text style={styles.sectionEyebrow}>{MEAL_LABELS[selectedMealType]}</Text>
                    <Text style={styles.sectionTitle}>{title}</Text>
                    {title === "My Foods" && myFoodsQuery.data?.contributionCount !== undefined ? (
                        <Text style={styles.sectionMeta}>
                            {formatContributionCount(myFoodsQuery.data.contributionCount)}
                        </Text>
                    ) : null}
                </View>

                {title === "History" ? (
                    <View style={styles.sortPill}>
                        <SlidersHorizontal color={colors.accent} size={15} />
                        <Text style={styles.sortPillText}>Recent</Text>
                    </View>
                ) : title === "My Foods" ? (
                    <TouchableOpacity
                        style={styles.sectionAction}
                        onPress={() => navigation.navigate("CreateFoodScreen", {
                            mealType: selectedMealType,
                            diaryDate,
                        })}
                    >
                        <Plus color={colors.accent} size={15} />
                        <Text style={styles.sectionActionText}>Create</Text>
                    </TouchableOpacity>
                ) : null}
            </View>

            {foods.length === 0 ? (
                <View style={styles.emptyCard}>
                    <Text style={styles.emptyText}>{emptyText}</Text>
                </View>
            ) : (
                foods.map((food) => (
                    <TouchableOpacity
                        key={`${title}-${food.source}-${food.id}`}
                        activeOpacity={0.88}
                        style={styles.foodRow}
                        disabled={isAdding}
                        onPress={() => openFoodServingSelector(food)}
                    >
                        <View style={styles.foodIcon}>
                            <Utensils color={colors.accent} size={18} />
                        </View>

                        <View style={styles.foodCopy}>
                            <View style={styles.foodNameRow}>
                                <Text style={styles.foodName} numberOfLines={1}>{food.name}</Text>
                                {food.isVerified ? (
                                    <CheckCircle
                                        color={colors.accent}
                                        fill={colors.accentSoft}
                                        size={15}
                                        strokeWidth={2.4}
                                    />
                                ) : null}
                            </View>
                            <Text style={styles.foodMeta} numberOfLines={1}>
                                {formatCalories(food.calories)} kcal per {food.servingLabel}
                            </Text>
                            {getCreatorLabel(food) ? (
                                <Text style={styles.foodSubMeta} numberOfLines={1}>
                                    {getCreatorLabel(food)}
                                </Text>
                            ) : null}
                        </View>

                        <View style={styles.addCircle}>
                            {isAdding ? (
                                <ActivityIndicator size="small" color={colors.accent} />
                            ) : (
                                <Plus color={colors.onAccent} size={19} strokeWidth={3} />
                            )}
                        </View>
                    </TouchableOpacity>
                ))
            )}
        </View>
    );

    const renderFoodCardRail = (
        title: string,
        foods: FoodDiarySearchResult[],
        emptyText: string,
        itemCount?: number
    ) => (
        <View style={styles.railSection}>
            <View style={styles.railHeader}>
                <Text style={styles.railTitle}>{title}</Text>
                {itemCount !== undefined ? (
                    <Text style={styles.railCount}>{itemCount} items</Text>
                ) : null}
            </View>

            {foods.length === 0 ? (
                <View style={styles.emptyCard}>
                    <Text style={styles.emptyText}>{emptyText}</Text>
                </View>
            ) : (
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.foodCardRail}
                >
                    {foods.map((food) => (
                        <TouchableOpacity
                            key={`${title}-${food.source}-${food.id}`}
                            activeOpacity={0.88}
                            style={styles.foodCard}
                            disabled={isAdding}
                            onPress={() => openFoodServingSelector(food)}
                        >
                            <View style={styles.foodCardIcon}>
                                <Text style={styles.foodCardIconText}>{getFoodInitial(food.name)}</Text>
                            </View>
                            <Text style={styles.foodCardName} numberOfLines={2}>
                                {food.name}
                            </Text>
                            <Text style={styles.foodCardCalories}>
                                + {formatCalories(food.calories)} kcal
                            </Text>
                            {getCreatorLabel(food) ? (
                                <Text style={styles.foodCardCreator} numberOfLines={1}>
                                    {getCreatorLabel(food)}
                                </Text>
                            ) : null}
                        </TouchableOpacity>
                    ))}
                </ScrollView>
            )}
        </View>
    );

    const renderMealCollection = (
        title: string,
        description: string,
        emptyTitle: string,
        emptyText: string
    ) => (
        <View style={styles.sectionBlock}>
            <View style={styles.sectionHeaderRow}>
                <View>
                    <Text style={styles.sectionEyebrow}>{description}</Text>
                    <Text style={styles.sectionTitle}>{title}</Text>
                </View>
                <TouchableOpacity
                    style={styles.sectionAction}
                    onPress={() => navigation.navigate("CreateRecipeScreen", {
                        mealType: selectedMealType,
                        diaryDate,
                    })}
                >
                    <Plus color={colors.accent} size={15} />
                    <Text style={styles.sectionActionText}>Create</Text>
                </TouchableOpacity>
            </View>

            {customMealsQuery.isLoading ? (
                <View style={styles.emptyCard}>
                    <ActivityIndicator color={colors.accent} />
                    <Text style={styles.emptyText}>Loading saved meals...</Text>
                </View>
            ) : customMealsQuery.isError ? (
                <View style={styles.emptyCard}>
                    <Text style={styles.errorText}>Could not load saved meals.</Text>
                    <TouchableOpacity
                        style={styles.retryBtn}
                        activeOpacity={0.86}
                        onPress={() => void customMealsQuery.refetch()}
                    >
                        <Text style={styles.retryText}>Retry</Text>
                    </TouchableOpacity>
                </View>
            ) : visibleMeals.length === 0 ? (
                <View style={styles.emptyCard}>
                    <Utensils color={colors.accent} size={28} />
                    <Text style={styles.emptyTitle}>{emptyTitle}</Text>
                    <Text style={styles.emptyText}>{emptyText}</Text>
                </View>
            ) : (
                visibleMeals.map((meal) => (
                    <TouchableOpacity
                        key={meal.id}
                        activeOpacity={0.88}
                        style={styles.foodRow}
                        disabled={isAdding}
                        onPress={() => void addSavedMeal(meal.id)}
                    >
                        <View style={styles.foodIcon}>
                            <Utensils color={colors.accent} size={18} />
                        </View>

                        <View style={styles.foodCopy}>
                            <View style={styles.foodNameRow}>
                                <Text style={styles.foodName} numberOfLines={1}>{meal.name}</Text>
                            </View>
                            <Text style={styles.foodMeta} numberOfLines={1}>
                                {formatCalories(meal.calories)} kcal / {meal.items.length} ingredient
                                {meal.items.length === 1 ? "" : "s"}
                            </Text>
                            <Text style={styles.foodSubMeta} numberOfLines={1}>
                                {meal.items.map((item) => item.foodName).join(" + ")}
                            </Text>
                        </View>

                        <View style={styles.addCircle}>
                            {isAdding ? (
                                <ActivityIndicator size="small" color={colors.accent} />
                            ) : (
                                <Plus color={colors.onAccent} size={19} strokeWidth={3} />
                            )}
                        </View>
                    </TouchableOpacity>
                ))
            )}
        </View>
    );

    const renderTabContent = () => {
        if (activeTab === "meals") {
            return renderMealCollection(
                "My Meals",
                "Saved combined meals",
                "No saved meals yet",
                "Create meals such as oats + banana + milk, then reuse them here."
            );
        }

        if (activeTab === "recipes") {
            return renderMealCollection(
                "My Recipes",
                "Reusable food combinations",
                "No recipes yet",
                "Tap Create Recipe above to combine foods and save it for reuse."
            );
        }

        if (activeTab === "foods") {
            return renderFoodList(
                "My Foods",
                visibleMyFoods,
                normalizedSearchValue.length >= 2
                    ? "No matching foods found."
                    : myFoodsQuery.isLoading
                        ? "Loading your foods..."
                        : "Tap Create Food above to add your own nutrition data.",
                normalizedSearchValue.length >= 2 ? handleSearchResultsLayout : undefined
            );
        }

        if (activeTab === "recent") {
            return renderFoodCardRail(
                "Recently logged",
                recentFoods,
                "Logged foods will appear here after you add meals."
            );
        }

        if (normalizedSearchValue.length >= 2) {
            return renderFoodList(
                "Search Results",
                searchResults,
                foodSearch.isFetching ? "Searching foods..." : "No matching foods found.",
                handleSearchResultsLayout
            );
        }

        return (
            <>
                {renderFoodCardRail("Recently logged", recentFoods, "Logged foods will appear here after you add meals.")}
                {renderFoodCardRail(
                    `Popular for ${MEAL_LABELS[selectedMealType].toLowerCase()}`,
                    suggestions.slice(0, 10),
                    "Suggestions are loading...",
                    suggestions.length || undefined
                )}
            </>
        );
    };

    const contextDateLabel = getDiaryDateLabel(diaryDate);

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle={getStatusBarStyle()} backgroundColor={colors.background} />
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />

            <ScrollView
                ref={contentScrollRef}
                style={styles.content}
                contentContainerStyle={[
                    styles.contentContainer,
                    { paddingBottom: keyboardHeight > 0 ? keyboardHeight + 112 : 112 },
                ]}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
            >
                <View style={styles.heroHeader}>
                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel="Go back"
                        hitSlop={8}
                        style={styles.backButton}
                        onPress={() => navigation.popTo("DiaryScreen")}
                    >
                        <ArrowLeft color={colors.text} size={21} />
                    </TouchableOpacity>

                    <View style={styles.heroCopy}>
                        <Text style={styles.mealContextLabel}>
                            {contextDateLabel} · {MEAL_LABELS[selectedMealType]}
                        </Text>
                        <Text style={styles.mealContextTitle}>What did you eat?</Text>
                    </View>
                </View>

                <View style={styles.mealProgressCard}>
                    <View style={styles.mealProgressRing}>
                        <Text style={styles.mealProgressCalories}>{formatCalories(selectedMealCalories)}</Text>
                        <Text style={styles.mealProgressUnit}>kcal</Text>
                    </View>
                    <View style={styles.mealProgressCopy}>
                        <Text style={styles.mealProgressTitle}>
                            {MEAL_LABELS[selectedMealType]} so far
                        </Text>
                        <Text style={styles.mealProgressMeta}>
                            {formatCalories(selectedMealLeft)} kcal left of your {formatCalories(selectedMealGoal)} goal
                        </Text>
                        <View style={styles.mealProgressTrack}>
                            <View
                                style={[
                                    styles.mealProgressFill,
                                    { width: `${selectedMealProgress}%` },
                                ]}
                            />
                        </View>
                    </View>
                </View>

                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.mealTabRow}
                >
                    {MEAL_TABS.map((meal) => {
                        const isActive = selectedMealType === meal;

                        return (
                            <TouchableOpacity
                                key={meal}
                                activeOpacity={0.86}
                                style={[styles.mealTabButton, isActive && styles.mealTabButtonActive]}
                                onPress={() => {
                                    setSelectedMealType(meal);
                                    setFeedback("");
                                }}
                            >
                                <Utensils
                                    color={isActive ? colors.onAccent : colors.textMuted}
                                    size={14}
                                />
                                <Text style={[styles.mealTabText, isActive && styles.mealTabTextActive]}>
                                    {MEAL_LABELS[meal]}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>


                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.quickActionRow}
                >
                    <TouchableOpacity
                        style={[styles.quickActionCard, styles.quickActionScan]}
                        activeOpacity={0.88}
                        onPress={() => navigation.navigate("BarcodeScannerScreen", {
                            mealType: selectedMealType,
                            diaryDate,
                        })}
                    >
                        <Barcode color={colors.success} size={24} strokeWidth={2.2} />
                        <Text style={[styles.quickActionTitle, styles.quickActionScanText]}>Scan</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.quickActionCard, styles.quickActionSpeak]}
                        activeOpacity={0.88}
                        onPress={() => showComingSoon("Speak")}
                    >
                        <Mic color={colors.danger} size={24} strokeWidth={2.2} />
                        <Text style={[styles.quickActionTitle, styles.quickActionSpeakText]}>Speak</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.quickActionCard, styles.quickActionPhoto]}
                        activeOpacity={0.88}
                        onPress={() => navigation.navigate("MealScanScreen", {
                            mealType: selectedMealType,
                            diaryDate,
                        })}
                    >
                        <Camera color={colors.accent} size={24} strokeWidth={2.2} />
                        <Text style={[styles.quickActionTitle, styles.quickActionPhotoText]}>Photo</Text>
                    </TouchableOpacity>
                </ScrollView>

                <TouchableOpacity
                    activeOpacity={0.86}
                    style={styles.helperCard}
                    onPress={() => navigation.navigate("CreateFoodScreen", {
                        mealType: selectedMealType,
                        diaryDate,
                    })}
                >
                    <View style={styles.helperIcon}>
                        <Plus color={colors.warning} size={16} strokeWidth={2.4} />
                    </View>
                    <Text style={styles.helperText}>
                        New here? Tap + to add a food - you can set the amount before you save it.
                    </Text>
                </TouchableOpacity>

                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.tabRow}
                >
                    {TABS.map((tab) => {
                        const isActive = activeTab === tab.key;

                        return (
                            <TouchableOpacity
                                key={tab.key}
                                activeOpacity={0.86}
                                style={[styles.tabButton, isActive && styles.tabButtonActive]}
                                onPress={() => {
                                    setActiveTab(tab.key);
                                    setFeedback("");
                                }}
                            >
                                <Text style={[styles.tabText, isActive && styles.tabTextActive]}>
                                    {tab.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>

                <View
                    style={styles.searchWrap}
                    onLayout={(event) => {
                        searchSectionY.current = event.nativeEvent.layout.y;
                    }}
                >
                    <Search color={colors.textMuted} size={19} />
                    <TextInput
                        autoFocus={false}
                        value={searchValue}
                        onFocus={handleSearchFocus}
                        onChangeText={(value) => {
                            setSearchValue(value);
                            setFeedback("");
                        }}
                        placeholder={activeTab === "meals" || activeTab === "recipes"
                            ? "Search saved meals"
                            : "Search any food..."}
                        placeholderTextColor={colors.textMuted}
                        style={styles.searchInput}
                    />
                    {foodSearch.isFetching ? <ActivityIndicator size="small" color={colors.accent} /> : null}
                </View>

                {feedback ? <Text style={styles.feedbackText}>{feedback}</Text> : null}
                {!feedback && foodSearch.offlineMessage ? (
                    <Text style={styles.feedbackText}>{foodSearch.offlineMessage}</Text>
                ) : null}
                {!feedback && !foodSearch.offlineMessage && foodSearch.errorMessage ? (
                    <Text style={styles.feedbackText}>{foodSearch.errorMessage}</Text>
                ) : null}

                {renderTabContent()}
            </ScrollView>

            <Modal
                visible={selectedFood !== null}
                transparent
                animationType="slide"
                onRequestClose={closeFoodServingSelector}
            >
                <KeyboardAvoidingView
                    style={styles.modalBackdrop}
                    behavior={Platform.OS === "ios" ? "padding" : undefined}
                >
                    <View style={styles.modalCard}>
                        <View style={styles.modalHeader}>
                            <View style={styles.modalTitleCopy}>
                                <Text style={styles.modalEyebrow}>Add to {MEAL_LABELS[selectedMealType]}</Text>
                                <View style={styles.modalFoodNameRow}>
                                    <Text style={styles.modalTitle} numberOfLines={2}>
                                        {selectedFood?.name}
                                    </Text>
                                    {selectedFood?.isVerified ? (
                                        <CheckCircle
                                            color={colors.accent}
                                            fill={colors.accentSoft}
                                            size={17}
                                            strokeWidth={2.4}
                                        />
                                    ) : null}
                                </View>
                            </View>

                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel="Close serving selector"
                                style={styles.modalCloseButton}
                                disabled={addFoodMutation.isPending}
                                onPress={closeFoodServingSelector}
                            >
                                <X color={colors.textSecondary} size={19} />
                            </TouchableOpacity>
                        </View>

                        <Text style={styles.inputLabel}>Amount</Text>
                        <View style={styles.amountRow}>
                            <TextInput
                                autoFocus
                                value={quantityInput}
                                keyboardType="decimal-pad"
                                placeholder="1"
                                placeholderTextColor={colors.textMuted}
                                style={styles.amountInput}
                                onChangeText={(value) => {
                                    setQuantityInput(value.replace(/[^0-9.]/g, ""));
                                    setFeedback("");
                                }}
                            />
                            <View style={styles.amountUnit}>
                                <Text style={styles.amountUnitText}>
                                    {selectedServingOption?.unit ?? "g"}
                                </Text>
                            </View>
                        </View>

                        <FoodDiaryOptionPicker
                            label="Food label"
                            title="Choose a food label"
                            value={selectedServingPickerValue}
                            options={servingPickerOptions}
                            onChange={handleServingPickerChange}
                        />

                        <View style={styles.servingSummary}>
                            <Text style={styles.servingSummaryLabel}>Estimated calories</Text>
                            <Text style={styles.servingSummaryValue}>
                                {formatCalories(selectedCalories)} kcal
                            </Text>
                        </View>

                        {feedback ? <Text style={styles.modalErrorText}>{feedback}</Text> : null}

                        <View style={styles.modalActions}>
                            <TouchableOpacity
                                style={styles.cancelButton}
                                disabled={addFoodMutation.isPending}
                                onPress={closeFoodServingSelector}
                            >
                                <Text style={styles.cancelButtonText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.confirmButton}
                                disabled={addFoodMutation.isPending}
                                onPress={() => void addFood()}
                            >
                                {addFoodMutation.isPending ? (
                                    <ActivityIndicator size="small" color={colors.onAccent} />
                                ) : (
                                    <Text style={styles.confirmButtonText}>Add food</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
        </SafeAreaView>
    );
}

const styles = createThemedStyles((colors) => ({
    container: {
        flex: 1,
        backgroundColor: colors.background,
        paddingHorizontal: 0,
    },
    header: {
        minHeight: 42,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm,
        flexDirection: "row",
        alignItems: "center",
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        backgroundColor: colors.background,
    },
    backButton: {
        width: 44,
        height: 44,
        borderRadius: 14,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        justifyContent: "center",
        alignItems: "center",
    },
    headerCopy: {
        flex: 1,
        minWidth: 0,
    },
    headerTitle: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        fontWeight: "700",
    },
    content: {
        flex: 1,
    },
    contentContainer: {
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.lg,
        paddingBottom: 112,
    },
    heroHeader: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: spacing.md,
    },
    heroCopy: {
        flex: 1,
        paddingTop: 2,
    },
    mealContextLabel: {
        color: colors.textTertiary,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        lineHeight: 14,
    },
    mealContextTitle: {
        marginTop: 3,
        color: colors.text,
        fontFamily: fonts.display,
        fontSize: 22,
        lineHeight: 27,
    },
    mealProgressCard: {
        marginTop: spacing.md,
        minHeight: 98,
        borderRadius: radii.large,
        borderWidth: 1,
        borderColor: colors.border,
        padding: spacing.lg,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        backgroundColor: colors.card,
    },
    mealProgressRing: {
        width: 58,
        height: 58,
        borderRadius: 29,
        borderWidth: 7,
        borderColor: colors.border,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.background,
    },
    mealProgressCalories: {
        color: colors.text,
        fontFamily: fonts.display,
        fontSize: 16,
        lineHeight: 18,
    },
    mealProgressUnit: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 8,
        lineHeight: 10,
    },
    mealProgressCopy: {
        flex: 1,
    },
    mealProgressTitle: {
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 14,
        lineHeight: 18,
        fontWeight: "700",
    },
    mealProgressMeta: {
        marginTop: 3,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 16,
    },
    mealProgressTrack: {
        height: 5,
        marginTop: spacing.sm,
        borderRadius: radii.pill,
        overflow: "hidden",
        backgroundColor: colors.border,
    },
    mealProgressFill: {
        height: "100%",
        borderRadius: radii.pill,
        backgroundColor: colors.accent,
    },
    mealTabRow: {
        paddingTop: spacing.md,
        gap: spacing.sm,
    },
    mealTabButton: {
        minHeight: 36,
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: spacing.md,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.xs,
        backgroundColor: colors.card,
    },
    mealTabButtonActive: {
        borderColor: colors.text,
        backgroundColor: colors.text,
    },
    mealTabText: {
        color: colors.textSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
    },
    mealTabTextActive: {
        color: colors.background,
    },
    searchWrap: {
        marginTop: spacing.md,
        minHeight: 56,
        borderRadius: radii.large,
        borderWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: spacing.lg,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        backgroundColor: colors.card,
    },
    searchInput: {
        flex: 1,
        minHeight: 48,
        color: colors.text,
        fontFamily: fonts.body,
        fontSize: 14,
    },
    tabRow: {
        paddingTop: spacing.lg,
        paddingBottom: 2,
        gap: spacing.sm,
    },
    tabButton: {
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.background,
        paddingHorizontal: spacing.lg,
        paddingVertical: 9,
    },
    tabButtonActive: {
        backgroundColor: colors.text,
        borderColor: colors.text,
    },
    tabText: {
        color: colors.textTertiary,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        fontWeight: "700",
    },
    tabTextActive: {
        color: colors.background,
    },
    quickActionRow: {
        paddingTop: spacing.md,
        paddingBottom: 2,
        gap: spacing.sm,
    },
    quickActionCard: {
        width: 99,
        minHeight: 64,
        borderRadius: radii.large,
        padding: spacing.md,
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.xs,
    },
    quickActionScan: {
        backgroundColor: colors.successSoft,
    },
    quickActionSpeak: {
        backgroundColor: colors.dangerSoft,
    },
    quickActionPhoto: {
        backgroundColor: colors.accentSoft,
    },
    quickActionTitle: {
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        fontWeight: "700",
    },
    quickActionScanText: {
        color: colors.success,
    },
    quickActionSpeakText: {
        color: colors.danger,
    },
    quickActionPhotoText: {
        color: colors.accent,
    },
    helperCard: {
        marginTop: spacing.lg,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.warningBorder,
        padding: spacing.md,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        backgroundColor: colors.warningSoft,
    },
    helperIcon: {
        width: 28,
        height: 28,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.card,
    },
    helperText: {
        flex: 1,
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 17,
    },
    feedbackText: {
        marginTop: spacing.md,
        color: colors.warning,
        fontFamily: fonts.body,
        fontSize: 12,
    },
    sectionBlock: {
        marginTop: spacing.lg,
    },
    sectionHeaderRow: {
        marginBottom: spacing.md,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: spacing.md,
    },
    sectionEyebrow: {
        ...type.label,
        color: colors.textTertiary,
        fontSize: 10,
    },
    sectionTitle: {
        marginTop: 2,
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
        fontWeight: "700",
    },
    sectionMeta: {
        marginTop: 2,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 11,
    },
    sortPill: {
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        backgroundColor: colors.accentSoft,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.xs,
    },
    sortPillText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        fontWeight: "700",
    },
    sectionAction: {
        minHeight: 34,
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        paddingHorizontal: spacing.md,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.xs,
        backgroundColor: colors.accentSoft,
    },
    sectionActionText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        fontWeight: "700",
    },
    railSection: {
        marginTop: spacing.lg,
    },
    railHeader: {
        marginBottom: spacing.sm,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: spacing.md,
    },
    railTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 15,
        fontWeight: "700",
    },
    railCount: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 11,
    },
    foodCardRail: {
        gap: spacing.md,
        paddingRight: spacing.lg,
    },
    foodCard: {
        width: 108,
        minHeight: 132,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        padding: spacing.md,
        backgroundColor: colors.card,
    },
    foodCardIcon: {
        width: 34,
        height: 34,
        borderRadius: 11,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
    },
    foodCardIconText: {
        color: colors.accent,
        fontFamily: fonts.bodyStrong,
        fontSize: 15,
    },
    foodCardName: {
        marginTop: spacing.sm,
        minHeight: 32,
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 12,
        lineHeight: 16,
    },
    foodCardCalories: {
        marginTop: spacing.xs,
        color: colors.success,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
    },
    foodCardCreator: {
        marginTop: 2,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 10,
    },
    foodRow: {
        marginBottom: spacing.sm,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        padding: spacing.md,
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: colors.card,
    },
    foodIcon: {
        width: 38,
        height: 38,
        borderRadius: 12,
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        alignItems: "center",
        justifyContent: "center",
        marginRight: spacing.md,
    },
    foodCopy: {
        flex: 1,
        paddingRight: spacing.md,
    },
    foodNameRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.xs,
    },
    foodName: {
        flexShrink: 1,
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 13,
        fontWeight: "700",
    },
    foodMeta: {
        marginTop: 3,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 11,
    },
    foodSubMeta: {
        marginTop: 2,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 10,
    },
    addCircle: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accent,
    },
    emptyCard: {
        minHeight: 110,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        padding: spacing.lg,
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        backgroundColor: colors.card,
    },
    emptyTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 15,
        fontWeight: "700",
        textAlign: "center",
    },
    emptyText: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 12,
        textAlign: "center",
        lineHeight: 17,
    },
    errorText: {
        color: colors.danger,
        fontFamily: fonts.body,
        fontSize: 12,
        textAlign: "center",
    },
    retryBtn: {
        borderRadius: radii.button,
        backgroundColor: colors.accent,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm,
    },
    retryText: {
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 12,
        fontWeight: "700",
    },
    modalBackdrop: {
        flex: 1,
        justifyContent: "center",
        padding: spacing.lg,
        backgroundColor: colors.overlay,
    },
    modalCard: {
        borderRadius: radii.large,
        borderWidth: 1,
        borderColor: colors.border,
        padding: spacing.lg,
        backgroundColor: colors.card,
    },
    modalHeader: {
        flexDirection: "row",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: spacing.md,
    },
    modalTitleCopy: {
        flex: 1,
    },
    modalEyebrow: {
        ...type.label,
        color: colors.accent,
        fontSize: 10,
    },
    modalFoodNameRow: {
        marginTop: spacing.xs,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
    },
    modalTitle: {
        flexShrink: 1,
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 19,
        lineHeight: 25,
    },
    modalCloseButton: {
        width: 36,
        height: 36,
        borderRadius: radii.small,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.elevated,
    },
    inputLabel: {
        marginTop: spacing.lg,
        marginBottom: spacing.sm,
        color: colors.textTertiary,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
    },
    amountRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
    },
    amountInput: {
        flex: 1,
        minHeight: 48,
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: spacing.md,
        color: colors.text,
        backgroundColor: colors.surface,
        fontFamily: fonts.body,
        fontSize: 14,
    },
    amountUnit: {
        minWidth: 70,
        minHeight: 48,
        borderRadius: radii.input,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.elevated,
    },
    amountUnitText: {
        color: colors.textSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
    },
    servingSummary: {
        marginTop: spacing.lg,
        borderRadius: radii.card,
        padding: spacing.md,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        backgroundColor: colors.surface,
    },
    servingSummaryLabel: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 12,
    },
    servingSummaryValue: {
        color: colors.accent,
        fontFamily: fonts.bodyStrong,
        fontSize: 14,
    },
    modalErrorText: {
        marginTop: spacing.md,
        color: colors.danger,
        fontFamily: fonts.body,
        fontSize: 11,
    },
    modalActions: {
        marginTop: spacing.lg,
        flexDirection: "row",
        justifyContent: "flex-end",
        gap: spacing.sm,
    },
    cancelButton: {
        minHeight: 44,
        borderRadius: radii.button,
        paddingHorizontal: spacing.lg,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.elevated,
    },
    cancelButtonText: {
        color: colors.text,
        fontFamily: fonts.button,
        fontSize: 12,
    },
    confirmButton: {
        minWidth: 110,
        minHeight: 44,
        borderRadius: radii.button,
        paddingHorizontal: spacing.lg,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accent,
    },
    confirmButtonText: {
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 12,
        fontWeight: "700",
    },
}));
