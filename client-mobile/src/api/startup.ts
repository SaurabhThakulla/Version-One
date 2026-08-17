import api from "./axios";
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
    nutritionSummary?: NutritionSummaryResponse;
    taskSummary?: StartupTaskSummary;
};

export const getStartupSync = async (
    token: string,
    localDate: string = getLocalDateKey()
): Promise<StartupSyncResponse> => {
    // POST, not GET: startup sync awards the daily-login XP, so it writes.
    const response = await api.post(
        "/app/startup-sync",
        {},
        {
            params: { date: localDate },
            headers: { Authorization: `Bearer ${token}` },
        }
    );

    return response.data;
};
