import type { QueryClient } from "@tanstack/react-query";

import type { ProfileResponse } from "../api/profile";
import type { DailyXpReward, DailyXpRewardType } from "../api/xp";
import { queryKeys } from "../hooks/queries/queryKeys";
import { useToastStore } from "../store/toastStore";

const rewardLabels: Record<DailyXpRewardType, string> = {
    daily_login: "Daily login reward",
    workout_session: "Workout reward",
    meal_log: "Meal log reward",
};

export function applyXpRewardToProfileCache(
    queryClient: QueryClient,
    reward?: DailyXpReward | null,
    options: { showToast?: boolean } = {}
) {
    if (!reward?.awarded) {
        return false;
    }

    if (reward.profile) {
        queryClient.setQueryData<ProfileResponse | undefined>(
            queryKeys.profile,
            (current) =>
                current
                    ? {
                          ...current,
                          profile: {
                              ...current.profile,
                              xp: reward.profile!.xp,
                              level: reward.profile!.level,
                              xpForNextLevel: reward.profile!.xpForNextLevel,
                          },
                      }
                    : current
        );
    }

    void queryClient.invalidateQueries({ queryKey: queryKeys.leaderboard });

    if (options.showToast !== false) {
        useToastStore
            .getState()
            .showToast(`${rewardLabels[reward.rewardType]}: +${reward.xpAwarded} Aura`);
    }

    return true;
}
