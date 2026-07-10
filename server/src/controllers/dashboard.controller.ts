import type { Request, Response } from "express";
import { and, desc, eq, gte, sql } from "drizzle-orm";

import { db } from "../db/index.js";
import { category, posts, postVotes, users } from "../db/schema.js";
import { workoutSessions } from "../db/workout.schema.js";

type DashboardRole = "admin" | "premium" | "freemium";

type CountRow = {
    count: number | string | null;
};

type TotalRow = {
    total: number | string | null;
};

type WorkoutSessionDateRow = {
    startedAt: Date;
    finishedAt: Date | null;
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const WORKOUT_FREE_DAYS_PER_WEEK = 2;
const DAYS_PER_WEEK = 7;

function readCount(rows: CountRow[]) {
    return Number(rows[0]?.count ?? 0);
}

function readTotal(rows: TotalRow[]) {
    return Number(rows[0]?.total ?? 0);
}

function toUtcDayNumber(date: Date) {
    return Math.floor(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / MS_PER_DAY);
}

function computeWorkoutStreak(sessions: WorkoutSessionDateRow[]) {
    // Workout streaks are daily, but up to two rest days preserve each 7-day streak window.
    const workoutDays = Array.from(
        new Set(
            sessions
                .map((session) => session.finishedAt ?? session.startedAt)
                .map((date) => toUtcDayNumber(date))
        )
    ).sort((a, b) => b - a);

    const latestWorkoutDay = workoutDays[0];

    if (latestWorkoutDay === undefined) {
        return 0;
    }

    const today = toUtcDayNumber(new Date());

    if (latestWorkoutDay < today - WORKOUT_FREE_DAYS_PER_WEEK) {
        return 0;
    }

    const workoutDaySet = new Set(workoutDays);
    const earliestWorkoutDay = workoutDays[workoutDays.length - 1] as number;
    let streakDays = 0;
    let daysInWindow = 0;
    let freeDaysUsed = 0;

    for (let day = latestWorkoutDay; day >= earliestWorkoutDay; day -= 1) {
        if (!workoutDaySet.has(day)) {
            freeDaysUsed += 1;

            if (freeDaysUsed > WORKOUT_FREE_DAYS_PER_WEEK) {
                break;
            }
        }

        streakDays += 1;
        daysInWindow += 1;

        if (daysInWindow === DAYS_PER_WEEK) {
            daysInWindow = 0;
            freeDaysUsed = 0;
        }
    }

    return streakDays;
}

async function getAdminStats() {
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);
    const thirtyDaysAgo = new Date(Date.now() - 30 * MS_PER_DAY);
    const userActivityAt = sql<Date>`coalesce(${users.lastActiveAt}, ${users.lastLoginAt})`;

    const [userRows, postRows, dailyActiveRows, monthlyActiveRows] = await Promise.all([
        db.select({ count: sql<number>`count(*)::int` }).from(users),
        db.select({ count: sql<number>`count(*)::int` }).from(posts),
        db
            .select({ count: sql<number>`count(*)::int` })
            .from(users)
            .where(gte(userActivityAt, startOfToday)),
        db
            .select({ count: sql<number>`count(*)::int` })
            .from(users)
            .where(gte(userActivityAt, thirtyDaysAgo)),
    ]);

    return {
        totalUsers: readCount(userRows),
        totalPosts: readCount(postRows),
        dailyActiveUsers: readCount(dailyActiveRows),
        monthlyActiveUsers: readCount(monthlyActiveRows),
    };
}

async function getUserStats(userId: string) {
    const [postRows, categoryRows, votesReceivedRows, votesSubmittedRows, sessionRows] = await Promise.all([
        db.select({ count: sql<number>`count(*)::int` }).from(posts).where(eq(posts.userId, userId)),
        db.select({ count: sql<number>`count(*)::int` }).from(category).where(eq(category.userid, userId)),
        db
            .select({ total: sql<number>`coalesce(sum(${posts.votes}), 0)::int` })
            .from(posts)
            .where(eq(posts.userId, userId)),
        db.select({ count: sql<number>`count(*)::int` }).from(postVotes).where(eq(postVotes.userId, userId)),
        db
            .select({
                startedAt: workoutSessions.startedAt,
                finishedAt: workoutSessions.finishedAt,
            })
            .from(workoutSessions)
            .where(and(eq(workoutSessions.userId, userId), eq(workoutSessions.status, "completed")))
            .orderBy(desc(workoutSessions.finishedAt), desc(workoutSessions.startedAt)),
    ]);

    return {
        totalPosts: readCount(postRows),
        totalCategories: readCount(categoryRows),
        totalVotes: readTotal(votesReceivedRows) + readCount(votesSubmittedRows),
        workoutStreak: computeWorkoutStreak(sessionRows),
    };
}

export async function getDashboardStats(req: Request, res: Response) {
    try {
        const userId = req.userId?.id;

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }

        const userRows = await db
            .select({
                id: users.id,
                role: users.role,
            })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);

        const user = userRows[0];

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found",
            });
        }

        const role = user.role as DashboardRole;
        const stats = role === "admin" ? await getAdminStats() : await getUserStats(user.id);

        return res.status(200).json({
            success: true,
            role,
            stats,
        });
    } catch (error) {
        console.error("Failed to fetch dashboard stats:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch dashboard stats",
        });
    }
}
