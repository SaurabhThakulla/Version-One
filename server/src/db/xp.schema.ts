import { check, date, integer, pgEnum, pgTable, timestamp, uniqueIndex, index, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

import { users } from "./schema.js";

/**
 * One row in daily_xp_rewards means that challenge is settled for that period,
 * either because the user collected it or because the sweep settled it once the
 * period closed. The unique index below is what keeps those two paths from
 * awarding the same period twice.
 *
 * Weekly challenges reuse this table by storing the week's start date in
 * reward_date, so the existing (user, type, date) unique index enforces one
 * claim per week exactly as it does per day.
 */
export const dailyXpRewardType = pgEnum("daily_xp_reward_type", [
    "daily_login",
    "workout_session",
    "meal_log",
    "weekly_meal_days",
    "weekly_workouts",
]);

export const dailyXpRewards = pgTable(
    "daily_xp_rewards",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        rewardType: dailyXpRewardType("reward_type").notNull(),
        rewardDate: date("reward_date").notNull(),
        xpAwarded: integer("xp_awarded").notNull().default(5),
        createdAt: timestamp("created_at").notNull().defaultNow(),
    },
    (table) => [
        uniqueIndex("daily_xp_rewards_user_type_date_idx").on(
            table.userId,
            table.rewardType,
            table.rewardDate
        ),
        index("daily_xp_rewards_user_date_idx").on(table.userId, table.rewardDate),
        check("daily_xp_rewards_xp_awarded_positive", sql`${table.xpAwarded} > 0`),
    ]
);
