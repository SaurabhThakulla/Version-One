import api from "./axios";
import type { Hydration } from "./hydration";
import type { NutritionSummaryResponse } from "./foodDiary";
import type { Profile } from "./profile";

export type StartupTaskSummary = {
    total: number;
    completed: number;
};

export type StartupSyncResponse = {
    success: boolean;
    message: string;
    dailyTasksReset: boolean;
    profile?: Profile;
    hydration?: Hydration;
    nutritionSummary?: NutritionSummaryResponse;
    taskSummary?: StartupTaskSummary;
};

export const getStartupSync = async (token: string): Promise<StartupSyncResponse> => {
    const response = await api.get("/app/startup-sync", {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
};
