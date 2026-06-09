import api from "./axios";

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

export type FoodDiaryMeal = {
    id: string;
    foodId: string | null;
    name: string;
    image: string | null;
    mealType: "breakfast" | "lunch" | "dinner" | "snack";
    diaryDate: string;
    quantity: number;
    unit: FoodDiaryServingUnit;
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
    createdAt: string;
    updatedAt: string;
};

export type FoodDiaryResponse = {
    success: boolean;
    message: string;
    date: string;
    meals: FoodDiaryMeal[];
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
};

export type SetCalorieGoalPayload = {
    calories: number;
    effectiveDate: string;
};

export type SetCalorieGoalResponse = {
    success: boolean;
    message: string;
    calorieGoal: number;
};

export type FoodDiaryPayload = {
    name: string;
    calories: number;
    proteinGrams?: number;
    carbsGrams?: number;
    fatGrams?: number;
    date?: string;
};

export type SearchAddFoodDiaryPayload = {
    query: string;
    servingSize: number;
    servingUnit: FoodDiaryServingUnit;
    mealType: FoodDiaryMeal["mealType"];
    diaryDate: string;
};

export type FoodDiaryServingOption = {
    id: string;
    label: string;
    servingSize: number;
    servingUnit: FoodDiaryServingUnit;
    calories: number;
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
};

export type SearchFoodDiaryResponse = {
    success: boolean;
    message: string;
    foods: FoodDiarySearchResult[];
};

export type AddSelectedFoodDiaryPayload = {
    food: Pick<FoodDiarySearchResult, "id" | "source">;
    servingSize: number;
    servingUnit: FoodDiaryServingUnit;
    mealType: FoodDiaryMeal["mealType"];
    diaryDate: string;
};

export type SearchAddFoodDiaryResponse = {
    success: boolean;
    message: string;
};

export type FoodDiaryCustomMealItem = {
    id: string;
    foodId: string;
    foodName: string;
    foodImage: string | null;
    quantity: number;
    unit: FoodDiaryServingUnit;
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

export type BarcodeFoodDiaryResponse = {
    success: boolean;
    message: string;
    data: {
        source: "open_food_facts" | "food_storage";
        food: unknown;
    };
};

export async function getFoodDiary(token: string, date?: string): Promise<FoodDiaryResponse> {
    const response = await api.get("/foods/diary", {
        params: { date },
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
    const response = await api.put("/foods/nutrition-goal/calories", payload, {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
}

export async function addFoodDiaryMeal(
    token: string,
    payload: FoodDiaryPayload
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
    query: string
): Promise<SearchFoodDiaryResponse> {
    const response = await api.get("/food/diary/search", {
        params: { query },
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

export async function deleteFoodDiaryMeal(
    token: string,
    mealId: string
): Promise<FoodDiaryResponse> {
    const response = await api.delete(`/foods/diary/${mealId}`, {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
}
