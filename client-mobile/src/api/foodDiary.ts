import api from "./axios";
import type { DailyXpReward } from "./xp";
import type {
    GlobalDailyNutrientTargets,
    NutrientGoalOverrides,
} from "../constants/nutritionTargets";

export type FoodDiaryServingUnit =
    | "g"
    | "kg"
    | "oz"
    | "lb"
    | "ml"
    | "l"
    | "fl_oz"
    | "cup"
    | "tbsp"
    | "tsp"
    | "piece"
    | "slice"
    | "serving"
    | "scoop"
    | "packet";

export type FoodDiaryCategory =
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

export type FoodDiaryNutrients = {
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

/**
 * The nutrient blob stored on a diary entry. Macro/micro values are partial
 * because entries logged before a nutrient existed - or from sources that never
 * reported it - simply omit the key.
 */
export type FoodDiaryNutrientSnapshot = {
    name?: string;
    ingredients?: Array<{
        name: string;
        quantity: number;
        unit: FoodDiaryServingUnit;
    }>;
    macro?: Partial<FoodDiaryNutrients["macro"]>;
    micro?: FoodDiaryNutrients["micro"];
};

export type FoodDiaryMeal = {
    id: string;
    foodId: string | null;
    name: string;
    mealType: "breakfast" | "lunch" | "dinner" | "snack";
    diaryDate: string;
    quantity: number;
    unit: FoodDiaryServingUnit;
    servingOptionId: string | null;
    calculatedGrams: number | null;
    calories: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
    ingredients?: Array<{
        name: string;
        quantity: number;
        unit: FoodDiaryServingUnit;
    }>;
    nutrientsSnapshot: unknown;
    verification: "verified" | "rejected" | "pending" | null;
    isVerified: boolean;
    createdAt: string;
    updatedAt: string;
};

export type FoodDiaryResponse = {
    success: boolean;
    message: string;
    date: string;
    meals: FoodDiaryMeal[];
    xpReward?: DailyXpReward;
};

export type FoodDiaryLoggedDatesResponse = {
    success: boolean;
    message: string;
    startDate: string;
    endDate: string;
    dates: string[];
};

export type NutritionSummaryResponse = {
    success: boolean;
    message: string;
    date: string;
    caloriesConsumed: number;
    calorieGoal: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
    proteinGoal: number;
    carbsGoal: number;
    fatGoal: number;
    saturatedFatGoal?: number;
    transFatGoal?: number;
    cholesterolGoal?: number;
    // The targets in force for this user: their own where they set one, the app
    // default otherwise. Absent on responses from an older server.
    nutrientTargets?: GlobalDailyNutrientTargets;
    globalNutrientTargets: GlobalDailyNutrientTargets;
};

export type SetCalorieGoalPayload = {
    calories: number;
    protein?: number;
    carbs?: number;
    fat?: number;
    // Only the nutrients the user changed. null clears an override and puts the
    // nutrient back on the app default.
    nutrientTargets?: NutrientGoalOverrides;
    effectiveDate: string;
};

export type SetCalorieGoalResponse = {
    success: boolean;
    message: string;
    calorieGoal: number;
    proteinGoal: number;
    carbsGoal: number;
    fatGoal: number;
    saturatedFatGoal?: number;
    transFatGoal?: number;
    cholesterolGoal?: number;
    nutrientTargets?: GlobalDailyNutrientTargets;
    globalNutrientTargets: GlobalDailyNutrientTargets;
};

export type FoodDiaryPayload = {
    name: string;
    calories: number;
    proteinGrams?: number;
    carbsGrams?: number;
    fatGrams?: number;
    fiberGrams?: number;
    sugarGrams?: number;
    sodiumMg?: number;
    saturatedFatGrams?: number;
    transFatGrams?: number;
    cholesterolMg?: number;
    potassiumMg?: number;
    calciumMg?: number;
    ironMg?: number;
    vitaminAMcg?: number;
    vitaminCMg?: number;
    vitaminDMcg?: number;
    vitaminB12Mcg?: number;
    // The real serving this entry represents. When omitted, the server falls
    // back to a 100 g default (legacy behaviour).
    quantity?: number;
    unit?: FoodDiaryServingUnit;
    date?: string;
    mealType?: FoodDiaryMeal["mealType"];
    clientMutationId?: string;
};

export type AddFoodDiaryCanonicalPayload = {
    foodId?: string;
    mealType: FoodDiaryMeal["mealType"];
    diaryDate: string;
    quantity: number;
    unit: FoodDiaryServingUnit;
    servingOptionId?: string;
    calculatedGrams?: number;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    nutrientsSnapshot: FoodDiaryNutrients & {
        name?: string;
    };
    clientMutationId?: string;
};

export type SearchAddFoodDiaryPayload = {
    query: string;
    quantity?: number;
    servingSize?: number;
    servingUnit: FoodDiaryServingUnit;
    servingOptionId?: string;
    mealType: FoodDiaryMeal["mealType"];
    diaryDate: string;
    clientMutationId?: string;
};

export type FoodDiaryServingOption = {
    id: string;
    label: string;
    quantity: number;
    unit: FoodDiaryServingUnit;
    gramWeight: number;
    calories: number;
    isDefault: boolean;
};

export type FoodDiaryCreator = {
    id: string;
    username: string;
};

export type FoodDiarySearchResult = {
    id: string;
    source: "open_food_facts" | "food_storage";
    name: string;
    brandname: string | null;
    foodCategory: string;
    servingSize: number;
    servingUnit: FoodDiaryServingUnit;
    servingLabel: string;
    servingOptions: FoodDiaryServingOption[];
    calories: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
    verification: "verified" | "rejected" | "pending";
    isVerified: boolean;
    creator?: FoodDiaryCreator | null;
};

export type SearchFoodDiaryResponse = {
    success: boolean;
    message: string;
    foods: FoodDiarySearchResult[];
    contributionCount?: number;
};

export type CreateCustomFoodDiaryPayload = {
    name: string;
    brandname?: string;
    barcode?: string;
    foodCategory: FoodDiaryCategory;
    visibility: "private" | "public";
    nutrients: FoodDiaryNutrients;
    servingSize: number;
    servingUnit: FoodDiaryServingUnit;
    servingOptions?: Array<{
        label: string;
        quantity: number;
        unit: FoodDiaryServingUnit;
        gramWeight: number;
        isDefault?: boolean;
    }>;
};

export type CreateCustomFoodDiaryResponse = {
    success: boolean;
    message: string;
    food: {
        id: string;
        name: string;
        verification: "verified" | "rejected" | "pending";
        isVerified: boolean;
    };
    servingOptions: Array<{
        id: string;
        label: string;
        quantity: number;
        unit: FoodDiaryServingUnit;
        gramWeight: number;
        isDefault: boolean;
    }>;
};

export type AddSelectedFoodDiaryPayload = {
    food: Pick<FoodDiarySearchResult, "id" | "source">;
    quantity?: number;
    servingSize?: number;
    servingUnit: FoodDiaryServingUnit;
    servingOptionId?: string;
    mealType: FoodDiaryMeal["mealType"];
    diaryDate: string;
    clientMutationId?: string;
};

export type UpdateFoodDiaryMealPayload = {
    quantity: number;
    unit: FoodDiaryServingUnit;
    servingOptionId?: string;
    calculatedGrams?: number;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    // Carries the edited macro/micro profile. The server replaces the stored
    // snapshot wholesale, so send the complete blob - including the entry name
    // and ingredients it already had.
    nutrientsSnapshot?: FoodDiaryNutrients & {
        name?: string;
        ingredients?: FoodDiaryNutrientSnapshot["ingredients"];
    };
};

export type SearchAddFoodDiaryResponse = {
    success: boolean;
    message: string;
    data?: {
        source?: "open_food_facts" | "food_storage";
        food?: {
            id: string;
            name?: string;
        };
        diaryEntry?: {
            id: string;
        };
    };
    xpReward?: DailyXpReward;
};

export type FoodDiaryCustomMealItem = {
    id: string;
    foodId: string;
    foodName: string;
    quantity: number;
    unit: FoodDiaryServingUnit;
    servingOptionId: string | null;
    calculatedGrams: number | null;
    calories: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
};

export type FoodDiaryCustomMeal = {
    id: string;
    userId: string;
    name: string;
    description: string | null;
    items: FoodDiaryCustomMealItem[];
    calories: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
    createdAt: string;
    updatedAt: string;
};

export type FoodDiaryCustomMealsResponse = {
    success: boolean;
    message: string;
    meals: FoodDiaryCustomMeal[];
};

export type CreateFoodDiaryCustomMealPayload = {
    name: string;
    description?: string;
    items: Array<{
        food: Pick<FoodDiarySearchResult, "id" | "source">;
        quantity: number;
        unit: FoodDiaryServingUnit;
        servingOptionId?: string;
    }>;
};

export type CreateFoodDiaryCustomMealResponse = {
    success: boolean;
    message: string;
    meal: FoodDiaryCustomMeal;
};

export type LogFoodDiaryCustomMealPayload = {
    mealId: string;
    mealType: FoodDiaryMeal["mealType"];
    diaryDate: string;
};

export type BarcodeFood = {
    id: string;
    name: string;
    brandname: string | null;
    barcode: string | null;
    foodCategory: FoodDiaryCategory | null;
    source: "admin" | "user" | "open_food_facts";
    verification: "verified" | "rejected" | "pending";
    visibility: "private" | "public";
    servingSize: string;
    servingUnit: FoodDiaryServingUnit;
    nutrients: FoodDiaryNutrients;
};

export type BarcodeFoodDiaryResponse = {
    success: boolean;
    message: string;
    data: {
        source: "open_food_facts" | "food_storage";
        food: BarcodeFood;
    };
};

export async function getFoodDiary(token: string, date?: string): Promise<FoodDiaryResponse> {
    const response = await api.get("/foods/diary", {
        params: { date },
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
}

export async function getFoodDiaryLoggedDates(
    token: string,
    startDate: string,
    endDate: string
): Promise<FoodDiaryLoggedDatesResponse> {
    const response = await api.get("/foods/diary/logged-dates", {
        params: { startDate, endDate },
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
}

export async function getNutritionSummary(
    token: string,
    date?: string
): Promise<NutritionSummaryResponse> {
    const response = await api.get("/foods/nutrition-summary", {
        params: { date },
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
}

export async function setCalorieGoal(
    token: string,
    payload: SetCalorieGoalPayload
): Promise<SetCalorieGoalResponse> {
    const response = await api.put("/foods/nutrition-goal", payload, {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
}

export async function addFoodDiaryMeal(
    token: string,
    payload: FoodDiaryPayload | AddFoodDiaryCanonicalPayload
): Promise<FoodDiaryResponse> {
    const response = await api.post("/foods/diary", payload, {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
}

export async function searchAndAddFoodDiaryMeal(
    token: string,
    payload: SearchAddFoodDiaryPayload
): Promise<SearchAddFoodDiaryResponse> {
    const response = await api.post("/food/diary/search-add", payload, {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
}

export async function searchFoodDiaryFoods(
    token: string,
    query: string,
    signal?: AbortSignal
): Promise<SearchFoodDiaryResponse> {
    const response = await api.get("/food/diary/search", {
        params: { query },
        headers: { Authorization: `Bearer ${token}` },
        signal,
    });

    return response.data;
}

export async function getMyFoodDiaryFoods(
    token: string
): Promise<SearchFoodDiaryResponse> {
    const response = await api.get<{
        success: boolean;
        message: string;
        contributionCount: number;
        foods: Array<{
            searchResult?: FoodDiarySearchResult;
        }>;
    }>("/foods/my-submissions", {
        headers: { Authorization: `Bearer ${token}` },
    });

    return {
        success: response.data.success,
        message: response.data.message,
        contributionCount: response.data.contributionCount,
        foods: response.data.foods
            .map((food) => food.searchResult)
            .filter((food): food is FoodDiarySearchResult => food !== undefined),
    };
}

export async function createCustomFoodDiaryFood(
    token: string,
    payload: CreateCustomFoodDiaryPayload
): Promise<CreateCustomFoodDiaryResponse> {
    const response = await api.post("/foods/add-food-data", payload, {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
}

export async function getFoodDiaryFoodByBarcode(
    token: string,
    barcode: string
): Promise<BarcodeFoodDiaryResponse> {
    const response = await api.get(`/food/barcode/${barcode}`, {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
}

export async function addSelectedFoodDiaryMeal(
    token: string,
    payload: AddSelectedFoodDiaryPayload
): Promise<SearchAddFoodDiaryResponse> {
    const response = await api.post("/food/diary/add-selected", payload, {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
}

export async function getFoodDiaryCustomMeals(
    token: string
): Promise<FoodDiaryCustomMealsResponse> {
    const response = await api.get("/foods/custom-meals", {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
}

export async function createFoodDiaryCustomMeal(
    token: string,
    payload: CreateFoodDiaryCustomMealPayload
): Promise<CreateFoodDiaryCustomMealResponse> {
    const response = await api.post("/foods/custom-meals", payload, {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
}

export async function logFoodDiaryCustomMeal(
    token: string,
    payload: LogFoodDiaryCustomMealPayload
): Promise<FoodDiaryResponse> {
    const response = await api.post(
        `/foods/custom-meals/${payload.mealId}/log`,
        {
            mealType: payload.mealType,
            diaryDate: payload.diaryDate,
        },
        { headers: { Authorization: `Bearer ${token}` } }
    );

    return response.data;
}

export async function updateFoodDiaryMeal(
    token: string,
    mealId: string,
    payload: UpdateFoodDiaryMealPayload
): Promise<FoodDiaryResponse> {
    const response = await api.put(`/foods/diary/${mealId}`, payload, {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
}

export async function deleteFoodDiaryMeal(
    token: string,
    mealId: string
): Promise<FoodDiaryResponse> {
    const response = await api.delete(`/foods/diary/${mealId}`, {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
}

