import type {
    FoodCategory,
    MappedUsdaFood,
    Nutrients,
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

const getNutrientValue = (
    nutrients: UsdaFoodNutrient[],
    nutrientId: number
) => {
    const value = nutrients.find((nutrient) => nutrient.nutrientId === nutrientId)?.value;
    return typeof value === "number" && Number.isFinite(value) && value >= 0
        ? value
        : undefined;
};

export const mapFoodCategory = (category?: string): FoodCategory => {
    const normalized = category?.toLowerCase() ?? "";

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

    const mappedNutrients: Nutrients = {
        macro: {
            calories: getNutrientValue(nutrients, nutrientIds.calories) ?? 0,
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
        name,
        brandname: food.brandOwner?.trim() || null,
        barcode: `usda_${food.fdcId}`,
        foodCategory: mapFoodCategory(food.foodCategory),
        nutrients: mappedNutrients,
        // FoodData Central search nutrient values are normalized per 100 g.
        servingSize: 100,
        servingUnit: "g",
    };
};
