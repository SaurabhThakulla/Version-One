import { createThemedStyles } from "../../styling/theme";
import React, { useState } from "react";
import {
    ActivityIndicator,
    Keyboard,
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
    FoodDiaryNutrients,
    FoodDiaryServingUnit,
} from "../../api/foodDiary";
import FoodDiaryOptionPicker, {
    FoodDiaryPickerOption,
} from "../../components/foodDiary/FoodDiaryOptionPicker";
import {
    useAddSelectedFoodDiaryMealMutation,
    useCreateCustomFoodDiaryFoodMutation,
} from "../../hooks/mutations/useFoodDiaryMutation";
import { RootStackParamList } from "../../types/types";
import { colors, fonts, getStatusBarStyle, radii, spacing, type } from "../../styling/theme";

type Props = NativeStackScreenProps<RootStackParamList, "CreateFoodScreen">;

type MicronutrientKey = keyof FoodDiaryNutrients["micro"];
type ServingPresetValue =
    | "100_g"
    | "1_g"
    | "1_kg"
    | "1_oz"
    | "1_lb"
    | "100_ml"
    | "1_cup"
    | "1_tbsp"
    | "1_tsp"
    | "1_piece"
    | "1_slice"
    | "1_serving"
    | "custom";

const UNIT_OPTIONS: Array<FoodDiaryPickerOption<FoodDiaryServingUnit>> = [
    { value: "g", label: "Grams (g)" },
    { value: "kg", label: "Kilograms (kg)" },
    { value: "oz", label: "Ounces (oz)" },
    { value: "lb", label: "Pounds (lb)" },
    { value: "ml", label: "Milliliters (ml)" },
    { value: "l", label: "Liters (l)" },
    { value: "fl_oz", label: "Fluid ounces (fl oz)" },
    { value: "cup", label: "Cups" },
    { value: "tbsp", label: "Tablespoons" },
    { value: "tsp", label: "Teaspoons" },
    { value: "piece", label: "Pieces" },
    { value: "slice", label: "Slices" },
    { value: "serving", label: "Servings" },
    { value: "scoop", label: "Scoops" },
    { value: "packet", label: "Packets" },
];

