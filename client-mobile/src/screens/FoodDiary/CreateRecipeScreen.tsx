import { createThemedStyles } from "../../styling/theme";
import React, { useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    Keyboard,
    KeyboardAvoidingView,
    Modal,
    Platform,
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
    CheckCircle,
    Plus,
    Save,
    Search,
    Trash2,
    Utensils,
    X,
} from "lucide-react-native";

import {
    FoodDiarySearchResult,
    FoodDiaryServingOption,
} from "../../api/foodDiary";
import {
    useCreateFoodDiaryCustomMealMutation,
    useLogFoodDiaryCustomMealMutation,
} from "../../hooks/mutations/useFoodDiaryMutation";
import { useFoodDiaryFoodSearchQuery } from "../../hooks/queries/useFoodDiaryQuery";
import { RootStackParamList } from "../../types/types";
import { colors, fonts, getStatusBarStyle, radii, spacing, type } from "../../styling/theme";

type Props = NativeStackScreenProps<RootStackParamList, "CreateRecipeScreen">;

type RecipeItem = {
    key: string;
    food: FoodDiarySearchResult;
    option: FoodDiaryServingOption;
    quantity: number;
};

const formatNumber = (value: number) => (
    Number.isInteger(value) ? String(value) : value.toFixed(1)
);

const formatCalories = (value: number) => Math.round(value).toLocaleString();

const getCreatorLabel = (food: FoodDiarySearchResult) => (
    food.creator?.username ? `Created by ${food.creator.username}` : null
);

const getErrorMessage = (error: unknown) => {
    if (axios.isAxiosError<{ message?: string }>(error)) {
        return error.response?.data?.message ?? "Could not save this recipe.";
    }

    return "Could not save this recipe.";
};

const runAfterKeyboardDismiss = (navigate: () => void) => {
    Keyboard.dismiss();
    requestAnimationFrame(navigate);
};

