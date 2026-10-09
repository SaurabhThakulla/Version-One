import { and, eq, gte, sql } from "drizzle-orm";

import { db } from "../db/index.js";
import { workoutSessionSets, workoutSessions } from "../db/workout.schema.js";

/**
 * A user's completed workouts from the last `days` days: when each finished and
 * how much it moved (reps x weight over its completed sets).
 *
 * Exactly what the app's recovery score reads -- rest since the last workout
 * and the week's volume -- and nothing more, so another user's profile can
 * chart their recovery without exposing what they trained.
 */
export const RECENT_WORKOUT_DAYS = 14;

export type RecentWorkout = {
    finishedAt: string;
    totalVolume: number;
};

export async function getRecentWorkouts(
    userId: string,
    days = RECENT_WORKOUT_DAYS
): Promise<RecentWorkout[]> {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const finishedAt = sql<Date>`coalesce(${workoutSessions.finishedAt}, ${workoutSessions.startedAt})`;

    const rows = await db
        .select({
            finishedAt,
            totalVolume: sql<string>`coalesce(sum(${workoutSessionSets.reps} * ${workoutSessionSets.weight}) filter (where ${workoutSessionSets.isCompleted}), 0)`,
        })
        .from(workoutSessions)
        .leftJoin(workoutSessionSets, eq(workoutSessionSets.sessionId, workoutSessions.id))
        .where(and(
            eq(workoutSessions.userId, userId),
            eq(workoutSessions.status, "completed"),
            gte(finishedAt, since)
        ))
        .groupBy(workoutSessions.id);

    return rows.map((row) => ({
        finishedAt: new Date(row.finishedAt).toISOString(),
        totalVolume: Math.round(Number(row.totalVolume) * 100) / 100,
    }));
}