const CATEGORY_OPTIONS: Array<FoodDiaryPickerOption<FoodDiaryCategory>> = [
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

const SERVING_PRESETS: Array<{
    value: ServingPresetValue;
    label: string;
    servingSize: string;
    servingUnit: FoodDiaryServingUnit;
    gramWeight: string;
}> = [
    { value: "100_g", label: "100 g", servingSize: "100", servingUnit: "g", gramWeight: "100" },
    { value: "1_g", label: "1 g", servingSize: "1", servingUnit: "g", gramWeight: "1" },
    { value: "1_kg", label: "1 kg", servingSize: "1", servingUnit: "kg", gramWeight: "1000" },
    { value: "1_oz", label: "1 oz", servingSize: "1", servingUnit: "oz", gramWeight: "28.349523125" },
    { value: "1_lb", label: "1 lb", servingSize: "1", servingUnit: "lb", gramWeight: "453.59237" },
    { value: "100_ml", label: "100 ml", servingSize: "100", servingUnit: "ml", gramWeight: "100" },
    { value: "1_cup", label: "1 cup", servingSize: "1", servingUnit: "cup", gramWeight: "240" },
    { value: "1_tbsp", label: "1 tbsp", servingSize: "1", servingUnit: "tbsp", gramWeight: "15" },
    { value: "1_tsp", label: "1 tsp", servingSize: "1", servingUnit: "tsp", gramWeight: "5" },
    { value: "1_piece", label: "1 piece", servingSize: "1", servingUnit: "piece", gramWeight: "50" },
    { value: "1_slice", label: "1 slice", servingSize: "1", servingUnit: "slice", gramWeight: "28" },
    { value: "1_serving", label: "1 serving", servingSize: "1", servingUnit: "serving", gramWeight: "100" },
    { value: "custom", label: "Custom", servingSize: "1", servingUnit: "serving", gramWeight: "" },
];

const SERVING_PRESET_OPTIONS: Array<FoodDiaryPickerOption<ServingPresetValue>> = SERVING_PRESETS.map(
    ({ value, label }) => ({ value, label })
);

const MICRONUTRIENT_FIELDS: Array<{
    key: MicronutrientKey;
    label: string;
    placeholder: string;
}> = [
    { key: "sodium", label: "Sodium (mg)", placeholder: "Optional" },
    { key: "potassium", label: "Potassium", placeholder: "Optional" },
    { key: "calcium", label: "Calcium", placeholder: "Optional" },
    { key: "iron", label: "Iron", placeholder: "Optional" },
    { key: "vitaminA", label: "Vitamin A", placeholder: "Optional" },
    { key: "vitaminC", label: "Vitamin C", placeholder: "Optional" },
    { key: "vitaminD", label: "Vitamin D", placeholder: "Optional" },
    { key: "vitaminB12", label: "Vitamin B12", placeholder: "Optional" },
    { key: "cholesterol", label: "Cholesterol (mg)", placeholder: "Optional" },
];

const EMPTY_MICRONUTRIENTS: Record<MicronutrientKey, string> = {
    sodium: "",
    potassium: "",
    calcium: "",
    iron: "",
    vitaminA: "",
    vitaminC: "",
    vitaminD: "",
    vitaminB12: "",
    cholesterol: "",
};

const MASS_FACTORS: Partial<Record<FoodDiaryServingUnit, number>> = {
    g: 1,
    kg: 1000,
    oz: 28.349523125,
    lb: 453.59237,
};

const getServingLabel = (size: string, unit: FoodDiaryServingUnit) => `${size || "1"} ${unit}`;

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
    const { mealType, diaryDate, barcode: scannedBarcode } = route.params;
    const [name, setName] = useState("");
    const [brandname, setBrandname] = useState("");
    const [barcode, setBarcode] = useState(scannedBarcode ?? "");
    const [category, setCategory] = useState<FoodDiaryCategory>("other");
    const [servingPreset, setServingPreset] = useState<ServingPresetValue>("100_g");
    const [servingSize, setServingSize] = useState("100");
    const [servingUnit, setServingUnit] = useState<FoodDiaryServingUnit>("g");
    const [servingLabel, setServingLabel] = useState("100 g");
    const [gramWeight, setGramWeight] = useState("100");
    const [calories, setCalories] = useState("");
    const [protein, setProtein] = useState("0");
    const [carbs, setCarbs] = useState("0");
    const [fat, setFat] = useState("0");
    const [fiber, setFiber] = useState("");
    const [sugar, setSugar] = useState("");
    const [saturatedFat, setSaturatedFat] = useState("");
    const [transFat, setTransFat] = useState("");
    const [micronutrients, setMicronutrients] =
        useState<Record<MicronutrientKey, string>>(EMPTY_MICRONUTRIENTS);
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

    const runAfterKeyboardDismiss = (navigate: () => void) => {
        Keyboard.dismiss();
        requestAnimationFrame(navigate);
    };

    const handleGoBack = () => {
        runAfterKeyboardDismiss(() => navigation.goBack());
    };

    const returnToDiary = () => {
        runAfterKeyboardDismiss(() => navigation.pop(2));
    };

    const handleUnitChange = (unit: FoodDiaryServingUnit) => {
        const nextSize = MASS_FACTORS[unit] === undefined ? "1" : unit === "g" ? "100" : "1";
        const nextGramWeight = MASS_FACTORS[unit] === undefined
            ? ""
            : String(Number(nextSize) * MASS_FACTORS[unit]!);

        setServingPreset("custom");
        setServingUnit(unit);
        setServingSize(nextSize);
        setGramWeight(nextGramWeight);
        setServingLabel(getServingLabel(nextSize, unit));
        setFeedback("");
    };

    const handleServingPresetChange = (presetValue: ServingPresetValue) => {
        const preset = SERVING_PRESETS.find((item) => item.value === presetValue);
        if (!preset) {
            return;
        }

        setServingPreset(presetValue);
        setServingSize(preset.servingSize);
        setServingUnit(preset.servingUnit);
        setServingLabel(
            presetValue === "custom"
                ? getServingLabel(preset.servingSize, preset.servingUnit)
                : preset.label
        );
        setGramWeight(preset.gramWeight);
        setFeedback("");
    };

    const handleServingSizeChange = (value: string) => {
        const cleanedValue = value.replace(/[^0-9.]/g, "");
        const massFactor = MASS_FACTORS[servingUnit];

        setServingPreset("custom");
        setServingSize(cleanedValue);
        setServingLabel(getServingLabel(cleanedValue, servingUnit));
        if (massFactor !== undefined) {
            const parsedValue = Number(cleanedValue);
            setGramWeight(Number.isFinite(parsedValue) && parsedValue > 0
                ? String(parsedValue * massFactor)
                : "");
        }
        setFeedback("");
    };

    const handleGramWeightChange = (value: string) => {
        setServingPreset("custom");
        setGramWeight(value.replace(/[^0-9.]/g, ""));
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
        const parsedSugar = sugar.trim() ? parseNonNegative(sugar) : undefined;
        const parsedSaturatedFat = saturatedFat.trim() ? parseNonNegative(saturatedFat) : undefined;
        const parsedTransFat = transFat.trim() ? parseNonNegative(transFat) : undefined;
        const parsedMicronutrients: FoodDiaryNutrients["micro"] = {};
        let hasInvalidMicronutrient = false;

        MICRONUTRIENT_FIELDS.forEach((field) => {
            const input = micronutrients[field.key].trim();
            if (!input) {
                return;
            }

            const parsedValue = parseNonNegative(input);
            if (parsedValue === null) {
                hasInvalidMicronutrient = true;
                return;
            }

            parsedMicronutrients[field.key] = parsedValue;
        });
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
            || parsedSugar === null
            || parsedSaturatedFat === null
            || parsedTransFat === null
            || hasInvalidMicronutrient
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
                    ...(barcode.trim() ? { barcode: barcode.trim() } : {}),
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
                            ...(parsedSugar === undefined ? {} : { sugar: parsedSugar }),
                            ...(parsedSaturatedFat === undefined ? {} : { saturatedFat: parsedSaturatedFat }),
                            ...(parsedTransFat === undefined ? {} : { transFat: parsedTransFat }),
                        },
                        micro: parsedMicronutrients,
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
            returnToDiary();
        } catch {
            setFeedback("Food was saved, but could not be added. Tap below to retry.");
        }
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
                        <Text style={styles.label}>Barcode (optional)</Text>
                        <TextInput
                            value={barcode}
                            onChangeText={setBarcode}
                            placeholder="Scanned barcode"
                            placeholderTextColor={colors.textMuted}
                            keyboardType="number-pad"
                            style={styles.input}
                        />

                        <FoodDiaryOptionPicker
                            label="Category"
                            title="Choose a food category"
                            value={category}
                            options={CATEGORY_OPTIONS}
                            onChange={setCategory}
                        />
                    </View>

                    <View style={styles.card}>
                        <Text style={styles.sectionTitle}>Serving</Text>
                        <FoodDiaryOptionPicker
                            label="Food label"
                            title="Choose a food label"
                            value={servingPreset}
                            options={SERVING_PRESET_OPTIONS}
                            onChange={handleServingPresetChange}
                        />

                        <FoodDiaryOptionPicker
                            label="Serving unit"
                            title="Choose a serving unit"
                            value={servingUnit}
                            options={UNIT_OPTIONS}
                            onChange={handleUnitChange}
                        />

                        <Text style={styles.label}>Amount</Text>
                        <TextInput
                            value={servingSize}
                            onChangeText={handleServingSizeChange}
                            keyboardType="decimal-pad"
                            placeholder="1"
                            placeholderTextColor={colors.textMuted}
                            style={styles.input}
                        />

                        {MASS_FACTORS[servingUnit] === undefined ? (
                            <>
                                <Text style={styles.label}>Gram weight for this serving</Text>
                                <TextInput
                                    value={gramWeight}
                                    onChangeText={handleGramWeightChange}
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
                        <Text style={styles.label}>Sugar (g, optional)</Text>
                        <TextInput
                            value={sugar}
                            onChangeText={setSugar}
                            keyboardType="decimal-pad"
                            placeholder="Optional"
                            placeholderTextColor={colors.textMuted}
                            style={styles.input}
                        />
                        <View style={styles.twoColumns}>
                            <View style={styles.column}>
                                <Text style={styles.label}>Saturated fat (g, optional)</Text>
                                <TextInput
                                    value={saturatedFat}
                                    onChangeText={setSaturatedFat}
                                    keyboardType="decimal-pad"
                                    placeholder="Optional"
                                    placeholderTextColor={colors.textMuted}
                                    style={styles.input}
                                />
                            </View>
                            <View style={styles.column}>
                                <Text style={styles.label}>Trans fat (g, optional)</Text>
                                <TextInput
                                    value={transFat}
                                    onChangeText={setTransFat}
                                    keyboardType="decimal-pad"
                                    placeholder="Optional"
                                    placeholderTextColor={colors.textMuted}
                                    style={styles.input}
                                />
                            </View>
                        </View>
                    </View>

                    <View style={styles.card}>
                        <Text style={styles.sectionTitle}>Micronutrients</Text>
                        <Text style={styles.helper}>
                            All micronutrients are optional. Enter only the values available
                            on the food label.
                        </Text>
                        <View style={styles.nutrientGrid}>
                            {MICRONUTRIENT_FIELDS.map((field) => (
                                <View key={field.key} style={styles.nutrientColumn}>
                                    <Text style={styles.label}>{field.label}</Text>
                                    <TextInput
                                        value={micronutrients[field.key]}
                                        onChangeText={(value) => {
                                            setMicronutrients((current) => ({
                                                ...current,
                                                [field.key]: value,
                                            }));
                                        }}
                                        keyboardType="decimal-pad"
                                        placeholder={field.placeholder}
                                        placeholderTextColor={colors.textMuted}
                                        style={styles.input}
                                    />
                                </View>
                            ))}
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
                            <ActivityIndicator color={colors.onAccent} />
                        ) : (
                            <>
                                <Save color={colors.onAccent} size={18} />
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
    twoColumns: { flexDirection: "row", gap: spacing.sm },
    column: { flex: 1 },
    nutrientGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        columnGap: spacing.sm,
    },
    nutrientColumn: {
        width: "48%",
        flexGrow: 1,
    },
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
        color: colors.onAccent, fontFamily: fonts.button, fontSize: 13, fontWeight: "700",
    },
    disabled: { opacity: 0.65 },
}));
