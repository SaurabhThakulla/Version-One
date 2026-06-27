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

// The user's local calendar date (YYYY-MM-DD), so the server's daily reset
// lands on their own midnight rather than UTC.
const getLocalDateKey = (): string => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
};

export const getStartupSync = async (token: string): Promise<StartupSyncResponse> => {
    const response = await api.get("/app/startup-sync", {
        params: { date: getLocalDateKey() },
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
};
