import React, { useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import axios from "axios";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import {
    ArrowLeft,
    Barcode,
    Check,
    Mic,
    Plus,
    Search,
    SlidersHorizontal,
    Utensils,
} from "lucide-react-native";

import { InterstitialAdManager } from "../../components/ads/InterstitialAdManager";
import TopToast from "../../components/TopToast";
import {
    FoodDiaryCustomMeal,
    FoodDiaryMeal,
    FoodDiarySearchResult,
} from "../../api/foodDiary";
import {
    useAddSelectedFoodDiaryMealMutation,
    useLogFoodDiaryCustomMealMutation,
} from "../../hooks/mutations/useFoodDiaryMutation";
import {
    useFoodDiaryCustomMealsQuery,
    useFoodDiaryFoodSearchQuery,
    useFoodDiaryQuery,
} from "../../hooks/queries/useFoodDiaryQuery";
import { useAdEligibility } from "../../hooks/useAdEligibility";
import { useAuthStore } from "../../store/authStore";
import { RootStackParamList } from "../../types/types";
import { colors, fonts, radii, spacing, type } from "../../styling/theme";

type Props = NativeStackScreenProps<RootStackParamList, "SelectMealScreen">;
type MealType = FoodDiaryMeal["mealType"];
type FoodTab = "all" | "meals" | "recipes" | "foods";

const TABS: Array<{ key: FoodTab; label: string }> = [
    { key: "all", label: "All" },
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

const DEFAULT_SUGGESTION_QUERY = "rice";

const formatQuantity = (value: number) => (
    Number.isInteger(value) ? String(value) : value.toFixed(1)
);

const formatCalories = (value: number) => Math.round(value).toLocaleString();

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
        servingOptions: [],
        calories: meal.calories,
        proteinGrams: meal.proteinGrams,
        carbsGrams: meal.carbsGrams,
        fatGrams: meal.fatGrams,
    };
};

