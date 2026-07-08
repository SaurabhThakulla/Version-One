import type { Profile } from "./profile";

export type DailyXpRewardType = "daily_login" | "workout_session" | "meal_log";

export type DailyXpReward = {
    awarded: boolean;
    rewardType: DailyXpRewardType;
    localDate: string;
    xpAwarded: number;
    profile?: Pick<Profile, "xp" | "level" | "xpForNextLevel">;
};
