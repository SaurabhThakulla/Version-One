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
    ChevronDown,
    Mic,
    Plus,
    Search,
    SlidersHorizontal,
    Utensils,
} from "lucide-react-native";

import { InterstitialAdManager } from "../../components/ads/InterstitialAdManager";
import TopToast from "../../components/TopToast";
import { FoodDiaryMeal, FoodDiarySearchResult } from "../../api/foodDiary";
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
import { colors, fonts, radii, spacing } from "../../styling/theme";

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
    const suggestionsQuery = useFoodDiaryFoodSearchQuery("rice");
    const customMealsQuery = useFoodDiaryCustomMealsQuery();
    const addFoodMutation = useAddSelectedFoodDiaryMealMutation(diaryDate);
    const logMealMutation = useLogFoodDiaryCustomMealMutation(diaryDate);
    const normalizedSearchValue = searchValue.trim();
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

        return Array.from(foodsById.values()).slice(0, 6);
    }, [diaryQuery.data?.meals]);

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
        setFeedback(`${feature} is coming soon.`);
    };

    const renderFoodList = (title: string, foods: FoodDiarySearchResult[], emptyText: string) => (
        <View style={styles.sectionBlock}>
            <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>{title}</Text>
                {title === "History" ? (
                    <TouchableOpacity style={styles.sortPill} activeOpacity={0.86}>
                        <SlidersHorizontal color={colors.textSecondary} size={17} />
                        <Text style={styles.sortPillText}>Most Recent</Text>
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
                        onPress={() => void addFood(food)}
                    >
                        <View style={styles.foodCopy}>
                            <View style={styles.foodNameRow}>
                                <Text style={styles.foodName} numberOfLines={1}>{food.name}</Text>
                                <View style={styles.verifiedDot}>
                                    <Check color={colors.background} size={10} strokeWidth={3} />
                                </View>
                            </View>
                            <Text style={styles.foodMeta} numberOfLines={1}>
                                {formatCalories(food.calories)} cal, {food.servingLabel}
                            </Text>
                        </View>
                        <View style={styles.addCircle}>
                            {isAdding ? (
                                <ActivityIndicator size="small" color={colors.accent} />
                            ) : (
                                <Plus color={colors.accent} size={29} strokeWidth={2.1} />
                            )}
                        </View>
                    </TouchableOpacity>
                ))
            )}
        </View>
    );

    const renderSavedMeals = () => (
        <View style={styles.sectionBlock}>
            <Text style={styles.sectionTitle}>My Meals</Text>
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
                        onPress={() => void customMealsQuery.refetch()}
                    >
                        <Text style={styles.retryText}>Retry</Text>
                    </TouchableOpacity>
                </View>
            ) : customMeals.length === 0 ? (
                <View style={styles.emptyCard}>
                    <Utensils color={colors.accent} size={28} />
                    <Text style={styles.emptyTitle}>No saved meals yet</Text>
                    <Text style={styles.emptyText}>
                        Combined meals like oats + banana will show here after you create them.
                    </Text>
                </View>
            ) : (
                customMeals.map((meal) => (
                    <TouchableOpacity
                        key={meal.id}
                        activeOpacity={0.88}
                        style={styles.foodRow}
                        disabled={isAdding}
                        onPress={() => void addSavedMeal(meal.id)}
                    >
                        <View style={styles.foodCopy}>
                            <View style={styles.foodNameRow}>
                                <Text style={styles.foodName} numberOfLines={1}>{meal.name}</Text>
                                <View style={styles.verifiedDot}>
                                    <Check color={colors.background} size={10} strokeWidth={3} />
                                </View>
                            </View>
                            <Text style={styles.foodMeta} numberOfLines={1}>
                                {formatCalories(meal.calories)} cal, {meal.items.length} ingredients
                            </Text>
                        </View>
                        <View style={styles.addCircle}>
                            {isAdding ? (
                                <ActivityIndicator size="small" color={colors.accent} />
                            ) : (
                                <Plus color={colors.accent} size={29} strokeWidth={2.1} />
                            )}
                        </View>
                    </TouchableOpacity>
                ))
            )}
        </View>
    );

    const renderTabContent = () => {
        if (normalizedSearchValue.length >= 2) {
            return renderFoodList(
                "Search results",
                searchResults,
                foodSearchQuery.isFetching ? "Searching foods..." : "No matching foods found."
            );
        }

        if (activeTab === "meals") {
            return renderSavedMeals();
        }

        if (activeTab === "recipes") {
            return (
                <View style={styles.sectionBlock}>
                    <Text style={styles.sectionTitle}>My Recipes</Text>
                    <View style={styles.emptyCard}>
                        <Text style={styles.emptyTitle}>Recipes are not added yet</Text>
                        <Text style={styles.emptyText}>This tab is ready for your recipe flow later.</Text>
                    </View>
                </View>
            );
        }

        if (activeTab === "foods") {
            return (
                <View style={styles.sectionBlock}>
                    <Text style={styles.sectionTitle}>My Foods</Text>
                    <View style={styles.emptyCard}>
                        <Text style={styles.emptyTitle}>Custom foods are not added yet</Text>
                        <Text style={styles.emptyText}>Your own verified foods will appear here.</Text>
                    </View>
                </View>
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
            <StatusBar barStyle="light-content" backgroundColor="#151722" />
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />

            <View style={styles.header}>
                <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                    hitSlop={8}
                    style={styles.backButton}
                    onPress={() => navigation.goBack()}
                >
                    <ArrowLeft color={colors.textSecondary} size={28} />
                </TouchableOpacity>

                <TouchableOpacity activeOpacity={0.86} style={styles.headerTitleWrap}>
                    <Text style={styles.headerTitle}>Select a Meal</Text>
                    <ChevronDown color="#4b8dff" size={24} />
                </TouchableOpacity>

                <View style={styles.headerSpacer} />
            </View>

            <View style={styles.searchWrap}>
                <Search color={colors.textMuted} size={29} />
                <TextInput
                    autoFocus
                    value={searchValue}
                    onChangeText={(value) => {
                        setSearchValue(value);
                        setFeedback("");
                    }}
                    placeholder="Search for a food"
                    placeholderTextColor={colors.textSecondary}
                    style={styles.searchInput}
                />
                {foodSearchQuery.isFetching ? <ActivityIndicator size="small" color="#4b8dff" /> : null}
            </View>

            <View style={styles.tabRow}>
                {TABS.map((tab) => {
                    const isActive = activeTab === tab.key;

                    return (
                        <TouchableOpacity
                            key={tab.key}
                            activeOpacity={0.86}
                            style={styles.tabButton}
                            onPress={() => {
                                setActiveTab(tab.key);
                                setFeedback("");
                            }}
                        >
                            <Text style={[styles.tabText, isActive && styles.tabTextActive]}>
                                {tab.label}
                            </Text>
                            {isActive ? <View style={styles.tabIndicator} /> : null}
                        </TouchableOpacity>
                    );
                })}
            </View>

            <ScrollView
                style={styles.content}
                contentContainerStyle={styles.contentContainer}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
            >
                <View style={styles.mealContextCard}>
                    <Text style={styles.mealContextLabel}>Adding to</Text>
                    <Text style={styles.mealContextTitle}>{MEAL_LABELS[mealType]}</Text>
                </View>

                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.quickActionRow}
                >
                    <TouchableOpacity style={styles.quickActionCard} activeOpacity={0.88} onPress={() => showComingSoon("Voice Log")}>
                        <View style={styles.newBadge}><Text style={styles.newBadgeText}>NEW</Text></View>
                        <Mic color="#4b8dff" size={48} strokeWidth={2.2} />
                        <Text style={styles.quickActionTitle}>Voice Log</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.quickActionCard} activeOpacity={0.88} onPress={() => showComingSoon("Scan a Barcode")}>
                        <Barcode color="#4b8dff" size={48} strokeWidth={2.2} />
                        <Text style={styles.quickActionTitle}>Scan a Barcode</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.quickActionCard} activeOpacity={0.88} onPress={() => showComingSoon("Add Custom Food")}>
                        <Plus color="#4b8dff" size={48} strokeWidth={2.2} />
                        <Text style={styles.quickActionTitle}>Add Custom Food</Text>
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
        backgroundColor: "#151722",
    },
    header: {
        minHeight: 78,
        paddingHorizontal: spacing.lg,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        borderBottomWidth: 1,
        borderBottomColor: "rgba(255,255,255,0.03)",
        backgroundColor: "#191b27",
    },
    backButton: {
        width: 44,
        height: 44,
        borderRadius: radii.pill,
        justifyContent: "center",
        alignItems: "center",
    },
    headerTitleWrap: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
    },
    headerTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 24,
        fontWeight: "700",
        letterSpacing: 0.2,
    },
    headerSpacer: {
        width: 44,
    },
    searchWrap: {
        marginTop: 24,
        marginHorizontal: spacing.lg,
        minHeight: 58,
        borderRadius: 28,
        borderWidth: 2,
        borderColor: "#3f88ff",
        paddingHorizontal: spacing.lg,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        backgroundColor: "#1a1d2a",
    },
    searchInput: {
        flex: 1,
        minHeight: 54,
        color: colors.text,
        fontFamily: fonts.body,
        fontSize: 19,
    },
    tabRow: {
        marginTop: 20,
        flexDirection: "row",
        borderBottomWidth: 1,
        borderBottomColor: "rgba(255,255,255,0.05)",
    },
    tabButton: {
        flex: 1,
        alignItems: "center",
        paddingBottom: 15,
    },
    tabText: {
        color: colors.textSecondary,
        fontFamily: fonts.label,
        fontSize: 16,
        fontWeight: "600",
    },
    tabTextActive: {
        color: colors.text,
    },
    tabIndicator: {
        position: "absolute",
        bottom: 0,
        height: 3,
        width: "100%",
        borderRadius: radii.pill,
        backgroundColor: "#4b8dff",
    },
    content: {
        flex: 1,
        backgroundColor: "#171a25",
    },
    contentContainer: {
        paddingBottom: 36,
    },
    mealContextCard: {
        marginHorizontal: spacing.lg,
        marginTop: spacing.lg,
        borderRadius: radii.card,
        padding: spacing.md,
        backgroundColor: "rgba(75,141,255,0.10)",
        borderWidth: 1,
        borderColor: "rgba(75,141,255,0.22)",
    },
    mealContextLabel: {
        color: colors.textMuted,
        fontFamily: fonts.label,
        fontSize: 11,
        textTransform: "uppercase",
    },
    mealContextTitle: {
        marginTop: 3,
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
        fontWeight: "700",
    },
    quickActionRow: {
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.lg,
        gap: spacing.lg,
    },
    quickActionCard: {
        width: 176,
        height: 108,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        backgroundColor: "#1a1d2a",
    },
    quickActionTitle: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 16,
        fontWeight: "600",
    },
    newBadge: {
        position: "absolute",
        top: 10,
        right: 10,
        borderRadius: 6,
        paddingHorizontal: 10,
        paddingVertical: 4,
        backgroundColor: "#273246",
    },
    newBadgeText: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        fontWeight: "800",
    },
    feedbackText: {
        marginHorizontal: spacing.lg,
        marginBottom: spacing.sm,
        color: colors.warning,
        fontFamily: fonts.body,
        fontSize: 12,
    },
    sectionBlock: {
        marginTop: spacing.lg,
        paddingHorizontal: spacing.lg,
    },
    sectionHeaderRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: spacing.md,
    },
    sectionTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 20,
        fontWeight: "700",
        marginBottom: spacing.md,
    },
    sortPill: {
        minHeight: 36,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.35)",
        paddingHorizontal: spacing.md,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
    },
    sortPillText: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 15,
        fontWeight: "700",
    },
    foodRow: {
        minHeight: 74,
        marginBottom: spacing.sm,
        borderRadius: 10,
        paddingLeft: spacing.lg,
        paddingRight: spacing.md,
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: "#1a1d2a",
    },
    foodCopy: {
        flex: 1,
        paddingRight: spacing.md,
    },
    foodNameRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
    },
    foodName: {
        flexShrink: 1,
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 16,
        fontWeight: "700",
    },
    verifiedDot: {
        width: 16,
        height: 16,
        borderRadius: 8,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#35c878",
    },
    foodMeta: {
        marginTop: 3,
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 15,
    },
    addCircle: {
        width: 56,
        height: 56,
        borderRadius: 28,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#151722",
    },
    emptyCard: {
        minHeight: 100,
        borderRadius: 12,
        padding: spacing.lg,
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        backgroundColor: "#1a1d2a",
    },
    emptyTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 16,
        fontWeight: "700",
        textAlign: "center",
    },
    emptyText: {
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 13,
        textAlign: "center",
    },
    errorText: {
        color: colors.danger,
        fontFamily: fonts.body,
        fontSize: 13,
        textAlign: "center",
    },
    retryBtn: {
        borderRadius: 10,
        backgroundColor: "#4b8dff",
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm,
    },
    retryText: {
        color: colors.text,
        fontFamily: fonts.button,
        fontSize: 13,
        fontWeight: "700",
    },
});
