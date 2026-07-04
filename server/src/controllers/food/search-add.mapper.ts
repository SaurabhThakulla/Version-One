import type {
    FoodCategory,
    FoodServingOption,
    MappedOpenFoodFactsFood,
    Nutrients,
    OpenFoodFactsProduct,
    ServingUnit,
} from "./search-add.types.js";
import { convertMassToGrams } from "./serving-options.js";

export const mapFoodCategory = (category?: string | string[]): FoodCategory => {
    const categoryName = Array.isArray(category) ? category.join(" ") : category;
    const normalized = categoryName?.toLowerCase() ?? "";

    if (normalized.includes("fruit")) return "fruits";
    if (normalized.includes("vegetable")) return "vegetables";
    if (["meat", "poultry", "fish"].some((value) => normalized.includes(value))) return "meat";
    if (["dairy", "milk", "cheese"].some((value) => normalized.includes(value))) return "dairy";
    if (["grain", "cereal", "bread", "muesli", "oat"].some((value) => normalized.includes(value))) return "grains";
    if (["beverage", "drink", "juice"].some((value) => normalized.includes(value))) return "beverages";
    if (["snack", "chip", "bar"].some((value) => normalized.includes(value))) return "snacks";
    if (["sweet", "candy", "chocolate"].some((value) => normalized.includes(value))) return "sweets";
    if (["fast food", "burger", "pizza"].some((value) => normalized.includes(value))) return "fast_food";

    return "other";
};

const toNonNegativeNumber = (value: unknown) => {
    const numberValue = Number(value);
    return Number.isFinite(numberValue) && numberValue >= 0 ? numberValue : undefined;
};

const getHundredGramNutrient = (product: OpenFoodFactsProduct, key: string) =>
    toNonNegativeNumber(product.nutriments?.[key]);

const normalizeServingUnit = (unit?: string): ServingUnit | null => {
    const normalized = unit?.trim().toLowerCase();

    if (!normalized || ["gr", "g", "gram", "grams"].includes(normalized)) return "g";
    if (["kg", "kilogram", "kilograms"].includes(normalized)) return "kg";
    if (["ml", "milliliter", "milliliters"].includes(normalized)) return "ml";
    if (["l", "liter", "liters"].includes(normalized)) return "l";
    if (["fl oz", "fl_oz", "fluid ounce", "fluid ounces"].includes(normalized)) return "fl_oz";
    if (["oz", "ounce", "ounces"].includes(normalized)) return "oz";
    if (["lb", "pound", "pounds"].includes(normalized)) return "lb";
    if (["cup", "cups"].includes(normalized)) return "cup";
    if (["tbsp", "tablespoon", "tablespoons"].includes(normalized)) return "tbsp";
    if (["tsp", "teaspoon", "teaspoons"].includes(normalized)) return "tsp";
    if (["piece", "pieces", "pc", "pcs"].includes(normalized)) return "piece";
    if (["slice", "slices"].includes(normalized)) return "slice";
    if (["serving", "servings"].includes(normalized)) return "serving";
    if (["scoop", "scoops"].includes(normalized)) return "scoop";
    if (["packet", "packets", "pack"].includes(normalized)) return "packet";

    return null;
};

const inferHouseholdUnit = (label: string): ServingUnit => {
    const normalized = label.toLowerCase();
    const candidates: Array<[ServingUnit, string[]]> = [
        ["slice", ["slice"]],
        ["cup", ["cup"]],
        ["tbsp", ["tbsp", "tablespoon"]],
        ["tsp", ["tsp", "teaspoon"]],
        ["scoop", ["scoop"]],
        ["packet", ["packet", "pack"]],
        ["serving", ["serving"]],
        ["piece", ["piece", "medium", "small", "large"]],
    ];

    return candidates.find(([, names]) => names.some((name) => normalized.includes(name)))?.[0]
        ?? "piece";
};

