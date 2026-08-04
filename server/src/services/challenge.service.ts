import { and, countDistinct, eq, gte, inArray, lte, sql, sum } from "drizzle-orm";

import { db } from "../db/index.js";
import { dailyXpRewards, users } from "../db/schema.js";
import { foodDiary } from "../db/food.schema.js";
import { workoutDailySummaries } from "../db/workout.schema.js";
import {
    CHALLENGE_DEFINITIONS,
    evaluateChallengeClaim,
    getChallengeDefinition,
    getChallengePeriodKey,
    getWeekStartDateKey,
    type ChallengeCadence,
    type ChallengeId,
} from "./challenge.utils.js";

export class ChallengeError extends Error {
    constructor(
        message: string,
        readonly code: "unknown_challenge" | "incomplete" | "already_claimed"
    ) {
        super(message);
        this.name = "ChallengeError";
    }
}

export type ChallengeView = {
    id: ChallengeId;
    cadence: ChallengeCadence;
    title: string;
    description: string;
    target: number;
    progress: number;
    auraReward: number;
    claimed: boolean;
    claimable: boolean;
    periodKey: string;
};

const addDays = (dateKey: string, days: number) => {
    const [year, month, day] = dateKey.split("-").map(Number);
    const date = new Date(Date.UTC(year!, month! - 1, day!));
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
};

/**
 * Counts the activity behind every challenge for the given day and its week.
 * Progress is derived from what the user actually did, so it cannot be
 * inflated by the client: the claim endpoint recomputes it server side.
 */
const readChallengeProgress = async (userId: string, todayKey: string) => {
    const weekStart = getWeekStartDateKey(todayKey);
    const weekEnd = addDays(weekStart, 6);

    const [mealsToday, workoutsToday, mealDaysThisWeek, workoutsThisWeek] =
        await Promise.all([
            db
                .select({ value: countDistinct(foodDiary.id) })
                .from(foodDiary)
                .where(
                    and(
                        eq(foodDiary.userId, userId),
                        eq(foodDiary.diaryDate, todayKey)
                    )
                ),
            db
                .select({ value: sum(workoutDailySummaries.totalSessions) })
                .from(workoutDailySummaries)
                .where(
                    and(
                        eq(workoutDailySummaries.userId, userId),
                        eq(workoutDailySummaries.summaryDate, todayKey)
                    )
                ),
            db
                .select({ value: countDistinct(foodDiary.diaryDate) })
                .from(foodDiary)
                .where(
                    and(
                        eq(foodDiary.userId, userId),
                        gte(foodDiary.diaryDate, weekStart),
                        lte(foodDiary.diaryDate, weekEnd)
                    )
                ),
            db
                .select({ value: sum(workoutDailySummaries.totalSessions) })
                .from(workoutDailySummaries)
                .where(
                    and(
                        eq(workoutDailySummaries.userId, userId),
                        gte(workoutDailySummaries.summaryDate, weekStart),
                        lte(workoutDailySummaries.summaryDate, weekEnd)
                    )
                ),
        ]);

    const toCount = (rows: { value: unknown }[]) => Number(rows[0]?.value ?? 0) || 0;

    return {
        // Reaching this endpoint at all means the app was opened today.
        daily_login: 1,
        meal_log: toCount(mealsToday),
        workout_session: toCount(workoutsToday),
        weekly_meal_days: toCount(mealDaysThisWeek),
        weekly_workouts: toCount(workoutsThisWeek),
    } satisfies Record<ChallengeId, number>;
};

const readClaims = async (userId: string, todayKey: string) => {
    const weekStart = getWeekStartDateKey(todayKey);
    const rows = await db
        .select({
            rewardType: dailyXpRewards.rewardType,
            rewardDate: dailyXpRewards.rewardDate,
        })
        .from(dailyXpRewards)
        .where(
            and(
                eq(dailyXpRewards.userId, userId),
                inArray(dailyXpRewards.rewardDate, [todayKey, weekStart])
            )
        );

    return new Set(rows.map((row) => `${row.rewardType}:${row.rewardDate}`));
};

export const listChallenges = async (
    userId: string,
    todayKey: string
): Promise<ChallengeView[]> => {
    const [progress, claims] = await Promise.all([
        readChallengeProgress(userId, todayKey),
        readClaims(userId, todayKey),
    ]);

    return CHALLENGE_DEFINITIONS.map((definition) => {
        const periodKey = getChallengePeriodKey(definition, todayKey);
        const claimed = claims.has(`${definition.id}:${periodKey}`);
        const current = Math.min(progress[definition.id], definition.target);

        return {
            id: definition.id,
            cadence: definition.cadence,
            title: definition.title,
            description: definition.description,
            target: definition.target,
            progress: current,
            auraReward: definition.auraReward,
            claimed,
            claimable:
                evaluateChallengeClaim({
                    progress: progress[definition.id],
                    target: definition.target,
                    claimed,
                }) === "claimable",
            periodKey,
        };
    });
};

export type ChallengeClaimResult = {
    challenge: ChallengeView;
    auraAwarded: number;
    profile: { xp: number; level: number; xpForNextLevel: number } | null;
};

/**
 * Awards Aura for a completed challenge. Progress is recomputed here rather
 * than trusted from the request, and the insert relies on the existing
 * (user, type, date) unique index so two concurrent taps cannot double-award.
 */
export const claimChallenge = async (
    userId: string,
    challengeId: string,
    todayKey: string
): Promise<ChallengeClaimResult> => {
    const definition = getChallengeDefinition(challengeId);
    if (!definition) {
        throw new ChallengeError("Unknown challenge", "unknown_challenge");
    }

    const periodKey = getChallengePeriodKey(definition, todayKey);
    const progress = await readChallengeProgress(userId, todayKey);
    const current = progress[definition.id];

    if (current < definition.target) {
        throw new ChallengeError(
            "This challenge is not complete yet",
            "incomplete"
        );
    }

    const result = await db.transaction(async (tx) => {
        const inserted = await tx
            .insert(dailyXpRewards)
            .values({
                userId,
                rewardType: definition.id,
                rewardDate: periodKey,
                xpAwarded: definition.auraReward,
            })
            .onConflictDoNothing({
                target: [
                    dailyXpRewards.userId,
                    dailyXpRewards.rewardType,
                    dailyXpRewards.rewardDate,
                ],
            })
            .returning({ id: dailyXpRewards.id });

        if (inserted.length === 0) return null;

        const reward = definition.auraReward;
        const [updated] = await tx
            .update(users)
            .set({
                xp: sql`CASE WHEN ${users.xp} + ${reward} >= ${users.level} * 100
                             THEN (${users.xp} + ${reward}) - (${users.level} * 100)
                             ELSE ${users.xp} + ${reward} END`,
                level: sql`CASE WHEN ${users.xp} + ${reward} >= ${users.level} * 100
                                THEN ${users.level} + 1
                                ELSE ${users.level} END`,
            })
            .where(eq(users.id, userId))
            .returning({ xp: users.xp, level: users.level });

        return updated ?? null;
    });

    if (result === null) {
        throw new ChallengeError(
            "This reward has already been collected",
            "already_claimed"
        );
    }

    const challenges = await listChallenges(userId, todayKey);
    const challenge = challenges.find((item) => item.id === definition.id)!;

    return {
        challenge,
        auraAwarded: definition.auraReward,
        profile: {
            xp: result.xp,
            level: result.level,
            xpForNextLevel: result.level * 100,
        },
    };
};
