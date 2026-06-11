import React, { useState } from "react";
import {
    ActivityIndicator,
    KeyboardAvoidingView,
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
import { ArrowLeft, Save } from "lucide-react-native";

import {
    FoodDiaryCategory,
    FoodDiaryServingUnit,
} from "../../api/foodDiary";
import {
    useAddSelectedFoodDiaryMealMutation,
    useCreateCustomFoodDiaryFoodMutation,
} from "../../hooks/mutations/useFoodDiaryMutation";
import { RootStackParamList } from "../../types/types";
import { colors, fonts, radii, spacing, type } from "../../styling/theme";

type Props = NativeStackScreenProps<RootStackParamList, "CreateFoodScreen">;

const UNITS: FoodDiaryServingUnit[] = [
    "g", "kg", "oz", "lb", "ml", "l", "fl_oz", "cup",
    "tbsp", "tsp", "piece", "slice", "serving", "scoop", "packet",
];

const CATEGORIES: Array<{ value: FoodDiaryCategory; label: string }> = [
    { value: "other", label: "Other" },
    { value: "fruits", label: "Fruit" },
    { value: "vegetables", label: "Vegetable" },
    { value: "meat", label: "Meat" },
    { value: "dairy", label: "Dairy" },
    { value: "grains", label: "Grains" },
    { value: "beverages", label: "Drink" },
    { value: "snacks", label: "Snack" },
    { value: "sweets", label: "Sweet" },
    { value: "fast_food", label: "Fast food" },
];

const MASS_FACTORS: Partial<Record<FoodDiaryServingUnit, number>> = {
    g: 1,
    kg: 1000,
    oz: 28.349523125,
    lb: 453.59237,
};

const parsePositive = (value: string) => {
    const numberValue = Number(value);
    return Number.isFinite(numberValue) && numberValue > 0 ? numberValue : null;
};

const parseNonNegative = (value: string) => {
    const numberValue = Number(value);
    return Number.isFinite(numberValue) && numberValue >= 0 ? numberValue : null;
};

const getErrorMessage = (error: unknown) => {
    if (axios.isAxiosError<{ message?: string }>(error)) {
        return error.response?.data?.message ?? "Could not create this food.";
    }

    return "Could not create this food.";
};

export default function CreateFoodScreen({ navigation, route }: Props) {
    const { mealType, diaryDate } = route.params;
    const [name, setName] = useState("");
    const [brandname, setBrandname] = useState("");
    const [category, setCategory] = useState<FoodDiaryCategory>("other");
    const [servingSize, setServingSize] = useState("100");
    const [servingUnit, setServingUnit] = useState<FoodDiaryServingUnit>("g");
    const [servingLabel, setServingLabel] = useState("100 g");
    const [gramWeight, setGramWeight] = useState("100");
    const [calories, setCalories] = useState("");
    const [protein, setProtein] = useState("0");
    const [carbs, setCarbs] = useState("0");
    const [fat, setFat] = useState("0");
    const [fiber, setFiber] = useState("");
    const [visibility, setVisibility] = useState<"private" | "public">("private");
    const [feedback, setFeedback] = useState("");
    const [savedFood, setSavedFood] = useState<{
        id: string;
        optionId: string;
        quantity: number;
        unit: FoodDiaryServingUnit;
    } | null>(null);
    const createFoodMutation = useCreateCustomFoodDiaryFoodMutation();
    const addFoodMutation = useAddSelectedFoodDiaryMealMutation(diaryDate);
    const isSaving = createFoodMutation.isPending || addFoodMutation.isPending;

    const handleUnitChange = (unit: FoodDiaryServingUnit) => {
        const nextSize = MASS_FACTORS[unit] === undefined ? "1" : unit === "g" ? "100" : "1";
        const nextGramWeight = MASS_FACTORS[unit] === undefined
            ? ""
            : String(Number(nextSize) * MASS_FACTORS[unit]!);

        setServingUnit(unit);
        setServingSize(nextSize);
        setGramWeight(nextGramWeight);
        setServingLabel(`${nextSize} ${unit}`);
        setFeedback("");
    };

    const handleSave = async () => {
        const normalizedName = name.trim();
        const parsedServingSize = parsePositive(servingSize);
        const parsedCalories = parseNonNegative(calories);
        const parsedProtein = parseNonNegative(protein);
        const parsedCarbs = parseNonNegative(carbs);
        const parsedFat = parseNonNegative(fat);
        const parsedFiber = fiber.trim() ? parseNonNegative(fiber) : undefined;
        const massFactor = MASS_FACTORS[servingUnit];
        const parsedGramWeight = massFactor === undefined
            ? parsePositive(gramWeight)
            : parsedServingSize === null
                ? null
                : parsedServingSize * massFactor;

        if (!normalizedName) {
            setFeedback("Enter a food name.");
            return;
        }
        if (
            parsedServingSize === null
            || parsedGramWeight === null
            || parsedCalories === null
            || parsedProtein === null
            || parsedCarbs === null
            || parsedFat === null
            || parsedFiber === null
        ) {
            setFeedback("Enter valid serving and nutrition values.");
            return;
        }

        setFeedback("");
        let foodToAdd = savedFood;
        try {
            if (!foodToAdd) {
                const created = await createFoodMutation.mutateAsync({
                    name: normalizedName,
                    ...(brandname.trim() ? { brandname: brandname.trim() } : {}),
                    foodCategory: category,
                    visibility,
                    servingSize: parsedServingSize,
                    servingUnit,
                    servingOptions: [{
                        label: servingLabel.trim() || `${parsedServingSize} ${servingUnit}`,
                        quantity: parsedServingSize,
                        unit: servingUnit,
                        gramWeight: parsedGramWeight,
                        isDefault: true,
                    }],
                    nutrients: {
                        macro: {
                            calories: parsedCalories,
                            protein: parsedProtein,
                            carbs: parsedCarbs,
                            fat: parsedFat,
                            ...(parsedFiber === undefined ? {} : { fiber: parsedFiber }),
                        },
                        micro: {},
                    },
                });
                const defaultOption = created.servingOptions.find((option) => option.isDefault)
                    ?? created.servingOptions[0];

                if (!defaultOption) {
                    throw new Error("Created food has no serving option");
                }

                foodToAdd = {
                    id: created.food.id,
                    optionId: defaultOption.id,
                    quantity: defaultOption.quantity,
                    unit: defaultOption.unit,
                };
                setSavedFood(foodToAdd);
            }
        } catch (error) {
            setFeedback(getErrorMessage(error));
            return;
        }

        try {
            await addFoodMutation.mutateAsync({
                food: {
                    id: foodToAdd.id,
                    source: "food_storage",
                },
                quantity: foodToAdd.quantity,
                servingUnit: foodToAdd.unit,
                servingOptionId: foodToAdd.optionId,
                mealType,
                diaryDate,
            });
            navigation.pop(2);
        } catch {
            setFeedback("Food was saved, but could not be added. Tap below to retry.");
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.background} />
            <View style={styles.header}>
                <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                    style={styles.backButton}
                    onPress={() => navigation.goBack()}
                >
                    <ArrowLeft color={colors.text} size={19} />
                </TouchableOpacity>
                <View style={styles.headerCopy}>
                    <Text style={styles.eyebrow}>My Foods</Text>
                    <Text style={styles.title}>Create Food</Text>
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
                        <Text style={styles.sectionTitle}>Food details</Text>
                        <Text style={styles.label}>Food name</Text>
                        <TextInput
                            autoFocus
                            value={name}
                            onChangeText={setName}
                            placeholder="Homemade granola"
                            placeholderTextColor={colors.textMuted}
                            style={styles.input}
                        />
                        <Text style={styles.label}>Brand or source (optional)</Text>
                        <TextInput
                            value={brandname}
                            onChangeText={setBrandname}
                            placeholder="Homemade"
                            placeholderTextColor={colors.textMuted}
                            style={styles.input}
                        />

                        <Text style={styles.label}>Category</Text>
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={styles.chipRow}
                        >
                            {CATEGORIES.map((item) => (
                                <TouchableOpacity
                                    key={item.value}
                                    style={[
                                        styles.chip,
                                        category === item.value && styles.chipSelected,
                                    ]}
                                    onPress={() => setCategory(item.value)}
                                >
                                    <Text style={[
                                        styles.chipText,
                                        category === item.value && styles.chipTextSelected,
                                    ]}>
                                        {item.label}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </ScrollView>
                    </View>

                    <View style={styles.card}>
                        <Text style={styles.sectionTitle}>Serving</Text>
                        <Text style={styles.label}>Unit</Text>
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={styles.chipRow}
                        >
                            {UNITS.map((unit) => (
                                <TouchableOpacity
                                    key={unit}
                                    style={[
                                        styles.chip,
                                        servingUnit === unit && styles.chipSelected,
                                    ]}
                                    onPress={() => handleUnitChange(unit)}
                                >
                                    <Text style={[
                                        styles.chipText,
                                        servingUnit === unit && styles.chipTextSelected,
                                    ]}>
                                        {unit}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </ScrollView>

                        <View style={styles.twoColumns}>
                            <View style={styles.column}>
                                <Text style={styles.label}>Amount</Text>
                                <TextInput
                                    value={servingSize}
                                    onChangeText={setServingSize}
                                    keyboardType="decimal-pad"
                                    placeholder="1"
                                    placeholderTextColor={colors.textMuted}
                                    style={styles.input}
                                />
                            </View>
                            <View style={styles.column}>
                                <Text style={styles.label}>Serving label</Text>
                                <TextInput
                                    value={servingLabel}
                                    onChangeText={setServingLabel}
                                    placeholder="1 slice"
                                    placeholderTextColor={colors.textMuted}
                                    style={styles.input}
                                />
                            </View>
                        </View>

                        {MASS_FACTORS[servingUnit] === undefined ? (
                            <>
                                <Text style={styles.label}>Gram weight for this serving</Text>
                                <TextInput
                                    value={gramWeight}
                                    onChangeText={setGramWeight}
                                    keyboardType="decimal-pad"
                                    placeholder="28"
                                    placeholderTextColor={colors.textMuted}
                                    style={styles.input}
                                />
                                <Text style={styles.helper}>
                                    Example: one slice weighing 28 grams.
                                </Text>
                            </>
                        ) : null}
                    </View>

                    <View style={styles.card}>
                        <Text style={styles.sectionTitle}>Nutrition per serving</Text>
                        <Text style={styles.label}>Calories</Text>
                        <TextInput
                            value={calories}
                            onChangeText={setCalories}
                            keyboardType="decimal-pad"
                            placeholder="250"
                            placeholderTextColor={colors.textMuted}
                            style={styles.input}
                        />
                        <View style={styles.twoColumns}>
                            <View style={styles.column}>
                                <Text style={styles.label}>Protein (g)</Text>
                                <TextInput
                                    value={protein}
                                    onChangeText={setProtein}
                                    keyboardType="decimal-pad"
                                    style={styles.input}
                                />
                            </View>
                            <View style={styles.column}>
                                <Text style={styles.label}>Carbs (g)</Text>
                                <TextInput
                                    value={carbs}
                                    onChangeText={setCarbs}
                                    keyboardType="decimal-pad"
                                    style={styles.input}
                                />
                            </View>
                        </View>
                        <View style={styles.twoColumns}>
                            <View style={styles.column}>
                                <Text style={styles.label}>Fat (g)</Text>
                                <TextInput
                                    value={fat}
                                    onChangeText={setFat}
                                    keyboardType="decimal-pad"
                                    style={styles.input}
                                />
                            </View>
                            <View style={styles.column}>
                                <Text style={styles.label}>Fiber (g, optional)</Text>
                                <TextInput
                                    value={fiber}
                                    onChangeText={setFiber}
                                    keyboardType="decimal-pad"
                                    placeholder="0"
                                    placeholderTextColor={colors.textMuted}
                                    style={styles.input}
                                />
                            </View>
                        </View>
                    </View>

                    <View style={styles.card}>
                        <Text style={styles.sectionTitle}>Visibility</Text>
                        <View style={styles.visibilityRow}>
                            {(["private", "public"] as const).map((value) => (
                                <TouchableOpacity
                                    key={value}
                                    style={[
                                        styles.visibilityButton,
                                        visibility === value && styles.visibilityButtonSelected,
                                    ]}
                                    onPress={() => setVisibility(value)}
                                >
                                    <Text style={[
                                        styles.visibilityText,
                                        visibility === value && styles.visibilityTextSelected,
                                    ]}>
                                        {value === "private" ? "Only me" : "Submit to community"}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                        <Text style={styles.helper}>
                            Community foods are reviewed by an admin before receiving a verified tick.
                        </Text>
                    </View>

                    {feedback ? <Text style={styles.errorText}>{feedback}</Text> : null}

                    <TouchableOpacity
                        style={[styles.saveButton, isSaving && styles.disabled]}
                        disabled={isSaving}
                        onPress={() => void handleSave()}
                    >
                        {isSaving ? (
                            <ActivityIndicator color={colors.background} />
                        ) : (
                            <>
                                <Save color={colors.background} size={18} />
                                <Text style={styles.saveButtonText}>
                                    {savedFood ? "Retry Add to Diary" : "Save & Add"}
                                </Text>
                            </>
                        )}
                    </TouchableOpacity>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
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
    chipRow: { gap: spacing.sm, paddingRight: spacing.sm },
    chip: {
        borderRadius: radii.pill, borderWidth: 1, borderColor: colors.border,
        paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
        backgroundColor: colors.surface,
    },
    chipSelected: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
    chipText: { color: colors.textTertiary, fontFamily: fonts.labelStrong, fontSize: 11 },
    chipTextSelected: { color: colors.accent },
    twoColumns: { flexDirection: "row", gap: spacing.sm },
    column: { flex: 1 },
    helper: {
        marginTop: spacing.sm, color: colors.textMuted, fontFamily: fonts.body,
        fontSize: 10, lineHeight: 15,
    },
    visibilityRow: { marginTop: spacing.md, flexDirection: "row", gap: spacing.sm },
    visibilityButton: {
        flex: 1, minHeight: 44, borderRadius: radii.button, borderWidth: 1,
        borderColor: colors.border, alignItems: "center", justifyContent: "center",
        backgroundColor: colors.surface,
    },
    visibilityButtonSelected: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
    visibilityText: { color: colors.textTertiary, fontFamily: fonts.labelStrong, fontSize: 11 },
    visibilityTextSelected: { color: colors.accent },
    errorText: { color: colors.danger, fontFamily: fonts.body, fontSize: 12 },
    saveButton: {
        minHeight: 52, borderRadius: radii.button, flexDirection: "row",
        alignItems: "center", justifyContent: "center", gap: spacing.sm,
        backgroundColor: colors.accent,
    },
    saveButtonText: {
        color: colors.background, fontFamily: fonts.button, fontSize: 13, fontWeight: "700",
    },
    disabled: { opacity: 0.65 },
});
