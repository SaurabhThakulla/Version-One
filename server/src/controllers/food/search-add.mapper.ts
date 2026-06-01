import type {
    FoodCategory,
    MappedUsdaFood,
    Nutrients,
    ServingUnit,
    UsdaServingOption,
    UsdaFood,
    UsdaFoodNutrient,
} from "./search-add.types.js";

const nutrientIds = {
    calories: 1008,
    protein: 1003,
    carbs: 1005,
    fat: 1004,
    fiber: 1079,
    sugar: 2000,
    sodium: 1093,
    potassium: 1092,
    calcium: 1087,
    iron: 1089,
    vitaminA: 1106,
    vitaminC: 1162,
    vitaminD: 1114,
    vitaminB12: 1178,
} as const;

const normalizedGramServing: UsdaServingOption = {
    id: "g",
    label: "g",
    servingSize: 100,
    servingUnit: "g",
    gramsPerUnit: 1,
    calories: 0,
};

const getNutrientValue = (
    nutrients: UsdaFoodNutrient[],
    nutrientId: number
) => {
    const nutrient = nutrients.find((item) =>
        item.nutrientId === nutrientId || item.nutrient?.id === nutrientId
    );
    const value = nutrient?.value ?? nutrient?.amount;
    return typeof value === "number" && Number.isFinite(value) && value >= 0
        ? value
        : undefined;
};

export const mapFoodCategory = (category?: string | { description?: string }): FoodCategory => {
    const categoryName = typeof category === "string" ? category : category?.description;
    const normalized = categoryName?.toLowerCase() ?? "";

    if (normalized.includes("fruit")) return "fruits";
    if (normalized.includes("vegetable")) return "vegetables";
    if (["meat", "poultry", "fish"].some((value) => normalized.includes(value))) return "meat";
    if (["dairy", "milk", "cheese"].some((value) => normalized.includes(value))) return "dairy";
    if (["grain", "cereal", "bread"].some((value) => normalized.includes(value))) return "grains";
    if (["beverage", "drink", "juice"].some((value) => normalized.includes(value))) return "beverages";
    if (["snack", "chip"].some((value) => normalized.includes(value))) return "snacks";
    if (["sweet", "candy", "chocolate"].some((value) => normalized.includes(value))) return "sweets";
    if (["fast food", "burger", "pizza"].some((value) => normalized.includes(value))) return "fast_food";

    return "other";
};

const getServingUnit = (text: string, foodName: string): ServingUnit | null => {
    const normalized = text.toLowerCase();
    const normalizedName = foodName.toLowerCase();

    if (normalized.includes("slice")) return "slice";
    if (normalized.includes("cup")) return "cup";
    if (normalized.includes("tbsp") || normalized.includes("tablespoon")) return "tbsp";
    if (normalized.includes("tsp") || normalized.includes("teaspoon")) return "tsp";
    if (normalized.includes("packet") || normalized.includes("package")) return "packet";
    if (normalized.includes("serving")) return "serving";
    if (
        ["egg", "clam", "scallop", "shrimp", "prawn", "nut"].some((term) =>
            normalized.includes(term)
        ) ||
        (normalizedName.includes("egg") && ["small", "medium", "large"].some((term) =>
            normalized.includes(term)
        ))
    ) {
        return "piece";
    }

    return null;
};

const getServingLabel = (text: string, unit: ServingUnit) => {
    const normalized = text.toLowerCase();

    if (unit !== "piece") return unit;
    if (normalized.includes("egg")) return "egg";
    if (normalized.includes("clam")) return "clam";
    if (normalized.includes("scallop")) return "scallop";
    if (normalized.includes("shrimp")) return "shrimp";
    if (normalized.includes("prawn")) return "prawn";
    if (normalized.includes("nut")) return "nut";

    return "piece";
};

const getServingCount = (text: string, fallback = 1) => {
    const value = Number(text.trim().match(/^(\d+(?:\.\d+)?)/)?.[1]);
    return Number.isFinite(value) && value > 0 ? value : fallback;
};

const getPortionOption = (
    id: string,
    text: string | undefined,
    gramWeight: number | undefined,
    foodName: string,
    caloriesPerHundredGrams: number,
    fallbackCount = 1
): UsdaServingOption | null => {
    if (!text || typeof gramWeight !== "number" || !Number.isFinite(gramWeight) || gramWeight <= 0) {
        return null;
    }

    const servingUnit = getServingUnit(text, foodName);
    if (!servingUnit) {
        return null;
    }

    const servingSize = getServingCount(text, fallbackCount);
    const gramsPerUnit = gramWeight / servingSize;

    return {
        id,
        label: getServingLabel(text, servingUnit),
        servingSize,
        servingUnit,
        gramsPerUnit,
        calories: caloriesPerHundredGrams * gramWeight / 100,
    };
};

