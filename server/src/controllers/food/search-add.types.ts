export const servingUnits = [
    "g",
    "kg",
    "oz",
    "lb",
    "ml",
    "l",
    "fl_oz",
    "cup",
    "tbsp",
    "tsp",
    "piece",
    "slice",
    "serving",
    "scoop",
    "packet",
] as const;

export type ServingUnit = typeof servingUnits[number];

export type FoodCategory =
    | "fruits"
    | "vegetables"
    | "meat"
    | "dairy"
    | "grains"
    | "beverages"
    | "snacks"
    | "sweets"
    | "fast_food"
    | "other";

export type Nutrients = {
    macro: {
        calories: number;
        protein: number;
        carbs: number;
        fat: number;
        fiber?: number;
        sugar?: number;
    };
    micro: {
        sodium?: number;
        potassium?: number;
        calcium?: number;
        iron?: number;
        vitaminA?: number;
        vitaminC?: number;
        vitaminD?: number;
        vitaminB12?: number;
    };
};

export type UsdaFoodNutrient = {
    nutrientId?: number;
    value?: number;
};

export type UsdaFood = {
    fdcId?: number;
    description?: string;
    brandOwner?: string;
    foodCategory?: string;
    foodNutrients?: UsdaFoodNutrient[];
};

export type UsdaSearchResponse = {
    foods?: UsdaFood[];
};

export type MappedUsdaFood = {
    name: string;
    brandname: string | null;
    barcode: string;
    foodCategory: FoodCategory;
    nutrients: Nutrients;
    servingSize: number;
    servingUnit: "g";
};

export type SearchAddInput = {
    query: string;
    servingSize: number;
    servingUnit: ServingUnit;
    mealType: "breakfast" | "lunch" | "dinner" | "snack";
    diaryDate: string;
};