export default function CreateRecipeScreen({ navigation, route }: Props) {
    const { mealType, diaryDate } = route.params;
    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [searchValue, setSearchValue] = useState("");
    const [debouncedSearchValue, setDebouncedSearchValue] = useState("");
    const [items, setItems] = useState<RecipeItem[]>([]);
    const [selectedFood, setSelectedFood] = useState<FoodDiarySearchResult | null>(null);
    const [selectedOption, setSelectedOption] = useState<FoodDiaryServingOption | null>(null);
    const [quantityInput, setQuantityInput] = useState("");
    const [feedback, setFeedback] = useState("");
    const [savedRecipeId, setSavedRecipeId] = useState<string | null>(null);
    const searchQuery = useFoodDiaryFoodSearchQuery(debouncedSearchValue);
    const createRecipeMutation = useCreateFoodDiaryCustomMealMutation();
    const logRecipeMutation = useLogFoodDiaryCustomMealMutation(diaryDate);
    const isSaving = createRecipeMutation.isPending || logRecipeMutation.isPending;
    const searchResults = searchQuery.data?.foods ?? [];

    useEffect(() => {
        const normalized = searchValue.trim();
        if (normalized.length < 2) {
            setDebouncedSearchValue("");
            return;
        }

        const timeout = setTimeout(() => setDebouncedSearchValue(normalized), 300);
        return () => clearTimeout(timeout);
    }, [searchValue]);

    const totalCalories = useMemo(() => items.reduce(
        (sum, item) => {
            const ratio = item.quantity / item.option.quantity;
            return sum + item.option.calories * ratio;
        },
        0
    ), [items]);

    const openServingSelector = (food: FoodDiarySearchResult) => {
        const option = food.servingOptions.find((item) => item.isDefault)
            ?? food.servingOptions[0];
        if (!option) {
            setFeedback("This food does not have a usable serving.");
            return;
        }

        setSelectedFood(food);
        setSelectedOption(option);
        setQuantityInput(formatNumber(option.quantity));
        setFeedback("");
    };

    const closeServingSelector = () => {
        setSelectedFood(null);
        setSelectedOption(null);
        setQuantityInput("");
    };

    const addIngredient = () => {
        const quantity = Number(quantityInput);
        if (
            !selectedFood
            || !selectedOption
            || !Number.isFinite(quantity)
            || quantity <= 0
        ) {
            setFeedback("Enter a valid ingredient amount.");
            return;
        }

        setItems((current) => [
            ...current,
            {
                key: `${selectedFood.id}-${Date.now()}-${current.length}`,
                food: selectedFood,
                option: selectedOption,
                quantity,
            },
        ]);
        closeServingSelector();
        setSearchValue("");
        setDebouncedSearchValue("");
    };

    const saveRecipe = async () => {
        const normalizedName = name.trim();
        if (!normalizedName) {
            setFeedback("Enter a recipe name.");
            return;
        }
        if (items.length === 0) {
            setFeedback("Add at least one ingredient.");
            return;
        }

        setFeedback("");
        let recipeId = savedRecipeId;
        try {
            if (!recipeId) {
                const created = await createRecipeMutation.mutateAsync({
                    name: normalizedName,
                    ...(description.trim() ? { description: description.trim() } : {}),
                    items: items.map((item) => ({
                        food: {
                            id: item.food.id,
                            source: item.food.source,
                        },
                        quantity: item.quantity,
                        unit: item.option.unit,
                        ...(item.option.id ? { servingOptionId: item.option.id } : {}),
                    })),
                });
                recipeId = created.meal.id;
                setSavedRecipeId(recipeId);
            }
        } catch (error) {
            setFeedback(getErrorMessage(error));
            return;
        }

        try {
            await logRecipeMutation.mutateAsync({
                mealId: recipeId,
                mealType,
                diaryDate,
            });
            runAfterKeyboardDismiss(() => navigation.pop(2));
        } catch {
            setFeedback("Recipe was saved, but could not be added. Tap below to retry.");
        }
    };

    const handleGoBack = () => {
        runAfterKeyboardDismiss(() => navigation.goBack());
    };

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle={getStatusBarStyle()} backgroundColor={colors.background} />
            <View style={styles.header}>
                <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                    style={styles.backButton}
                    onPress={handleGoBack}
                >
                    <ArrowLeft color={colors.text} size={19} />
                </TouchableOpacity>
                <View style={styles.headerCopy}>
                    <Text style={styles.eyebrow}>My Recipes</Text>
                    <Text style={styles.title}>Create Recipe</Text>
                </View>
            </View>

            <KeyboardAvoidingView
                style={styles.flex}
                behavior={Platform.OS === "ios" ? "padding" : undefined}
            >
                <ScrollView
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.content}
                >
                    <View style={styles.card}>
                        <Text style={styles.sectionTitle}>Recipe details</Text>
                        <Text style={styles.label}>Recipe name</Text>
                        <TextInput
                            autoFocus
                            value={name}
                            onChangeText={setName}
                            placeholder="Oats with banana"
                            placeholderTextColor={colors.textMuted}
                            style={styles.input}
                        />
                        <Text style={styles.label}>Description (optional)</Text>
                        <TextInput
                            value={description}
                            onChangeText={setDescription}
                            placeholder="My usual breakfast"
                            placeholderTextColor={colors.textMuted}
                            style={[styles.input, styles.multilineInput]}
                            multiline
                        />
                    </View>

                    <View style={styles.card}>
                        <Text style={styles.sectionTitle}>Ingredients</Text>
                        <View style={styles.searchBox}>
                            <Search color={colors.textMuted} size={18} />
                            <TextInput
                                value={searchValue}
                                onChangeText={(value) => {
                                    setSearchValue(value);
                                    setFeedback("");
                                }}
                                placeholder="Search foods to add"
                                placeholderTextColor={colors.textMuted}
                                style={styles.searchInput}
                            />
                            {searchQuery.isFetching ? (
                                <ActivityIndicator size="small" color={colors.accent} />
                            ) : null}
                        </View>

                        {debouncedSearchValue.length >= 2 ? (
                            <View style={styles.searchResults}>
                                {searchResults.length === 0 && !searchQuery.isFetching ? (
                                    <Text style={styles.emptyText}>No foods found.</Text>
                                ) : searchResults.slice(0, 8).map((food) => (
                                    <TouchableOpacity
                                        key={`${food.source}-${food.id}`}
                                        style={styles.searchResult}
                                        onPress={() => openServingSelector(food)}
                                    >
                                        <View style={styles.foodIcon}>
                                            <Utensils color={colors.accent} size={16} />
                                        </View>
                                        <View style={styles.foodCopy}>
                                            <View style={styles.foodNameRow}>
                                                <Text style={styles.foodName} numberOfLines={1}>
                                                    {food.name}
                                                </Text>
                                                {food.isVerified ? (
                                                    <CheckCircle
                                                        color={colors.accent}
                                                        size={14}
                                                    />
                                                ) : null}
                                            </View>
                                            <Text style={styles.foodMeta}>
                                                {formatCalories(food.calories)} kcal per{" "}
                                                {food.servingLabel}
                                            </Text>
                                            {getCreatorLabel(food) ? (
                                                <Text style={styles.foodCreator} numberOfLines={1}>
                                                    {getCreatorLabel(food)}
                                                </Text>
                                            ) : null}
                                        </View>
                                        <Plus color={colors.accent} size={18} />
                                    </TouchableOpacity>
                                ))}
                            </View>
                        ) : null}

                        {items.length === 0 ? (
                            <View style={styles.emptyIngredients}>
                                <Text style={styles.emptyTitle}>No ingredients yet</Text>
                                <Text style={styles.emptyText}>
                                    Search above and choose a serving for each ingredient.
                                </Text>
                            </View>
                        ) : (
                            <View style={styles.itemList}>
                                {items.map((item) => (
                                    <View key={item.key} style={styles.itemRow}>
                                        <View style={styles.foodCopy}>
                                            <Text style={styles.foodName}>{item.food.name}</Text>
                                            <Text style={styles.foodMeta}>
                                                {formatNumber(item.quantity)} {item.option.unit}
                                                {" / "}
                                                {formatCalories(
                                                    item.option.calories
                                                    * item.quantity
                                                    / item.option.quantity
                                                )} kcal
                                            </Text>
                                            {getCreatorLabel(item.food) ? (
                                                <Text style={styles.foodCreator} numberOfLines={1}>
                                                    {getCreatorLabel(item.food)}
                                                </Text>
                                            ) : null}
                                        </View>
                                        <TouchableOpacity
                                            accessibilityRole="button"
                                            accessibilityLabel={`Remove ${item.food.name}`}
                                            style={styles.removeButton}
                                            onPress={() => setItems((current) => (
                                                current.filter((entry) => entry.key !== item.key)
                                            ))}
                                        >
                                            <Trash2 color={colors.textMuted} size={16} />
                                        </TouchableOpacity>
                                    </View>
                                ))}
                            </View>
                        )}
                    </View>

                    <View style={styles.summaryCard}>
                        <View>
                            <Text style={styles.summaryLabel}>Recipe total</Text>
                            <Text style={styles.summaryCalories}>
                                {formatCalories(totalCalories)} kcal
                            </Text>
                        </View>
                        <Text style={styles.summaryIngredientCount}>
                            {items.length} ingredient{items.length === 1 ? "" : "s"}
                        </Text>
                    </View>

                    {feedback ? <Text style={styles.errorText}>{feedback}</Text> : null}

                    <TouchableOpacity
                        style={[styles.saveButton, isSaving && styles.disabled]}
                        disabled={isSaving}
                        onPress={() => void saveRecipe()}
                    >
                        {isSaving ? (
                            <ActivityIndicator color={colors.onAccent} />
                        ) : (
                            <>
                                <Save color={colors.onAccent} size={18} />
                                <Text style={styles.saveButtonText}>
                                    {savedRecipeId ? "Retry Add to Diary" : "Save Recipe & Add"}
                                </Text>
                            </>
                        )}
                    </TouchableOpacity>
                </ScrollView>
            </KeyboardAvoidingView>

            <Modal
                visible={selectedFood !== null}
                transparent
                animationType="slide"
                onRequestClose={closeServingSelector}
            >
                <KeyboardAvoidingView
                    style={styles.modalBackdrop}
                    behavior={Platform.OS === "ios" ? "padding" : undefined}
                >
                    <View style={styles.modalCard}>
                        <View style={styles.modalHeader}>
                            <View style={styles.foodCopy}>
                                <Text style={styles.eyebrow}>Ingredient serving</Text>
                                <Text style={styles.modalTitle}>{selectedFood?.name}</Text>
                            </View>
                            <TouchableOpacity
                                style={styles.closeButton}
                                onPress={closeServingSelector}
                            >
                                <X color={colors.textSecondary} size={19} />
                            </TouchableOpacity>
                        </View>

                        <Text style={styles.label}>Amount</Text>
                        <TextInput
                            value={quantityInput}
                            onChangeText={(value) => setQuantityInput(value.replace(/[^0-9.]/g, ""))}
                            keyboardType="decimal-pad"
                            placeholder="1"
                            placeholderTextColor={colors.textMuted}
                            style={styles.input}
                        />

                        <Text style={styles.label}>Serving</Text>
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={styles.chipRow}
                        >
                            {(selectedFood?.servingOptions ?? []).map((option) => {
                                const isSelected = selectedOption?.id === option.id;
                                return (
                                    <TouchableOpacity
                                        key={option.id}
                                        style={[
                                            styles.chip,
                                            isSelected && styles.chipSelected,
                                        ]}
                                        onPress={() => {
                                            setSelectedOption(option);
                                            setQuantityInput(formatNumber(option.quantity));
                                        }}
                                    >
                                        <Text style={[
                                            styles.chipText,
                                            isSelected && styles.chipTextSelected,
                                        ]}>
                                            {option.label}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </ScrollView>

                        <TouchableOpacity
                            style={styles.addIngredientButton}
                            onPress={addIngredient}
                        >
                            <Plus color={colors.onAccent} size={18} />
                            <Text style={styles.addIngredientText}>Add Ingredient</Text>
                        </TouchableOpacity>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
        </SafeAreaView>
    );
}

const styles = createThemedStyles((colors) => ({
    container: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.lg },
    flex: { flex: 1 },
    header: { paddingVertical: 8, flexDirection: "row", alignItems: "center", gap: spacing.md },
    backButton: {
        width: 38, height: 38, borderRadius: radii.small, alignItems: "center",
        justifyContent: "center", backgroundColor: colors.card, borderWidth: 1,
        borderColor: colors.border,
    },
    headerCopy: { flex: 1 },
    eyebrow: { ...type.label, color: colors.accent, fontSize: 10 },
    title: { color: colors.text, fontFamily: fonts.heading, fontSize: 21 },
    content: { paddingTop: spacing.sm, paddingBottom: 80, gap: spacing.md },
    card: {
        borderRadius: radii.large, borderWidth: 1, borderColor: colors.border,
        padding: spacing.lg, backgroundColor: colors.card,
    },
    sectionTitle: { color: colors.text, fontFamily: fonts.heading, fontSize: 16 },
    label: {
        marginTop: spacing.md, marginBottom: 6, color: colors.textTertiary,
        fontFamily: fonts.labelStrong, fontSize: 11,
    },
    input: {
        minHeight: 47, borderRadius: radii.input, borderWidth: 1,
        borderColor: colors.border, paddingHorizontal: spacing.md,
        color: colors.text, backgroundColor: colors.surface, fontFamily: fonts.body,
    },
    multilineInput: { minHeight: 76, paddingTop: spacing.md, textAlignVertical: "top" },
    searchBox: {
        marginTop: spacing.md, minHeight: 48, borderRadius: radii.input,
        borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md,
        flexDirection: "row", alignItems: "center", gap: spacing.sm,
        backgroundColor: colors.surface,
    },
    searchInput: { flex: 1, color: colors.text, fontFamily: fonts.body },
    searchResults: {
        marginTop: spacing.sm, borderRadius: radii.card, borderWidth: 1,
        borderColor: colors.border, overflow: "hidden",
    },
    searchResult: {
        minHeight: 58, padding: spacing.sm, flexDirection: "row",
        alignItems: "center", gap: spacing.sm, borderBottomWidth: 1,
        borderBottomColor: colors.border, backgroundColor: colors.surface,
    },
    foodIcon: {
        width: 34, height: 34, borderRadius: 11, alignItems: "center",
        justifyContent: "center", backgroundColor: colors.accentSoft,
    },
    foodCopy: { flex: 1 },
    foodNameRow: { flexDirection: "row", alignItems: "center", gap: 5 },
    foodName: {
        flexShrink: 1, color: colors.text, fontFamily: fonts.bodyStrong, fontSize: 12,
    },
    foodMeta: { marginTop: 2, color: colors.textMuted, fontFamily: fonts.body, fontSize: 10 },
    foodCreator: { marginTop: 2, color: colors.textTertiary, fontFamily: fonts.body, fontSize: 10 },
    emptyIngredients: {
        marginTop: spacing.md, minHeight: 90, borderRadius: radii.card,
        borderWidth: 1, borderStyle: "dashed", borderColor: colors.borderStrong,
        alignItems: "center", justifyContent: "center", padding: spacing.md,
    },
    emptyTitle: { color: colors.textSecondary, fontFamily: fonts.labelStrong, fontSize: 12 },
    emptyText: {
        marginTop: 4, color: colors.textMuted, fontFamily: fonts.body,
        fontSize: 10, textAlign: "center",
    },
    itemList: { marginTop: spacing.md, gap: spacing.sm },
    itemRow: {
        minHeight: 56, borderRadius: radii.card, padding: spacing.md,
        flexDirection: "row", alignItems: "center", gap: spacing.sm,
        backgroundColor: colors.surface,
    },
    removeButton: {
        width: 34, height: 34, borderRadius: 11, alignItems: "center",
        justifyContent: "center", backgroundColor: colors.elevated,
    },
    summaryCard: {
        borderRadius: radii.large, borderWidth: 1, borderColor: colors.accentBorder,
        padding: spacing.lg, flexDirection: "row", alignItems: "center",
        justifyContent: "space-between", backgroundColor: colors.accentSoft,
    },
    summaryLabel: { color: colors.textTertiary, fontFamily: fonts.body, fontSize: 11 },
    summaryCalories: {
        marginTop: 2, color: colors.accent, fontFamily: fonts.heading, fontSize: 20,
    },
    summaryIngredientCount: {
        color: colors.textSecondary, fontFamily: fonts.labelStrong, fontSize: 11,
    },
    errorText: { color: colors.danger, fontFamily: fonts.body, fontSize: 12 },
    saveButton: {
        minHeight: 52, borderRadius: radii.button, flexDirection: "row",
        alignItems: "center", justifyContent: "center", gap: spacing.sm,
        backgroundColor: colors.accent,
    },
    saveButtonText: {
        color: colors.onAccent, fontFamily: fonts.button, fontSize: 13, fontWeight: "700",
    },
    disabled: { opacity: 0.65 },
    modalBackdrop: {
        flex: 1, justifyContent: "center", padding: spacing.lg,
        backgroundColor: colors.overlay,
    },
    modalCard: {
        borderRadius: radii.large, borderWidth: 1, borderColor: colors.border,
        padding: spacing.lg, backgroundColor: colors.card,
    },
    modalHeader: {
        flexDirection: "row", alignItems: "flex-start", gap: spacing.md,
    },
    modalTitle: {
        marginTop: 4, color: colors.text, fontFamily: fonts.heading, fontSize: 18,
    },
    closeButton: {
        width: 36, height: 36, borderRadius: 10, alignItems: "center",
        justifyContent: "center", backgroundColor: colors.elevated,
    },
    chipRow: { gap: spacing.sm, paddingRight: spacing.sm },
    chip: {
        borderRadius: radii.pill, borderWidth: 1, borderColor: colors.border,
        paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
        backgroundColor: colors.surface,
    },
    chipSelected: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
    chipText: { color: colors.textTertiary, fontFamily: fonts.labelStrong, fontSize: 11 },
    chipTextSelected: { color: colors.accent },
    addIngredientButton: {
        marginTop: spacing.lg, minHeight: 46, borderRadius: radii.button,
        flexDirection: "row", alignItems: "center", justifyContent: "center",
        gap: spacing.sm, backgroundColor: colors.accent,
    },
    addIngredientText: {
        color: colors.onAccent, fontFamily: fonts.button, fontSize: 12, fontWeight: "700",
    },
}));
