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
    nutrient?: {
        id?: number;
    };
    amount?: number;
};

export type UsdaFoodMeasure = {
    id?: number;
    disseminationText?: string;
    gramWeight?: number;
};

export type UsdaFoodPortion = {
    id?: number;
    amount?: number;
    gramWeight?: number;
    modifier?: string;
    portionDescription?: string;
};

export type UsdaFood = {
    fdcId?: number;
    description?: string;
    brandOwner?: string;
    brandName?: string;
    foodCategory?: string | {
        description?: string;
    };
    brandedFoodCategory?: string;
    foodNutrients?: UsdaFoodNutrient[];
    foodMeasures?: UsdaFoodMeasure[];
    foodPortions?: UsdaFoodPortion[];
    householdServingFullText?: string;
    servingSize?: number;
};

export type UsdaSearchResponse = {
    foods?: UsdaFood[];
};

export type MappedUsdaFood = {
    fdcId: number;
    name: string;
    brandname: string | null;
    barcode: string;
    foodCategory: FoodCategory;
    nutrients: Nutrients;
    servingSize: number;
    servingUnit: "g";
    servingOptions: UsdaServingOption[];
};

export type FoodServingOption = {
    id: string;
    label: string;
    servingSize: number;
    servingUnit: ServingUnit;
    calories: number;
};

export type UsdaServingOption = FoodServingOption & {
    gramsPerUnit: number;
};

export type FoodSearchResult = {
    id: string;
    source: "usda" | "food_storage";
    name: string;
    brandname: string | null;
    foodCategory: FoodCategory;
    servingSize: number;
    servingUnit: ServingUnit;
    servingLabel: string;
    servingOptions: FoodServingOption[];
    calories: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
};

export type SearchAddInput = {
    query: string;
    servingSize: number;
    servingUnit: ServingUnit;
    mealType: "breakfast" | "lunch" | "dinner" | "snack";
    diaryDate: string;
};

export type AddSelectedFoodInput = Omit<SearchAddInput, "query"> & {
    food: {
        source: "usda" | "food_storage";
        id: string;
    };
    servingOptionId?: string | undefined;
};
