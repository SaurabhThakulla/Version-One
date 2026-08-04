import { and, countDistinct, eq, gte, inArray, lte, sql, sum } from "drizzle-orm";

import { db } from "../db/index.js";
import { dailyXpRewards, users } from "../db/schema.js";
import { foodDiary } from "../db/food.schema.js";
import { workoutDailySummaries } from "../db/workout.schema.js";
import {
    addDaysToDateKey,
    CHALLENGE_DEFINITIONS,
    evaluateChallengeClaim,
    getChallengeDefinition,
    getChallengePeriodKey,
    getWeekStartDateKey,
    planChallengeSweep,
    type ChallengeCadence,
    type ChallengeDefinition,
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

type ChallengeExecutor = typeof db;

/**
 * Writes the claim row and moves the Aura onto the user in one step. The insert
 * leans on the (user, type, date) unique index, so a manual collect racing the
 * automatic sweep can never award the same period twice. Returns null when the
 * period was already settled.
 */
const awardChallengeAura = async (
    executor: ChallengeExecutor,
    userId: string,
    definition: ChallengeDefinition,
    periodKey: string
) => {
    const inserted = await executor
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
    const [updated] = await executor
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
};

/**
 * Counts the activity behind every challenge for the given day and its week.
 * Progress is derived from what the user actually did, so it cannot be
 * inflated by the client: the claim endpoint recomputes it server side.
 */
const readChallengeProgress = async (userId: string, todayKey: string) => {
    const weekStart = getWeekStartDateKey(todayKey);
    const weekEnd = addDaysToDateKey(weekStart, 6);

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

/**
 * Per-day activity across a whole window, in the units the challenge targets
 * are measured in. Two grouped queries cover every closed period at once, so a
 * sweep costs the same whether it settles one day or two weeks.
 */
const readActivityByDay = async (
    userId: string,
    windowStart: string,
    windowEnd: string
) => {
    const [mealRows, workoutRows] = await Promise.all([
        db
            .select({
                dateKey: foodDiary.diaryDate,
                value: countDistinct(foodDiary.id),
            })
            .from(foodDiary)
            .where(
                and(
                    eq(foodDiary.userId, userId),
                    gte(foodDiary.diaryDate, windowStart),
                    lte(foodDiary.diaryDate, windowEnd)
                )
            )
            .groupBy(foodDiary.diaryDate),
        db
            .select({
                dateKey: workoutDailySummaries.summaryDate,
                value: sum(workoutDailySummaries.totalSessions),
            })
            .from(workoutDailySummaries)
            .where(
                and(
                    eq(workoutDailySummaries.userId, userId),
                    gte(workoutDailySummaries.summaryDate, windowStart),
                    lte(workoutDailySummaries.summaryDate, windowEnd)
                )
            )
            .groupBy(workoutDailySummaries.summaryDate),
    ]);

    const toMap = (rows: { dateKey: string; value: unknown }[]) =>
        new Map(rows.map((row) => [row.dateKey, Number(row.value ?? 0) || 0]));

    return { meals: toMap(mealRows), workouts: toMap(workoutRows) };
};

type DayActivity = Awaited<ReturnType<typeof readActivityByDay>>;

const sumWeek = (byDay: Map<string, number>, weekStart: string) => {
    let total = 0;
    for (let offset = 0; offset < 7; offset += 1) {
        total += byDay.get(addDaysToDateKey(weekStart, offset)) ?? 0;
    }
    return total;
};

const countWeekDaysWithActivity = (
    byDay: Map<string, number>,
    weekStart: string
) => {
    let days = 0;
    for (let offset = 0; offset < 7; offset += 1) {
        if ((byDay.get(addDaysToDateKey(weekStart, offset)) ?? 0) > 0) days += 1;
    }
    return days;
};

const readClosedPeriodProgress = (
    activity: DayActivity,
    definition: ChallengeDefinition,
    periodKey: string
) => {
    switch (definition.id) {
        // The watermark day is the proof the app was opened, so reaching here
        // for that day already means the challenge was complete.
        case "daily_login":
            return 1;
        case "meal_log":
            return activity.meals.get(periodKey) ?? 0;
        case "workout_session":
            return activity.workouts.get(periodKey) ?? 0;
        case "weekly_meal_days":
            return countWeekDaysWithActivity(activity.meals, periodKey);
        case "weekly_workouts":
            return sumWeek(activity.workouts, periodKey);
    }
};

/**
 * Collects the Aura the user earned but never tapped for, once the period it
 * belonged to has closed. Nothing in the current day or week is touched, so the
 * collect button still owns everything that is live.
 */
const sweepUncollectedAura = async (userId: string, todayKey: string) => {
    const [current] = await db
        .select({ lastSeenDateKey: users.lastChallengeSeenDate })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

    if (!current) return 0;

    const plan = planChallengeSweep({
        lastSeenDateKey: current.lastSeenDateKey,
        todayKey,
    });

    const pending: { definition: ChallengeDefinition; periodKey: string }[] = [];

    if (plan.dailyDateKeys.length > 0) {
        // Weekly periods need their whole week, which can start before the
        // first unsettled day.
        const firstWeekStart = plan.weekStartKeys[0];
        const firstDay = plan.dailyDateKeys[0]!;
        const windowStart =
            firstWeekStart && firstWeekStart < firstDay ? firstWeekStart : firstDay;
        const windowEnd = plan.dailyDateKeys[plan.dailyDateKeys.length - 1]!;

        const [activity, settled] = await Promise.all([
            readActivityByDay(userId, windowStart, windowEnd),
            db
                .select({
                    rewardType: dailyXpRewards.rewardType,
                    rewardDate: dailyXpRewards.rewardDate,
                })
                .from(dailyXpRewards)
                .where(
                    and(
                        eq(dailyXpRewards.userId, userId),
                        gte(dailyXpRewards.rewardDate, windowStart),
                        lte(dailyXpRewards.rewardDate, windowEnd)
                    )
                ),
        ]);

        const alreadySettled = new Set(
            settled.map((row) => `${row.rewardType}:${row.rewardDate}`)
        );

        for (const definition of CHALLENGE_DEFINITIONS) {
            const periodKeys =
                definition.cadence === "weekly"
                    ? plan.weekStartKeys
                    : // Opening the app leaves no row behind, so a challenge
                      // that depends on it can only be settled for the day we
                      // hold a watermark for.
                      definition.sweepSource === "app_open"
                        ? plan.loginDateKey
                            ? [plan.loginDateKey]
                            : []
                        : plan.dailyDateKeys;

            for (const periodKey of periodKeys) {
                if (alreadySettled.has(`${definition.id}:${periodKey}`)) continue;
                const progress = readClosedPeriodProgress(
                    activity,
                    definition,
                    periodKey
                );
                if (progress < definition.target) continue;
                pending.push({ definition, periodKey });
            }
        }
    }

    if (pending.length > 0) {
        // One transaction, awarded one reward at a time so each keeps the
        // single level-up semantics a manual collect has.
        await db.transaction(async (tx) => {
            for (const { definition, periodKey } of pending) {
                await awardChallengeAura(
                    tx as unknown as ChallengeExecutor,
                    userId,
                    definition,
                    periodKey
                );
            }
        });
    }

    // Only moves forward once the sweep succeeded, so a failure retries on the
    // next request instead of silently dropping the Aura.
    if (current.lastSeenDateKey !== todayKey) {
        await db
            .update(users)
            .set({ lastChallengeSeenDate: todayKey })
            .where(eq(users.id, userId));
    }

    return pending.length;
};

const readChallengeViews = async (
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

/**
 * The user's live challenges, after settling anything they earned but never
 * collected in a period that has since closed.
 *
 * The sweep is best-effort: it must never keep a user from seeing their
 * challenges, and leaving the watermark untouched means a failed sweep is
 * simply retried on the next request.
 */
export const listChallenges = async (
    userId: string,
    todayKey: string
): Promise<ChallengeView[]> => {
    try {
        await sweepUncollectedAura(userId, todayKey);
    } catch (error) {
        console.error("Failed to sweep uncollected Aura:", error);
    }

    return readChallengeViews(userId, todayKey);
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

    const result = await db.transaction(async (tx) =>
        awardChallengeAura(
            tx as unknown as ChallengeExecutor,
            userId,
            definition,
            periodKey
        )
    );

    if (result === null) {
        throw new ChallengeError(
            "This reward has already been collected",
            "already_claimed"
        );
    }

    // Reads the views directly: the sweep only ever settles closed periods, and
    // this request has just settled a live one.
    const challenges = await readChallengeViews(userId, todayKey);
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
