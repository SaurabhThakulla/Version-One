import api from "./axios";
import type { Hydration } from "./hydration";
import type { NutritionSummaryResponse } from "./foodDiary";
import type { Profile } from "./profile";
import type { DailyXpReward } from "./xp";
import { getLocalDateKey } from "../utils/date";

export type StartupTaskSummary = {
    total: number;
    completed: number;
};

export type StartupSyncResponse = {
    success: boolean;
    message: string;
    dailyTasksReset: boolean;
    xpReward?: DailyXpReward;
    profile?: Profile;
    hydration?: Hydration;
    nutritionSummary?: NutritionSummaryResponse;
    taskSummary?: StartupTaskSummary;
};

export const getStartupSync = async (
    token: string,
    localDate: string = getLocalDateKey()
): Promise<StartupSyncResponse> => {
    const response = await api.get("/app/startup-sync", {
        params: { date: localDate },
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
};
