import React, { useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import axios from "axios";
import {
    Check,
    Layers3,
    Plus,
    Search,
    Trash2,
    Utensils,
    X,
} from "lucide-react-native";

import {
    FoodDiaryMeal,
    FoodDiarySearchResult,
    FoodDiaryServingUnit,
} from "../../api/foodDiary";
import {
    useAddSelectedFoodDiaryMealMutation,
    useCreateFoodDiaryCustomMealMutation,
    useLogFoodDiaryCustomMealMutation,
} from "../../hooks/mutations/useFoodDiaryMutation";
import {
    useFoodDiaryCustomMealsQuery,
    useFoodDiaryFoodSearchQuery,
} from "../../hooks/queries/useFoodDiaryQuery";
import styles from "../../styling/fooddiary/DiaryScreen.css";
import { colors } from "../../styling/theme";

type AddMode = "food" | "meals" | "builder";

type BuilderItem = {
    key: string;
    food: FoodDiarySearchResult;
    quantity: string;
    unit: FoodDiaryServingUnit;
};

type Props = {
    visible: boolean;
    mealType: FoodDiaryMeal["mealType"] | null;
    mealTitle: string;
    diaryDate: string;
    dateLabel: string;
    initialMode: AddMode;
    onClose: () => void;
    onComplete: (message: string, didLogFood: boolean) => void;
};

const QUICK_SERVINGS = [
    { label: "1/2", multiplier: 0.5 },
    { label: "1 serving", multiplier: 1 },
    { label: "1.5", multiplier: 1.5 },
    { label: "2", multiplier: 2 },
];

const formatQuantity = (value: number) =>
    Number.isInteger(value) ? String(value) : value.toFixed(1);

const formatCalories = (value: number) => Math.round(value).toLocaleString();

const getErrorMessage = (error: unknown, fallback: string) => {
    if (axios.isAxiosError<{ message?: string }>(error)) {
        return error.response?.data?.message ?? fallback;
    }

    return fallback;
};

const getItemKey = (food: FoodDiarySearchResult) => `${food.source}-${food.id}`;

const estimateCalories = (food: FoodDiarySearchResult, quantity: string) => {
    const amount = Number(quantity);
    if (!Number.isFinite(amount) || amount <= 0 || food.servingSize <= 0) {
        return 0;
    }

    return food.calories * (amount / food.servingSize);
};

const AddFoodSheet: React.FC<Props> = ({
    visible,
    mealType,
    mealTitle,
    diaryDate,
    dateLabel,
    initialMode,
    onClose,
    onComplete,
}) => {
    const [mode, setMode] = useState<AddMode>(initialMode);
    const [searchValue, setSearchValue] = useState("");
    const [debouncedSearchValue, setDebouncedSearchValue] = useState("");
    const [selectedFood, setSelectedFood] = useState<FoodDiarySearchResult | null>(null);
    const [servingAmount, setServingAmount] = useState("");
    const [builderName, setBuilderName] = useState("");
    const [builderItems, setBuilderItems] = useState<BuilderItem[]>([]);
    const [feedback, setFeedback] = useState("");

    const foodSearchQuery = useFoodDiaryFoodSearchQuery(debouncedSearchValue);
    const customMealsQuery = useFoodDiaryCustomMealsQuery();
    const addFoodMutation = useAddSelectedFoodDiaryMealMutation(diaryDate);
    const createMealMutation = useCreateFoodDiaryCustomMealMutation();
    const logMealMutation = useLogFoodDiaryCustomMealMutation(diaryDate);
    const searchResults = foodSearchQuery.data?.foods ?? [];
    const customMeals = customMealsQuery.data?.meals ?? [];
    const isBusy =
        addFoodMutation.isPending ||
        createMealMutation.isPending ||
        logMealMutation.isPending;

    useEffect(() => {
        const normalizedQuery = searchValue.trim();
        if (normalizedQuery.length < 2) {
            setDebouncedSearchValue("");
            return;
        }

        const timeout = setTimeout(() => {
            setDebouncedSearchValue(normalizedQuery);
        }, 350);

        return () => clearTimeout(timeout);
    }, [searchValue]);

    useEffect(() => {
        if (!visible) {
            return;
        }

        setMode(initialMode);
        setSearchValue("");
        setDebouncedSearchValue("");
        setSelectedFood(null);
        setServingAmount("");
        setFeedback("");
    }, [initialMode, visible]);

    const builderCalories = useMemo(
        () => builderItems.reduce(
            (total, item) => total + estimateCalories(item.food, item.quantity),
            0
        ),
        [builderItems]
    );

    const resetSearch = () => {
        setSearchValue("");
        setDebouncedSearchValue("");
        setSelectedFood(null);
        setServingAmount("");
    };

    const changeMode = (nextMode: AddMode) => {
        setMode(nextMode);
        resetSearch();
        setFeedback("");
    };

    const selectFood = (food: FoodDiarySearchResult) => {
        setFeedback("");

        if (mode === "builder") {
            const key = getItemKey(food);
            if (builderItems.some((item) => item.key === key)) {
                setFeedback(`${food.name} is already in this meal.`);
                return;
            }

            setBuilderItems((items) => [
                ...items,
                {
                    key,
                    food,
                    quantity: formatQuantity(food.servingSize),
                    unit: food.servingUnit,
                },
            ]);
            resetSearch();
            return;
        }

        setSelectedFood(food);
        setServingAmount(formatQuantity(food.servingSize));
    };

    const addSelectedFood = async () => {
        const amount = Number(servingAmount);
        if (!mealType || !selectedFood) {
            setFeedback("Choose a food first.");
            return;
        }
        if (!Number.isFinite(amount) || amount <= 0) {
            setFeedback("Enter a valid serving amount.");
            return;
        }

        setFeedback("");
        try {
            const response = await addFoodMutation.mutateAsync({
                food: { id: selectedFood.id, source: selectedFood.source },
                servingSize: amount,
                servingUnit: selectedFood.servingUnit,
                mealType,
                diaryDate,
            });
            onComplete(response.message, true);
            onClose();
        } catch (error) {
            setFeedback(getErrorMessage(error, "Could not add this food."));
        }
    };

    const logSavedMeal = async (mealId: string) => {
        if (!mealType) {
            return;
        }

        setFeedback("");
        try {
            const response = await logMealMutation.mutateAsync({
                mealId,
                mealType,
                diaryDate,
            });
            onComplete(response.message, true);
            onClose();
        } catch (error) {
            setFeedback(getErrorMessage(error, "Could not add this meal."));
        }
    };

    const saveBuilderMeal = async (addToDiary: boolean) => {
        const name = builderName.trim();
        const normalizedItems = builderItems.map((item) => ({
            ...item,
            amount: Number(item.quantity),
        }));

        if (!name) {
            setFeedback("Give your meal a name, such as Banana Oats.");
            return;
        }
        if (normalizedItems.length < 2) {
            setFeedback("Add at least two foods to make a combined meal.");
            return;
        }
        if (normalizedItems.some((item) => !Number.isFinite(item.amount) || item.amount <= 0)) {
            setFeedback("Check the amount for each ingredient.");
            return;
        }

        setFeedback("");
        try {
            const created = await createMealMutation.mutateAsync({
                name,
                items: normalizedItems.map((item) => ({
                    food: { id: item.food.id, source: item.food.source },
                    quantity: item.amount,
                    unit: item.unit,
                })),
            });

            setBuilderName("");
            setBuilderItems([]);

            if (!addToDiary || !mealType) {
                onComplete(created.message, false);
                changeMode("meals");
                return;
            }

            try {
                const logged = await logMealMutation.mutateAsync({
                    mealId: created.meal.id,
                    mealType,
                    diaryDate,
                });
                onComplete(logged.message, true);
                onClose();
            } catch (error) {
                onComplete("Meal saved, but it could not be added to the diary.", false);
                changeMode("meals");
            }
        } catch (error) {
            setFeedback(getErrorMessage(error, "Could not save this meal."));
        }
    };

    const updateBuilderQuantity = (key: string, value: string) => {
        setBuilderItems((items) => items.map((item) => (
            item.key === key
                ? { ...item, quantity: value.replace(/[^0-9.]/g, "") }
                : item
        )));
    };

    const removeBuilderItem = (key: string) => {
        setBuilderItems((items) => items.filter((item) => item.key !== key));
        setFeedback("");
    };

    const normalizedSearchValue = searchValue.trim();

    const renderSearchResults = () => (
        <View style={styles.searchResultsFrame}>
            {normalizedSearchValue.length < 2 ? (
                <Text style={styles.searchHintText}>
                    Search for an ingredient, for example oats or banana.
                </Text>
            ) : foodSearchQuery.isError ? (
                <Text style={styles.modalErrorText}>Could not search foods right now.</Text>
            ) : foodSearchQuery.isFetching && searchResults.length === 0 ? (
                <ActivityIndicator color={colors.accent} />
            ) : searchResults.length === 0 ? (
                <Text style={styles.searchHintText}>No matching foods found.</Text>
            ) : (
                <ScrollView
                    style={styles.searchResultsList}
                    keyboardShouldPersistTaps="handled"
                    nestedScrollEnabled
                >
                    {searchResults.map((food) => {
                        const isSelected = selectedFood
                            ? getItemKey(selectedFood) === getItemKey(food)
                            : false;

                        return (
                            <TouchableOpacity
                                key={getItemKey(food)}
                                style={[
                                    styles.searchResultCard,
                                    isSelected && styles.searchResultCardSelected,
                                ]}
                                activeOpacity={0.86}
                                onPress={() => selectFood(food)}
                            >
                                <View style={styles.searchResultCopy}>
                                    <Text style={styles.searchResultName} numberOfLines={2}>
                                        {food.name}
                                    </Text>
                                    <Text style={styles.searchResultBrand} numberOfLines={1}>
                                        {food.brandname || "Food database"}
                                    </Text>
                                    <Text style={styles.searchResultNutrition}>
                                        {formatCalories(food.calories)} kcal per {food.servingLabel}
                                    </Text>
                                </View>
                                <View style={[
                                    styles.resultActionCircle,
                                    isSelected && styles.resultActionCircleSelected,
                                ]}>
                                    {isSelected ? (
                                        <Check color={colors.background} size={15} strokeWidth={3} />
                                    ) : (
                                        <Plus color={colors.accent} size={16} strokeWidth={2.5} />
                                    )}
                                </View>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            )}
        </View>
    );

    return (
        <Modal
            visible={visible}
            transparent
            animationType="slide"
            onRequestClose={isBusy ? undefined : onClose}
        >
            <KeyboardAvoidingView
                style={[styles.modalBackdrop, styles.sheetBackdrop]}
                behavior={Platform.OS === "ios" ? "padding" : undefined}
            >
                <View style={styles.addFoodSheet}>
                    <View style={styles.sheetHandle} />

                    <View style={styles.modalHeader}>
                        <View style={styles.sheetTitleCopy}>
                            <Text style={styles.modalEyebrow}>{dateLabel}</Text>
                            <Text style={styles.modalTitle}>Add to {mealTitle}</Text>
                        </View>
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Close"
                            style={styles.modalCloseBtn}
                            disabled={isBusy}
                            onPress={onClose}
                        >
                            <X color={colors.textSecondary} size={19} />
                        </TouchableOpacity>
                    </View>

                    <View style={styles.addModeTabs}>
                        <TouchableOpacity
                            style={[styles.addModeTab, mode === "food" && styles.addModeTabActive]}
                            onPress={() => changeMode("food")}
                        >
                            <Plus color={mode === "food" ? colors.background : colors.textMuted} size={16} />
                            <Text style={[
                                styles.addModeTabText,
                                mode === "food" && styles.addModeTabTextActive,
                            ]}>
                                Food
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.addModeTab, mode === "meals" && styles.addModeTabActive]}
                            onPress={() => changeMode("meals")}
                        >
                            <Utensils color={mode === "meals" ? colors.background : colors.textMuted} size={15} />
                            <Text style={[
                                styles.addModeTabText,
                                mode === "meals" && styles.addModeTabTextActive,
                            ]}>
                                My meals
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.addModeTab, mode === "builder" && styles.addModeTabActive]}
                            onPress={() => changeMode("builder")}
                        >
                            <Layers3 color={mode === "builder" ? colors.background : colors.textMuted} size={16} />
                            <Text style={[
                                styles.addModeTabText,
                                mode === "builder" && styles.addModeTabTextActive,
                            ]}>
                                Build
                            </Text>
                        </TouchableOpacity>
                    </View>

                    <ScrollView
                        style={styles.sheetBody}
                        contentContainerStyle={styles.sheetBodyContent}
                        keyboardShouldPersistTaps="handled"
                        nestedScrollEnabled
                        showsVerticalScrollIndicator={false}
                    >
                        {mode === "food" ? (
                            <>
                                <Text style={styles.sheetSectionTitle}>Find a food</Text>
                                <Text style={styles.sheetSectionDescription}>
                                    Search, pick a serving, and add it without leaving this sheet.
                                </Text>

                                <View style={styles.searchInputWrap}>
                                    <TextInput
                                        autoFocus
                                        value={searchValue}
                                        onChangeText={(value) => {
                                            setSearchValue(value);
                                            setSelectedFood(null);
                                            setServingAmount("");
                                            setFeedback("");
                                        }}
                                        placeholder="Search oats, banana, eggs..."
                                        placeholderTextColor={colors.textMuted}
                                        style={[styles.modalInput, styles.searchInput]}
                                    />
                                    <View style={styles.searchIconWrap}>
                                        {foodSearchQuery.isFetching ? (
                                            <ActivityIndicator size="small" color={colors.accent} />
                                        ) : (
                                            <Search color={colors.accent} size={18} />
                                        )}
                                    </View>
                                </View>

                                {selectedFood ? (
                                    <View style={styles.selectedFoodPanel}>
                                        <View style={styles.selectedFoodHeader}>
                                            <View style={styles.searchResultCopy}>
                                                <Text style={styles.selectedFoodLabel}>SELECTED FOOD</Text>
                                                <Text style={styles.selectedFoodName}>{selectedFood.name}</Text>
                                            </View>
                                            <Text style={styles.selectedFoodCalories}>
                                                {formatCalories(estimateCalories(selectedFood, servingAmount))} kcal
                                            </Text>
                                        </View>

                                        <Text style={styles.inputLabel}>Quick serving</Text>
                                        <View style={styles.quickServingRow}>
                                            {QUICK_SERVINGS.map((option) => {
                                                const amount = selectedFood.servingSize * option.multiplier;
                                                const isActive = Number(servingAmount) === amount;

                                                return (
                                                    <TouchableOpacity
                                                        key={option.label}
                                                        style={[
                                                            styles.quickServingButton,
                                                            isActive && styles.quickServingButtonActive,
                                                        ]}
                                                        onPress={() => setServingAmount(formatQuantity(amount))}
                                                    >
                                                        <Text style={[
                                                            styles.quickServingText,
                                                            isActive && styles.quickServingTextActive,
                                                        ]}>
                                                            {option.label}
                                                        </Text>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </View>

                                        <Text style={styles.inputLabel}>Amount</Text>
                                        <View style={styles.servingRow}>
                                            <TextInput
                                                value={servingAmount}
                                                onChangeText={(value) => setServingAmount(
                                                    value.replace(/[^0-9.]/g, "")
                                                )}
                                                keyboardType="decimal-pad"
                                                style={[styles.modalInput, styles.servingInput]}
                                            />
                                            <View style={styles.unitPill}>
                                                <Text style={styles.unitText}>
                                                    {selectedFood.servingUnit}
                                                </Text>
                                            </View>
                                        </View>
                                    </View>
                                ) : null}

                                <Text style={styles.inputLabel}>Results</Text>
                                {renderSearchResults()}
                            </>
                        ) : null}

                        {mode === "meals" ? (
                            <>
                                <View style={styles.savedMealsIntro}>
                                    <View style={styles.savedMealsIntroCopy}>
                                        <Text style={styles.sheetSectionTitle}>Saved meals</Text>
                                        <Text style={styles.sheetSectionDescription}>
                                            Add every ingredient with one tap.
                                        </Text>
                                    </View>
                                    <TouchableOpacity
                                        style={styles.buildMealShortcut}
                                        onPress={() => changeMode("builder")}
                                    >
                                        <Plus color={colors.background} size={16} strokeWidth={3} />
                                        <Text style={styles.buildMealShortcutText}>New meal</Text>
                                    </TouchableOpacity>
                                </View>

                                {customMealsQuery.isLoading ? (
                                    <View style={styles.sheetLoadingState}>
                                        <ActivityIndicator color={colors.accent} />
                                        <Text style={styles.searchHintText}>Loading saved meals...</Text>
                                    </View>
                                ) : customMealsQuery.isError ? (
                                    <View style={styles.sheetLoadingState}>
                                        <Text style={styles.modalErrorText}>
                                            Could not load saved meals.
                                        </Text>
                                        <TouchableOpacity
                                            style={styles.retryBtn}
                                            onPress={() => void customMealsQuery.refetch()}
                                        >
                                            <Text style={styles.retryText}>Retry</Text>
                                        </TouchableOpacity>
                                    </View>
                                ) : customMeals.length === 0 ? (
                                    <TouchableOpacity
                                        style={styles.emptySavedMeals}
                                        activeOpacity={0.86}
                                        onPress={() => changeMode("builder")}
                                    >
                                        <Layers3 color={colors.accent} size={28} />
                                        <Text style={styles.emptySavedMealsTitle}>
                                            Build your first meal
                                        </Text>
                                        <Text style={styles.emptySavedMealsText}>
                                            Combine foods such as oats, banana, and milk, then reuse
                                            them for any diary section.
                                        </Text>
                                    </TouchableOpacity>
                                ) : (
                                    customMeals.map((meal) => (
                                        <View key={meal.id} style={styles.savedMealCard}>
                                            <View style={styles.savedMealTopRow}>
                                                <View style={styles.savedMealIcon}>
                                                    <Utensils color={colors.accent} size={18} />
                                                </View>
                                                <View style={styles.savedMealCopy}>
                                                    <Text style={styles.savedMealName}>{meal.name}</Text>
                                                    <Text style={styles.savedMealIngredients} numberOfLines={2}>
                                                        {meal.items.map((item) => item.foodName).join(" + ")}
                                                    </Text>
                                                </View>
                                                <View style={styles.savedMealNutrition}>
                                                    <Text style={styles.savedMealCalories}>
                                                        {formatCalories(meal.calories)}
                                                    </Text>
                                                    <Text style={styles.savedMealKcal}>kcal</Text>
                                                </View>
                                            </View>
                                            <View style={styles.savedMealFooter}>
                                                <Text style={styles.savedMealMeta}>
                                                    {meal.items.length} ingredient
                                                    {meal.items.length === 1 ? "" : "s"}
                                                </Text>
                                                <TouchableOpacity
                                                    style={styles.addSavedMealButton}
                                                    disabled={isBusy}
                                                    onPress={() => void logSavedMeal(meal.id)}
                                                >
                                                    {logMealMutation.isPending ? (
                                                        <ActivityIndicator
                                                            size="small"
                                                            color={colors.background}
                                                        />
                                                    ) : (
                                                        <>
                                                            <Plus
                                                                color={colors.background}
                                                                size={15}
                                                                strokeWidth={3}
                                                            />
                                                            <Text style={styles.addSavedMealButtonText}>
                                                                Add to {mealTitle}
                                                            </Text>
                                                        </>
                                                    )}
                                                </TouchableOpacity>
                                            </View>
                                        </View>
                                    ))
                                )}
                            </>
                        ) : null}

                        {mode === "builder" ? (
                            <>
                                <Text style={styles.sheetSectionTitle}>Build a reusable meal</Text>
                                <Text style={styles.sheetSectionDescription}>
                                    Name it, add ingredients, then save it for breakfast, lunch,
                                    dinner, or snacks.
                                </Text>

                                <Text style={styles.inputLabel}>Meal name</Text>
                                <TextInput
                                    value={builderName}
                                    onChangeText={(value) => {
                                        setBuilderName(value);
                                        setFeedback("");
                                    }}
                                    placeholder="Example: Banana Oats"
                                    placeholderTextColor={colors.textMuted}
                                    maxLength={100}
                                    style={styles.modalInput}
                                />

                                <View style={styles.builderSummaryRow}>
                                    <Text style={styles.inputLabel}>
                                        Ingredients ({builderItems.length})
                                    </Text>
                                    <Text style={styles.builderCalories}>
                                        {formatCalories(builderCalories)} kcal
                                    </Text>
                                </View>

                                {builderItems.length === 0 ? (
                                    <View style={styles.emptyBuilderBasket}>
                                        <Layers3 color={colors.textMuted} size={22} />
                                        <Text style={styles.searchHintText}>
                                            Foods you add will appear here.
                                        </Text>
                                    </View>
                                ) : (
                                    builderItems.map((item) => (
                                        <View key={item.key} style={styles.builderItemCard}>
                                            <View style={styles.builderItemTop}>
                                                <View style={styles.searchResultCopy}>
                                                    <Text style={styles.builderItemName} numberOfLines={1}>
                                                        {item.food.name}
                                                    </Text>
                                                    <Text style={styles.builderItemCalories}>
                                                        {formatCalories(
                                                            estimateCalories(item.food, item.quantity)
                                                        )} kcal
                                                    </Text>
                                                </View>
                                                <TouchableOpacity
                                                    accessibilityRole="button"
                                                    accessibilityLabel={`Remove ${item.food.name}`}
                                                    style={styles.removeBuilderItem}
                                                    onPress={() => removeBuilderItem(item.key)}
                                                >
                                                    <Trash2 color={colors.danger} size={16} />
                                                </TouchableOpacity>
                                            </View>
                                            <View style={styles.servingRow}>
                                                <TextInput
                                                    value={item.quantity}
                                                    onChangeText={(value) => updateBuilderQuantity(
                                                        item.key,
                                                        value
                                                    )}
                                                    keyboardType="decimal-pad"
                                                    style={[
                                                        styles.modalInput,
                                                        styles.builderQuantityInput,
                                                    ]}
                                                />
                                                <View style={styles.unitPill}>
                                                    <Text style={styles.unitText}>{item.unit}</Text>
                                                </View>
                                            </View>
                                        </View>
                                    ))
                                )}

                                <Text style={styles.inputLabel}>Add an ingredient</Text>
                                <View style={styles.searchInputWrap}>
                                    <TextInput
                                        value={searchValue}
                                        onChangeText={(value) => {
                                            setSearchValue(value);
                                            setFeedback("");
                                        }}
                                        placeholder="Search another food..."
                                        placeholderTextColor={colors.textMuted}
                                        style={[styles.modalInput, styles.searchInput]}
                                    />
                                    <View style={styles.searchIconWrap}>
                                        {foodSearchQuery.isFetching ? (
                                            <ActivityIndicator size="small" color={colors.accent} />
                                        ) : (
                                            <Search color={colors.accent} size={18} />
                                        )}
                                    </View>
                                </View>
                                {renderSearchResults()}
                            </>
                        ) : null}
                    </ScrollView>

                    {feedback ? <Text style={styles.sheetFeedback}>{feedback}</Text> : null}

                    {mode === "food" ? (
                        <View style={styles.sheetFooter}>
                            <TouchableOpacity
                                style={styles.cancelBtn}
                                disabled={isBusy}
                                onPress={onClose}
                            >
                                <Text style={styles.cancelBtnText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[
                                    styles.sheetPrimaryButton,
                                    (!selectedFood || isBusy) && styles.saveFoodBtnDisabled,
                                ]}
                                disabled={!selectedFood || isBusy}
                                onPress={() => void addSelectedFood()}
                            >
                                {addFoodMutation.isPending ? (
                                    <ActivityIndicator size="small" color={colors.background} />
                                ) : (
                                    <>
                                        <Plus color={colors.background} size={17} strokeWidth={3} />
                                        <Text style={styles.sheetPrimaryButtonText}>
                                            Add {selectedFood ? formatCalories(
                                                estimateCalories(selectedFood, servingAmount)
                                            ) : "0"} kcal
                                        </Text>
                                    </>
                                )}
                            </TouchableOpacity>
                        </View>
                    ) : null}

                    {mode === "builder" ? (
                        <View style={styles.sheetFooter}>
                            <TouchableOpacity
                                style={styles.saveMealOnlyButton}
                                disabled={isBusy}
                                onPress={() => void saveBuilderMeal(false)}
                            >
                                <Text style={styles.saveMealOnlyButtonText}>Save only</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[
                                    styles.sheetPrimaryButton,
                                    isBusy && styles.saveFoodBtnDisabled,
                                ]}
                                disabled={isBusy}
                                onPress={() => void saveBuilderMeal(true)}
                            >
                                {isBusy ? (
                                    <ActivityIndicator size="small" color={colors.background} />
                                ) : (
                                    <>
                                        <Check color={colors.background} size={17} strokeWidth={3} />
                                        <Text style={styles.sheetPrimaryButtonText}>
                                            Save & add
                                        </Text>
                                    </>
                                )}
                            </TouchableOpacity>
                        </View>
                    ) : null}
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
};

export default AddFoodSheet;