const getUsdaServingOptions = (
    food: UsdaFood,
    foodName: string,
    caloriesPerHundredGrams: number
) => {
    const portionOptions = [
        ...(food.foodMeasures ?? []).map((measure) => getPortionOption(
            `portion:${measure.id ?? measure.disseminationText ?? ""}`,
            measure.disseminationText,
            measure.gramWeight,
            foodName,
            caloriesPerHundredGrams
        )),
        ...(food.foodPortions ?? []).map((portion) => getPortionOption(
            `portion:${portion.id ?? portion.portionDescription ?? portion.modifier ?? ""}`,
            portion.portionDescription ?? portion.modifier,
            portion.gramWeight,
            foodName,
            caloriesPerHundredGrams,
            portion.amount
        )),
        getPortionOption(
            "household",
            food.householdServingFullText,
            food.servingSize,
            foodName,
            caloriesPerHundredGrams
        ),
    ].filter((option): option is UsdaServingOption => option !== null);
    const uniqueOptions = new Map<string, UsdaServingOption>();

    portionOptions.forEach((option) => {
        const key = `${option.servingUnit}:${option.label}:${option.gramsPerUnit}`;
        if (!uniqueOptions.has(key)) {
            uniqueOptions.set(key, option);
        }
    });

    return [
        ...uniqueOptions.values(),
        {
            ...normalizedGramServing,
            calories: caloriesPerHundredGrams,
        },
    ];
};

export const mapUsdaFood = (food: UsdaFood): MappedUsdaFood | null => {
    const name = food.description?.trim();
    if (!name || typeof food.fdcId !== "number" || !Number.isFinite(food.fdcId)) {
        return null;
    }

    const nutrients = food.foodNutrients ?? [];
    const fiber = getNutrientValue(nutrients, nutrientIds.fiber);
    const sugar = getNutrientValue(nutrients, nutrientIds.sugar);
    const sodium = getNutrientValue(nutrients, nutrientIds.sodium);
    const potassium = getNutrientValue(nutrients, nutrientIds.potassium);
    const calcium = getNutrientValue(nutrients, nutrientIds.calcium);
    const iron = getNutrientValue(nutrients, nutrientIds.iron);
    const vitaminA = getNutrientValue(nutrients, nutrientIds.vitaminA);
    const vitaminC = getNutrientValue(nutrients, nutrientIds.vitaminC);
    const vitaminD = getNutrientValue(nutrients, nutrientIds.vitaminD);
    const vitaminB12 = getNutrientValue(nutrients, nutrientIds.vitaminB12);

    const calories = getNutrientValue(nutrients, nutrientIds.calories) ?? 0;
    const mappedNutrients: Nutrients = {
        macro: {
            calories,
            protein: getNutrientValue(nutrients, nutrientIds.protein) ?? 0,
            carbs: getNutrientValue(nutrients, nutrientIds.carbs) ?? 0,
            fat: getNutrientValue(nutrients, nutrientIds.fat) ?? 0,
            ...(fiber === undefined ? {} : { fiber }),
            ...(sugar === undefined ? {} : { sugar }),
        },
        micro: {
            ...(sodium === undefined ? {} : { sodium }),
            ...(potassium === undefined ? {} : { potassium }),
            ...(calcium === undefined ? {} : { calcium }),
            ...(iron === undefined ? {} : { iron }),
            ...(vitaminA === undefined ? {} : { vitaminA }),
            ...(vitaminC === undefined ? {} : { vitaminC }),
            ...(vitaminD === undefined ? {} : { vitaminD }),
            ...(vitaminB12 === undefined ? {} : { vitaminB12 }),
        },
    };

    return {
        fdcId: food.fdcId,
        name,
        brandname: food.brandOwner?.trim() || food.brandName?.trim() || null,
        barcode: `usda_${food.fdcId}`,
        foodCategory: mapFoodCategory(food.foodCategory ?? food.brandedFoodCategory),
        nutrients: mappedNutrients,
        // FoodData Central search nutrient values are normalized per 100 g.
        servingSize: 100,
        servingUnit: "g",
        servingOptions: getUsdaServingOptions(food, name, calories),
    };
};