export default function SelectMealScreen({ navigation, route }: Props) {
    const { mealType, diaryDate, initialTab = "all" } = route.params;
    const [activeTab, setActiveTab] = useState<FoodTab>(initialTab);
    const [searchValue, setSearchValue] = useState("");
    const [debouncedSearchValue, setDebouncedSearchValue] = useState("");
    const [feedback, setFeedback] = useState("");
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const { isFreeUser } = useAdEligibility();
    const userId = useAuthStore((state) => state.user?.id);

    const diaryQuery = useFoodDiaryQuery(diaryDate);
    const foodSearchQuery = useFoodDiaryFoodSearchQuery(debouncedSearchValue);
    const suggestionsQuery = useFoodDiaryFoodSearchQuery(DEFAULT_SUGGESTION_QUERY);
    const customMealsQuery = useFoodDiaryCustomMealsQuery();
    const addFoodMutation = useAddSelectedFoodDiaryMealMutation(diaryDate);
    const logMealMutation = useLogFoodDiaryCustomMealMutation(diaryDate);

    const normalizedSearchValue = searchValue.trim();
    const normalizedSearchLower = normalizedSearchValue.toLowerCase();
    const searchResults = foodSearchQuery.data?.foods ?? [];
    const suggestions = suggestionsQuery.data?.foods ?? [];
    const customMeals = customMealsQuery.data?.meals ?? [];
    const isAdding = addFoodMutation.isPending || logMealMutation.isPending;

    useEffect(() => {
        const normalizedQuery = searchValue.trim();

        if (normalizedQuery.length < 2) {
            setDebouncedSearchValue("");
            return;
        }

        const timeout = setTimeout(() => {
            setDebouncedSearchValue(normalizedQuery);
        }, 300);

        return () => clearTimeout(timeout);
    }, [searchValue]);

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

        return recentFoods;
    }, [normalizedSearchValue.length, recentFoods, searchResults]);

    const addFood = async (food: FoodDiarySearchResult) => {
        if (isAdding) {
            return;
        }

        setFeedback("");

        try {
            const response = await addFoodMutation.mutateAsync({
                food: {
                    id: food.id,
                    source: food.source,
                },
                servingSize: food.servingSize,
                servingUnit: food.servingUnit,
                mealType,
                diaryDate,
            });

            setToastMsg(response.message);

            if (response.success) {
                void InterstitialAdManager.showAfterCompletion("food", isFreeUser, userId);
                navigation.goBack();
            }
        } catch (error) {
            setFeedback(getErrorMessage(error, "Could not add this food."));
        }
    };

    const addSavedMeal = async (mealId: string) => {
        if (isAdding) {
            return;
        }

        setFeedback("");

        try {
            const response = await logMealMutation.mutateAsync({
                mealId,
                mealType,
                diaryDate,
            });

            setToastMsg(response.message);

            if (response.success) {
                void InterstitialAdManager.showAfterCompletion("food", isFreeUser, userId);
                navigation.goBack();
            }
        } catch (error) {
            setFeedback(getErrorMessage(error, "Could not add this meal."));
        }
    };

    const showComingSoon = (feature: string) => {
        setFeedback(`${feature} is not connected yet.`);
    };

    const renderFoodList = (title: string, foods: FoodDiarySearchResult[], emptyText: string) => (
        <View style={styles.sectionBlock}>
            <View style={styles.sectionHeaderRow}>
                <View>
                    <Text style={styles.sectionEyebrow}>{MEAL_LABELS[mealType]}</Text>
                    <Text style={styles.sectionTitle}>{title}</Text>
                </View>

                {title === "History" ? (
                    <View style={styles.sortPill}>
                        <SlidersHorizontal color={colors.accent} size={15} />
                        <Text style={styles.sortPillText}>Recent</Text>
                    </View>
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
                        onPress={() => void addFood(food)}
                    >
                        <View style={styles.foodIcon}>
                            <Utensils color={colors.accent} size={18} />
                        </View>

                        <View style={styles.foodCopy}>
                            <View style={styles.foodNameRow}>
                                <Text style={styles.foodName} numberOfLines={1}>{food.name}</Text>
                                {food.source === "food_storage" ? (
                                    <View style={styles.verifiedDot}>
                                        <Check color={colors.background} size={10} strokeWidth={3} />
                                    </View>
                                ) : null}
                            </View>
                            <Text style={styles.foodMeta} numberOfLines={1}>
                                {formatCalories(food.calories)} kcal • {food.servingLabel}
                            </Text>
                        </View>

                        <View style={styles.addCircle}>
                            {isAdding ? (
                                <ActivityIndicator size="small" color={colors.accent} />
                            ) : (
                                <Plus color={colors.background} size={19} strokeWidth={3} />
                            )}
                        </View>
                    </TouchableOpacity>
                ))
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
                                <View style={styles.verifiedDot}>
                                    <Check color={colors.background} size={10} strokeWidth={3} />
                                </View>
                            </View>
                            <Text style={styles.foodMeta} numberOfLines={1}>
                                {formatCalories(meal.calories)} kcal • {meal.items.length} ingredient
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
                                <Plus color={colors.background} size={19} strokeWidth={3} />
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
                "Recipes currently use your saved meal builder data. Save a combined meal first."
            );
        }

        if (activeTab === "foods") {
            return renderFoodList(
                "My Foods",
                visibleMyFoods,
                normalizedSearchValue.length >= 2
                    ? "No matching foods found."
                    : "Foods you log or add from storage will appear here."
            );
        }

        if (normalizedSearchValue.length >= 2) {
            return renderFoodList(
                "Search Results",
                searchResults,
                foodSearchQuery.isFetching ? "Searching foods..." : "No matching foods found."
            );
        }

        return (
            <>
                {renderFoodList("History", recentFoods, "Logged foods will appear here after you add meals.")}
                {renderFoodList("Suggestions", suggestions.slice(0, 8), "Suggestions are loading...")}
            </>
        );
    };

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.background} />
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />

            <View style={styles.header}>
                <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                    hitSlop={8}
                    style={styles.backButton}
                    onPress={() => navigation.goBack()}
                >
                    <ArrowLeft color={colors.text} size={19} />
                </TouchableOpacity>

                <View style={styles.headerCopy}>
                    <Text style={styles.headerEyebrow}>Food Diary</Text>
                    <Text style={styles.headerTitle}>Select Food</Text>
                </View>

                <View style={styles.headerSpacer} />
            </View>

            <ScrollView
                style={styles.content}
                contentContainerStyle={styles.contentContainer}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
            >
                <View style={styles.mealContextCard}>
                    <View>
                        <Text style={styles.mealContextLabel}>Adding to</Text>
                        <Text style={styles.mealContextTitle}>{MEAL_LABELS[mealType]}</Text>
                    </View>
                    <View style={styles.mealContextIcon}>
                        <Utensils color={colors.background} size={18} />
                    </View>
                </View>

                <View style={styles.searchWrap}>
                    <Search color={colors.textMuted} size={19} />
                    <TextInput
                        autoFocus
                        value={searchValue}
                        onChangeText={(value) => {
                            setSearchValue(value);
                            setFeedback("");
                        }}
                        placeholder={activeTab === "meals" || activeTab === "recipes"
                            ? "Search saved meals"
                            : "Search for a food"}
                        placeholderTextColor={colors.textMuted}
                        style={styles.searchInput}
                    />
                    {foodSearchQuery.isFetching ? <ActivityIndicator size="small" color={colors.accent} /> : null}
                </View>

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

                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.quickActionRow}
                >
                    <TouchableOpacity
                        style={styles.quickActionCard}
                        activeOpacity={0.88}
                        onPress={() => showComingSoon("Voice Log")}
                    >
                        <Mic color={colors.accent} size={24} strokeWidth={2.2} />
                        <View>
                            <Text style={styles.quickActionTitle}>Voice Log</Text>
                            <Text style={styles.quickActionMeta}>Speak a meal</Text>
                        </View>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={styles.quickActionCard}
                        activeOpacity={0.88}
                        onPress={() => showComingSoon("Scan a Barcode")}
                    >
                        <Barcode color={colors.accent} size={24} strokeWidth={2.2} />
                        <View>
                            <Text style={styles.quickActionTitle}>Barcode</Text>
                            <Text style={styles.quickActionMeta}>Scan packet</Text>
                        </View>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={styles.quickActionCard}
                        activeOpacity={0.88}
                        onPress={() => setActiveTab("foods")}
                    >
                        <Plus color={colors.accent} size={24} strokeWidth={2.2} />
                        <View>
                            <Text style={styles.quickActionTitle}>My Foods</Text>
                            <Text style={styles.quickActionMeta}>Saved foods</Text>
                        </View>
                    </TouchableOpacity>
                </ScrollView>

                {feedback ? <Text style={styles.feedbackText}>{feedback}</Text> : null}

                {renderTabContent()}
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
        paddingHorizontal: spacing.lg,
    },
    header: {
        paddingVertical: 8,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    backButton: {
        height: 36,
        minWidth: 36,
        borderRadius: radii.small,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        justifyContent: "center",
        alignItems: "center",
    },
    headerCopy: {
        flex: 1,
        marginLeft: spacing.md,
    },
    headerEyebrow: {
        ...type.label,
        color: colors.textTertiary,
        fontSize: 10,
    },
    headerTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 20,
        fontWeight: "700",
    },
    headerSpacer: {
        width: 36,
    },
    content: {
        flex: 1,
    },
    contentContainer: {
        paddingBottom: 112,
    },
    mealContextCard: {
        marginTop: 12,
        borderRadius: radii.card,
        padding: spacing.lg,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    mealContextLabel: {
        ...type.label,
        color: colors.textTertiary,
        fontSize: 10,
    },
    mealContextTitle: {
        marginTop: 4,
        color: colors.text,
        fontFamily: fonts.display,
        fontSize: 26,
        fontWeight: "700",
    },
    mealContextIcon: {
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: colors.accent,
        alignItems: "center",
        justifyContent: "center",
    },
    searchWrap: {
        marginTop: 12,
        minHeight: 50,
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: spacing.md,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        backgroundColor: colors.surface,
    },
    searchInput: {
        flex: 1,
        minHeight: 48,
        color: colors.text,
        fontFamily: fonts.body,
        fontSize: 14,
    },
    tabRow: {
        paddingTop: 12,
        paddingBottom: 2,
        gap: spacing.sm,
    },
    tabButton: {
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
    },
    tabButtonActive: {
        backgroundColor: colors.accent,
        borderColor: colors.accent,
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
        paddingTop: 12,
        paddingBottom: 2,
        gap: spacing.sm,
    },
    quickActionCard: {
        width: 154,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        padding: spacing.md,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        backgroundColor: colors.card,
    },
    quickActionTitle: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        fontWeight: "700",
    },
    quickActionMeta: {
        marginTop: 2,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 10,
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
    verifiedDot: {
        width: 14,
        height: 14,
        borderRadius: 7,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accent,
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
        color: colors.background,
        fontFamily: fonts.button,
        fontSize: 12,
        fontWeight: "700",
    },
});