const parseServingOption = (
    product: OpenFoodFactsProduct,
    caloriesPerHundredGrams: number
): FoodServingOption | null => {
    const label = product.serving_size?.trim();
    if (!label || label.length > 100) {
        return null;
    }

    const gramMatch = label.match(/(\d+(?:[.,]\d+)?)\s*(kg|g|grams?|kilograms?)\b/i);
    if (!gramMatch) {
        return null;
    }

    const massQuantity = Number(gramMatch[1]?.replace(",", "."));
    const massUnit = normalizeServingUnit(gramMatch[2]);
    const gramWeight = massUnit ? convertMassToGrams(massQuantity, massUnit) : null;
    if (!gramWeight || gramWeight <= 0) {
        return null;
    }

    const leadingMatch = label.match(/^\s*(\d+(?:[.,]\d+)?)\s*([a-zA-Z_ ]+?)(?:\s*\(|\s+\d)/);
    const directMassOnly = /^\s*\d+(?:[.,]\d+)?\s*(kg|g|grams?|kilograms?)\s*$/i.test(label);
    const quantity = directMassOnly
        ? massQuantity
        : Number(leadingMatch?.[1]?.replace(",", ".") ?? product.serving_quantity ?? 1);
    const unit = directMassOnly
        ? massUnit
        : normalizeServingUnit(product.serving_quantity_unit)
            ?? inferHouseholdUnit(leadingMatch?.[2] ?? label);

    if (!unit || !Number.isFinite(quantity) || quantity <= 0) {
        return null;
    }

    return {
        id: "",
        label,
        quantity,
        unit,
        gramWeight,
        calories: caloriesPerHundredGrams * gramWeight / 100,
        isDefault: false,
    };
};

export const mapOpenFoodFactsProduct = (
    product: OpenFoodFactsProduct
): MappedOpenFoodFactsFood | null => {
    const barcode = product.code?.trim();
    const name = product.product_name?.trim()
        || product.product_name_en?.trim()
        || product.generic_name?.trim();

    if (!barcode || !name) {
        return null;
    }

    const calories = getHundredGramNutrient(product, "energy-kcal_100g") ?? 0;
    const fiber = getHundredGramNutrient(product, "fiber_100g");
    const sugar = getHundredGramNutrient(product, "sugars_100g");
    const saturatedFat = getHundredGramNutrient(product, "saturated-fat_100g");
    const transFat = getHundredGramNutrient(product, "trans-fat_100g");
    const cholesterol = getHundredGramNutrient(product, "cholesterol_100g");
    const sodiumGrams = getHundredGramNutrient(product, "sodium_100g");
    const potassium = getHundredGramNutrient(product, "potassium_100g");
    const calcium = getHundredGramNutrient(product, "calcium_100g");
    const iron = getHundredGramNutrient(product, "iron_100g");
    const vitaminA = getHundredGramNutrient(product, "vitamin-a_100g");
    const vitaminC = getHundredGramNutrient(product, "vitamin-c_100g");
    const vitaminD = getHundredGramNutrient(product, "vitamin-d_100g");
    const vitaminB12 = getHundredGramNutrient(product, "vitamin-b12_100g");
    const nutrients: Nutrients = {
        macro: {
            calories,
            protein: getHundredGramNutrient(product, "proteins_100g") ?? 0,
            carbs: getHundredGramNutrient(product, "carbohydrates_100g") ?? 0,
            fat: getHundredGramNutrient(product, "fat_100g") ?? 0,
            ...(fiber === undefined ? {} : { fiber }),
            ...(sugar === undefined ? {} : { sugar }),
            ...(saturatedFat === undefined ? {} : { saturatedFat }),
            ...(transFat === undefined ? {} : { transFat }),
        },
        micro: {
            ...(cholesterol === undefined ? {} : { cholesterol: cholesterol * 1000 }),
            ...(sodiumGrams === undefined ? {} : { sodium: sodiumGrams * 1000 }),
            ...(potassium === undefined ? {} : { potassium }),
            ...(calcium === undefined ? {} : { calcium }),
            ...(iron === undefined ? {} : { iron }),
            ...(vitaminA === undefined ? {} : { vitaminA }),
            ...(vitaminC === undefined ? {} : { vitaminC }),
            ...(vitaminD === undefined ? {} : { vitaminD }),
            ...(vitaminB12 === undefined ? {} : { vitaminB12 }),
        },
    };
    const defaultOption: FoodServingOption = {
        id: "",
        label: "100 g",
        quantity: 100,
        unit: "g",
        gramWeight: 100,
        calories,
        isDefault: true,
    };
    const parsedServingOption = parseServingOption(product, calories);
    const servingOptions = parsedServingOption
        && !(parsedServingOption.unit === "g" && parsedServingOption.quantity === 100)
        ? [defaultOption, parsedServingOption]
        : [defaultOption];

    return {
        barcode,
        name,
        brandname: product.brands?.trim() || null,
        foodCategory: mapFoodCategory(product.categories_tags?.length ? product.categories_tags : product.categories),
        nutrients,
        nutritionSource: {
            provider: "open_food_facts",
            status: "trusted_source_synced",
            sourceId: barcode,
            sourceUrl: `https://world.openfoodfacts.org/product/${barcode}`,
            checkedAt: new Date().toISOString(),
            importedAt: new Date().toISOString(),
            notes: [
                "Available nutrients were imported from Open Food Facts per 100 g.",
            ],
        },
        servingSize: 100,
        servingUnit: "g",
        servingOptions,
    };
};
