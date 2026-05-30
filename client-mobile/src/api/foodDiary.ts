import api from "./axios";

export type FoodDiaryMeal = {
    id: string;
    name: string;
    calories: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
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

export type FoodDiaryPayload = {
    name: string;
    calories: number;
    proteinGrams?: number;
    carbsGrams?: number;
    fatGrams?: number;
    date?: string;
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

export async function addFoodDiaryMeal(
    token: string,
    payload: FoodDiaryPayload
): Promise<FoodDiaryResponse> {
    const response = await api.post("/foods/diary", payload, {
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
