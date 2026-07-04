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
        saturatedFat?: number;
        transFat?: number;
    };
    micro: {
        cholesterol?: number;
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

export type NutritionSource = {
    provider: "open_food_facts" | "usda_fdc" | "ifct" | "admin_estimate" | "user_entered" | "unknown";
    status: "trusted_source_synced" | "trusted_source_incomplete" | "traceable_needs_compare" | "estimated" | "user_entered_needs_verification" | "needs_source_check" | "source_unavailable";
    sourceId?: string | undefined;
    sourceUrl?: string | undefined;
    checkedAt?: string | undefined;
    importedAt?: string | undefined;
    notes?: string[] | undefined;
};

export type OpenFoodFactsNutriments = Record<string, number | string | undefined>;

export type OpenFoodFactsProduct = {
    code?: string;
    product_name?: string;
    product_name_en?: string;
    generic_name?: string;
    brands?: string;
    categories?: string;
    categories_tags?: string[];
    nutriments?: OpenFoodFactsNutriments;
    serving_quantity?: number | string;
    serving_quantity_unit?: string;
    serving_size?: string;
    product_quantity?: number | string;
    product_quantity_unit?: string;
};

export type OpenFoodFactsProductResponse = {
    status?: number;
    product?: OpenFoodFactsProduct;
};

export type OpenFoodFactsSearchResponse = {
    products?: OpenFoodFactsProduct[];
};

export type MappedOpenFoodFactsFood = {
    barcode: string;
    name: string;
    brandname: string | null;
    foodCategory: FoodCategory;
    nutrients: Nutrients;
    nutritionSource: NutritionSource;
    servingSize: number;
    servingUnit: ServingUnit;
    servingOptions: FoodServingOption[];
};

export type FoodServingOption = {
    id: string;
    label: string;
    quantity: number;
    unit: ServingUnit;
    gramWeight: number;
    calories: number;
    isDefault: boolean;
};

export type FoodCreator = {
    id: string;
    username: string;
};

export type FoodSearchResult = {
    id: string;
    source: "open_food_facts" | "food_storage";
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
    verification: "verified" | "rejected" | "pending";
    isVerified: boolean;
    creator: FoodCreator | null;
    nutritionSource: NutritionSource | null;
};

export type SearchAddInput = {
    query: string;
    quantity?: number | undefined;
    servingSize?: number | undefined;
    servingUnit: ServingUnit;
    servingOptionId?: string | undefined;
    mealType: "breakfast" | "lunch" | "dinner" | "snack";
    diaryDate: string;
};

export type AddSelectedFoodInput = Omit<SearchAddInput, "query"> & {
    food: {
        source: "open_food_facts" | "food_storage";
        id: string;
    };
};
