import api from "./axios";

export type HomeTaskSummary = {
    total: number;
    completed: number;
};

export type HomeHydrationSummary = {
    intakeMl: number;
    goalMl: number;
    progressPercent: number;
};

export type HomeNutritionSummary = {
    caloriesConsumed: number;
    calorieGoal: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
    proteinGoal: number;
    carbsGoal: number;
    fatGoal: number;
};

export type HomeSummaryResponse = {
    success: boolean;
    message: string;
    date: string;
    tasks?: HomeTaskSummary;
    hydration?: HomeHydrationSummary;
    nutrition?: HomeNutritionSummary;
};

export const getHomeSummary = async (
    token: string,
    date?: string
): Promise<HomeSummaryResponse> => {
    const params = new URLSearchParams();
    if (date) params.append("date", date);
    const query = params.toString();

    const response = await api.get(`/home/summary${query ? `?${query}` : ""}`, {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
};
