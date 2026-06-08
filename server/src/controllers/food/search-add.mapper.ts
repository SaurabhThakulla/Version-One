import type {
    FoodCategory,
    MappedOpenFoodFactsFood,
    Nutrients,
    OpenFoodFactsProduct,
    ServingUnit,
} from "./search-add.types.js";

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

const toPositiveNumber = (value: unknown) => {
    const numberValue = Number(value);
    return Number.isFinite(numberValue) && numberValue >= 0 ? numberValue : undefined;
};

const getNutrient = (
    product: OpenFoodFactsProduct,
    servingKey: string,
    hundredGramKey: string,
    ratio: number
) => {
    const nutriments = product.nutriments ?? {};
    const servingValue = toPositiveNumber(nutriments[servingKey]);
    if (servingValue !== undefined) return servingValue;

    const hundredGramValue = toPositiveNumber(nutriments[hundredGramKey]);
    return hundredGramValue === undefined ? undefined : hundredGramValue * ratio;
};

const normalizeServingUnit = (unit?: string): ServingUnit => {
    const normalized = unit?.trim().toLowerCase();

    if (!normalized || normalized === "gr" || normalized === "gram" || normalized === "grams") return "g";
    if (normalized === "kg" || normalized === "kilogram" || normalized === "kilograms") return "kg";
    if (normalized === "ml" || normalized === "milliliter" || normalized === "milliliters") return "ml";
    if (normalized === "l" || normalized === "liter" || normalized === "liters") return "l";
    if (normalized === "oz" || normalized === "ounce" || normalized === "ounces") return "oz";
    if (normalized === "lb" || normalized === "pound" || normalized === "pounds") return "lb";
    if (normalized === "cup" || normalized === "cups") return "cup";
    if (normalized === "tbsp" || normalized === "tablespoon" || normalized === "tablespoons") return "tbsp";
    if (normalized === "tsp" || normalized === "teaspoon" || normalized === "teaspoons") return "tsp";
    if (["piece", "pieces", "pc", "pcs"].includes(normalized)) return "piece";
    if (normalized === "slice" || normalized === "slices") return "slice";
    if (normalized === "serving" || normalized === "servings") return "serving";
    if (normalized === "scoop" || normalized === "scoops") return "scoop";
    if (normalized === "packet" || normalized === "packets" || normalized === "pack") return "packet";

    return "g";
};

const getServingSize = (product: OpenFoodFactsProduct) => {
    const servingQuantity = toPositiveNumber(product.serving_quantity);
    if (servingQuantity !== undefined && servingQuantity > 0) return servingQuantity;

    const servingSizeMatch = product.serving_size?.match(/([0-9]+(?:\.[0-9]+)?)/);
    const servingSize = servingSizeMatch ? toPositiveNumber(servingSizeMatch[1]) : undefined;
    if (servingSize !== undefined && servingSize > 0) return servingSize;

    return 100;
};

const getServingUnit = (product: OpenFoodFactsProduct) => {
    if (product.serving_quantity_unit) {
        return normalizeServingUnit(product.serving_quantity_unit);
    }

    const servingUnitMatch = product.serving_size?.match(/[0-9]+(?:\.[0-9]+)?\s*([a-zA-Z_]+)/);
    return normalizeServingUnit(servingUnitMatch?.[1]);
};

const getServingLabel = (product: OpenFoodFactsProduct, servingSize: number, servingUnit: ServingUnit) =>
    product.serving_size?.trim() || `${servingSize}${servingUnit}`;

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

    const servingSize = getServingSize(product);
    const servingUnit = getServingUnit(product);
    const servingRatio = servingUnit === "g" || servingUnit === "ml" ? servingSize / 100 : 1;
    const calories = getNutrient(product, "energy-kcal_serving", "energy-kcal_100g", servingRatio) ?? 0;
    const fiber = getNutrient(product, "fiber_serving", "fiber_100g", servingRatio);
    const sugar = getNutrient(product, "sugars_serving", "sugars_100g", servingRatio);
    const sodiumGrams = getNutrient(product, "sodium_serving", "sodium_100g", servingRatio);
    const potassium = getNutrient(product, "potassium_serving", "potassium_100g", servingRatio);
    const calcium = getNutrient(product, "calcium_serving", "calcium_100g", servingRatio);
    const iron = getNutrient(product, "iron_serving", "iron_100g", servingRatio);
    const vitaminA = getNutrient(product, "vitamin-a_serving", "vitamin-a_100g", servingRatio);
    const vitaminC = getNutrient(product, "vitamin-c_serving", "vitamin-c_100g", servingRatio);
    const vitaminD = getNutrient(product, "vitamin-d_serving", "vitamin-d_100g", servingRatio);
    const vitaminB12 = getNutrient(product, "vitamin-b12_serving", "vitamin-b12_100g", servingRatio);

    const nutrients: Nutrients = {
        macro: {
            calories,
            protein: getNutrient(product, "proteins_serving", "proteins_100g", servingRatio) ?? 0,
            carbs: getNutrient(product, "carbohydrates_serving", "carbohydrates_100g", servingRatio) ?? 0,
            fat: getNutrient(product, "fat_serving", "fat_100g", servingRatio) ?? 0,
            ...(fiber === undefined ? {} : { fiber }),
            ...(sugar === undefined ? {} : { sugar }),
        },
        micro: {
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
    const servingLabel = getServingLabel(product, servingSize, servingUnit);

    return {
        barcode,
        name,
        brandname: product.brands?.trim() || null,
        img: product.image_url || product.image_front_url || null,
        foodCategory: mapFoodCategory(product.categories_tags?.length ? product.categories_tags : product.categories),
        nutrients,
        servingSize,
        servingUnit,
        servingOptions: [{
            id: servingUnit,
            label: servingLabel,
            servingSize,
            servingUnit,
            calories,
        }],
    };
};
