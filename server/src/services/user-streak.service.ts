import { and, asc, eq, gt, gte, lt, sql } from "drizzle-orm";

import { db } from "../db/index.js";
import { foodDiary } from "../db/food.schema.js";
import {
    tasklogs,
    userStreakDays,
    userStreakStats,
} from "../db/schema.js";
import { workoutDailySummaries } from "../db/workout.schema.js";
import { resolveDateKey } from "../utils/date.js";

type StreakExecutor = typeof db;

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const getDateRange = (dateKey: string) => {
    const start = new Date(`${dateKey}T00:00:00.000Z`);
    const end = new Date(start.getTime() + ONE_DAY_MS);
    return { start, end };
};

const dateNumber = (dateKey: string) =>
    Math.floor(Date.parse(`${dateKey}T00:00:00.000Z`) / ONE_DAY_MS);

export const calculateStreakStats = (dateKeys: string[]) => {
    const orderedDates = Array.from(new Set(dateKeys)).sort();
    let currentStreak = 0;
    let longestStreak = 0;
    let previousDay: number | null = null;

    for (const dateKey of orderedDates) {
        const currentDay = dateNumber(dateKey);
        currentStreak = previousDay !== null && currentDay === previousDay + 1
            ? currentStreak + 1
            : 1;
        longestStreak = Math.max(longestStreak, currentStreak);
        previousDay = currentDay;
    }

    return {
        currentStreak,
        longestStreak,
        lastQualifiedDate: orderedDates.at(-1) ?? null,
    };
};

const rebuildUserStreakStats = async (
    executor: StreakExecutor,
    userId: string
) => {
    const days = await executor
        .select({ streakDate: userStreakDays.streakDate })
        .from(userStreakDays)
        .where(eq(userStreakDays.userId, userId))
        .orderBy(asc(userStreakDays.streakDate));

    const { currentStreak, longestStreak, lastQualifiedDate } = calculateStreakStats(
        days.map((row) => row.streakDate)
    );

    await executor
        .insert(userStreakStats)
        .values({
            userId,
            currentStreak,
            longestStreak,
            lastQualifiedDate,
        })
        .onConflictDoUpdate({
            target: userStreakStats.userId,
            set: {
                currentStreak,
                longestStreak,
                lastQualifiedDate,
                updatedAt: new Date(),
            },
        });
};

export const syncUserDailyStreakInTransaction = async (
    executor: StreakExecutor,
    userId: string,
    rawDate: string
) => {
    const dateKey = resolveDateKey(rawDate);
    const { start, end } = getDateRange(dateKey);

    // Serialize streak rebuilds for one user while allowing different users to
    // update concurrently. The caller must provide a transaction executor.
    await executor.execute(
        sql`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))`
    );

    const [taskActivity] = await executor
        .select({ id: tasklogs.id })
        .from(tasklogs)
        .where(and(
            eq(tasklogs.userId, userId),
            gte(tasklogs.createdAt, start),
            lt(tasklogs.createdAt, end)
        ))
        .limit(1);
    const [workoutActivity] = await executor
        .select({ id: workoutDailySummaries.id })
        .from(workoutDailySummaries)
        .where(and(
            eq(workoutDailySummaries.userId, userId),
            eq(workoutDailySummaries.summaryDate, dateKey),
            gt(workoutDailySummaries.totalSessions, 0)
        ))
        .limit(1);
    const [foodActivity] = await executor
        .select({ id: foodDiary.id })
        .from(foodDiary)
        .where(and(
            eq(foodDiary.userId, userId),
            eq(foodDiary.diaryDate, dateKey)
        ))
        .limit(1);

    if (taskActivity && workoutActivity && foodActivity) {
        await executor
            .insert(userStreakDays)
            .values({ userId, streakDate: dateKey })
            .onConflictDoNothing();
    } else {
        await executor
            .delete(userStreakDays)
            .where(and(
                eq(userStreakDays.userId, userId),
                eq(userStreakDays.streakDate, dateKey)
            ));
    }

    await rebuildUserStreakStats(executor, userId);
};

export const syncUserDailyStreak = async (userId: string, dateKey: string) =>
    db.transaction(async (tx) =>
        syncUserDailyStreakInTransaction(
            tx as unknown as StreakExecutor,
            userId,
            dateKey
        )
    );

export const getUserStreak = async (
    userId: string,
    rawCurrentDate?: string
) => {
    const currentDate = resolveDateKey(rawCurrentDate);
    const currentDay = dateNumber(currentDate);
    const [stats] = await db
        .select({
            currentStreak: userStreakStats.currentStreak,
            longestStreak: userStreakStats.longestStreak,
            lastQualifiedDate: userStreakStats.lastQualifiedDate,
        })
        .from(userStreakStats)
        .where(eq(userStreakStats.userId, userId))
        .limit(1);

    if (!stats) {
        return { currentStreak: 0, longestStreak: 0 };
    }

    const lastQualifiedDay = stats.lastQualifiedDate
        ? dateNumber(stats.lastQualifiedDate)
        : null;
    const isCurrent = lastQualifiedDay !== null
        && (lastQualifiedDay === currentDay || lastQualifiedDay === currentDay - 1);

    return {
        currentStreak: isCurrent ? stats.currentStreak : 0,
        longestStreak: stats.longestStreak,
    };
};
