import api from "./axios";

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
