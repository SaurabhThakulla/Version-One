import { eq, sql } from "drizzle-orm";

import { db } from "../db/index.js";
import { dailyXpRewards, users } from "../db/schema.js";
import { getTodayKey } from "../utils/date.js";

const DAILY_XP_AMOUNT = 5;

export type DailyXpRewardType = typeof dailyXpRewards.$inferSelect["rewardType"];

export type DailyXpRewardResult = {
    awarded: boolean;
    rewardType: DailyXpRewardType;
    localDate: string;
    xpAwarded: number;
    profile?: {
        xp: number;
        level: number;
        xpForNextLevel: number;
    };
};

type DbExecutor = typeof db;

export const formatXpRewardMessage = (
    message: string,
    reward?: DailyXpRewardResult | null
) => reward?.awarded ? `${message}. +${reward.xpAwarded} XP` : message;

export const awardDailyXpReward = async (
    executor: DbExecutor,
    userId: string,
    rewardType: DailyXpRewardType,
    _localDate: string
): Promise<DailyXpRewardResult> => {
    // Reward ledgers always use the server's trusted day. Activity/diary dates
    // may be historical, but they must never create rewards for arbitrary days.
    const localDate = getTodayKey();
    const inserted = await executor
        .insert(dailyXpRewards)
        .values({
            userId,
            rewardType,
            rewardDate: localDate,
            xpAwarded: DAILY_XP_AMOUNT,
        })
        .onConflictDoNothing({
            target: [
                dailyXpRewards.userId,
                dailyXpRewards.rewardType,
                dailyXpRewards.rewardDate,
            ],
        })
        .returning({ id: dailyXpRewards.id });

    if (inserted.length === 0) {
        return {
            awarded: false,
            rewardType,
            localDate,
            xpAwarded: 0,
        };
    }

    const [updatedUser] = await executor
        .update(users)
        .set({
            xp: sql`CASE WHEN ${users.xp} + ${DAILY_XP_AMOUNT} >= ${users.level} * 100
                         THEN (${users.xp} + ${DAILY_XP_AMOUNT}) - (${users.level} * 100)
                         ELSE ${users.xp} + ${DAILY_XP_AMOUNT} END`,
            level: sql`CASE WHEN ${users.xp} + ${DAILY_XP_AMOUNT} >= ${users.level} * 100
                            THEN ${users.level} + 1
                            ELSE ${users.level} END`,
        })
        .where(eq(users.id, userId))
        .returning({
            xp: users.xp,
            level: users.level,
        });

    return {
        awarded: true,
        rewardType,
        localDate,
        xpAwarded: DAILY_XP_AMOUNT,
        ...(updatedUser
            ? {
                  profile: {
                      xp: updatedUser.xp,
                      level: updatedUser.level,
                      xpForNextLevel: updatedUser.level * 100,
                  },
              }
            : {}),
    };
};
