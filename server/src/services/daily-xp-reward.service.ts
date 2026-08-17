import { eq, sql } from "drizzle-orm";

import { db } from "../db/index.js";
import { dailyXpRewards, users } from "../db/schema.js";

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
) => reward?.awarded ? `${message}. +${reward.xpAwarded} Aura` : message;

/**
 * The "nothing was awarded" shape. Every endpoint that can award XP returns a
 * `xpReward` object, awarded or not, so clients read one shape instead of
 * three (present-and-awarded / present-and-zero / key absent).
 */
export const noDailyXpReward = (
    rewardType: DailyXpRewardType,
    localDate: string
): DailyXpRewardResult => ({
    awarded: false,
    rewardType,
    localDate,
    xpAwarded: 0,
});

export const awardDailyXpReward = async (
    executor: DbExecutor,
    userId: string,
    rewardType: DailyXpRewardType,
    localDate: string
): Promise<DailyXpRewardResult> => {
    // Callers supply a date derived from the server clock and validated timezone
    // header, never an arbitrary activity/diary date.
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
        return noDailyXpReward(rewardType, localDate);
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

/**
 * For callers that award *after* their own transaction has already committed.
 * A throw there would turn a successful write into a 500 and make the client
 * retry something that already happened; XP is a bonus on top of the real
 * outcome, so a failure is logged and the caller continues without it.
 *
 * Callers that can award inside their transaction should use
 * awardDailyXpReward directly and keep it atomic.
 */
export const tryAwardDailyXpReward = async (
    executor: DbExecutor,
    userId: string,
    rewardType: DailyXpRewardType,
    localDate: string
): Promise<DailyXpRewardResult> => {
    try {
        return await awardDailyXpReward(executor, userId, rewardType, localDate);
    } catch (error) {
        console.error("Failed to award daily XP reward:", {
            userId,
            rewardType,
            localDate,
            error,
        });
        return noDailyXpReward(rewardType, localDate);
    }
};
