/**
 * Challenge definitions and the pure rules around them. Activity fills a
 * challenge's progress and the user collects it; anything left uncollected when
 * the period ends is swept up automatically so Aura is never lost by ignoring
 * the button.
 *
 * Kept free of database imports so the period maths and claim rules stay
 * directly testable.
 */
export type ChallengeId =
    | "daily_login"
    | "meal_log"
    | "workout_session"
    | "weekly_meal_days"
    | "weekly_workouts";

export type ChallengeCadence = "daily" | "weekly";

/**
 * Where a challenge's progress can be read back from once its period has
 * closed. "stored_activity" challenges are recomputed from the rows the user
 * left behind (diary entries, workout summaries), so any past period can be
 * settled. Opening the app leaves no such trace, so "app_open" challenges can
 * only be settled for a day we hold a watermark for.
 */
export type ChallengeSweepSource = "stored_activity" | "app_open";

export type ChallengeDefinition = {
    id: ChallengeId;
    cadence: ChallengeCadence;
    title: string;
    description: string;
    /** Units of progress needed before the reward can be claimed. */
    target: number;
    auraReward: number;
    sweepSource: ChallengeSweepSource;
};

// Daily rewards stay at 5 Aura, matching what the old automatic award granted,
// so existing Aura totals and leaderboard pacing stay comparable. Weekly
// challenges are worth five dailies.
const DAILY_AURA = 5;
const WEEKLY_AURA = 25;

export const CHALLENGE_DEFINITIONS: readonly ChallengeDefinition[] = [
    {
        id: "daily_login",
        cadence: "daily",
        title: "Show up",
        description: "Open Aurax Fit today",
        target: 1,
        auraReward: DAILY_AURA,
        sweepSource: "app_open",
    },
    {
        id: "meal_log",
        cadence: "daily",
        title: "Log a meal",
        description: "Add at least one meal to your diary",
        target: 1,
        auraReward: DAILY_AURA,
        sweepSource: "stored_activity",
    },
    {
        id: "workout_session",
        cadence: "daily",
        title: "Train today",
        description: "Finish at least one workout",
        target: 1,
        auraReward: DAILY_AURA,
        sweepSource: "stored_activity",
    },
    {
        id: "weekly_meal_days",
        cadence: "weekly",
        title: "Consistent week",
        description: "Log meals on 5 days this week",
        target: 5,
        auraReward: WEEKLY_AURA,
        sweepSource: "stored_activity",
    },
    {
        id: "weekly_workouts",
        cadence: "weekly",
        title: "Three sessions",
        description: "Complete 3 workouts this week",
        target: 3,
        auraReward: WEEKLY_AURA,
        sweepSource: "stored_activity",
    },
];

export const getChallengeDefinition = (id: string) =>
    CHALLENGE_DEFINITIONS.find((challenge) => challenge.id === id) ?? null;

export const isChallengeId = (value: string): value is ChallengeId =>
    getChallengeDefinition(value) !== null;

export const addDaysToDateKey = (dateKey: string, days: number) => {
    const [year, month, day] = dateKey.split("-").map(Number);
    if (!year || !month || !day) {
        throw new Error(`Invalid date key: ${dateKey}`);
    }

    const date = new Date(Date.UTC(year, month - 1, day));
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
};

/**
 * Monday-start week, matching how the app presents "this week" elsewhere.
 * Operates on the caller's already-resolved local date key so a user near
 * midnight is not moved into a different week by the server's timezone.
 */
export const getWeekStartDateKey = (dateKey: string) => {
    const [year, month, day] = dateKey.split("-").map(Number);
    if (!year || !month || !day) {
        throw new Error(`Invalid date key: ${dateKey}`);
    }

    const date = new Date(Date.UTC(year, month - 1, day));
    // getUTCDay: 0 = Sunday, so shift Sunday back a full six days.
    const weekday = date.getUTCDay();
    const daysSinceMonday = weekday === 0 ? 6 : weekday - 1;
    date.setUTCDate(date.getUTCDate() - daysSinceMonday);
    return date.toISOString().slice(0, 10);
};

/** The reward_date a claim is recorded against for a given challenge. */
export const getChallengePeriodKey = (
    definition: ChallengeDefinition,
    todayKey: string
) => (definition.cadence === "weekly" ? getWeekStartDateKey(todayKey) : todayKey);

export type ChallengeClaimability =
    | "claimable"
    | "incomplete"
    | "already_claimed";

export const evaluateChallengeClaim = (input: {
    progress: number;
    target: number;
    claimed: boolean;
}): ChallengeClaimability => {
    if (input.claimed) return "already_claimed";
    return input.progress >= input.target ? "claimable" : "incomplete";
};

/**
 * How far back a sweep reaches. Bounds the work one request can do when a user
 * returns after a long absence; periods older than this stay uncollected.
 */
export const CHALLENGE_SWEEP_LOOKBACK_DAYS = 14;

export type ChallengeSweepPlan = {
    /** Closed days whose stored-activity challenges should be settled. */
    dailyDateKeys: string[];
    /** Closed weeks whose weekly challenges should be settled. */
    weekStartKeys: string[];
    /**
     * The one closed day we can prove the app was opened on, so daily_login can
     * be settled for it. Null when there is nothing provable to settle.
     */
    loginDateKey: string | null;
};

const emptySweepPlan = (): ChallengeSweepPlan => ({
    dailyDateKeys: [],
    weekStartKeys: [],
    loginDateKey: null,
});

/**
 * Works out which finished periods still owe the user Aura, given the last day
 * they were served their challenge list.
 *
 * A missing watermark means we have never served this user before, so no day is
 * provably theirs yet and nothing is swept: existing users pick a watermark up
 * on their next request rather than being retro-awarded in bulk on deploy.
 */
export const planChallengeSweep = ({
    lastSeenDateKey,
    todayKey,
    lookbackDays = CHALLENGE_SWEEP_LOOKBACK_DAYS,
}: {
    lastSeenDateKey: string | null;
    todayKey: string;
    lookbackDays?: number;
}): ChallengeSweepPlan => {
    // `>=` also covers a clock or timezone shift that moves a user backwards:
    // the current period is still open, so there is nothing to settle.
    if (!lastSeenDateKey || lastSeenDateKey >= todayKey) return emptySweepPlan();

    const oldestSweepable = addDaysToDateKey(todayKey, -Math.max(0, lookbackDays));
    const windowStart =
        lastSeenDateKey > oldestSweepable ? lastSeenDateKey : oldestSweepable;
    if (windowStart >= todayKey) return emptySweepPlan();

    const dailyDateKeys: string[] = [];
    for (
        let dateKey = windowStart;
        dateKey < todayKey;
        dateKey = addDaysToDateKey(dateKey, 1)
    ) {
        dailyDateKeys.push(dateKey);
    }

    // A week is only settled once the user has moved past it, so the week in
    // progress keeps its collect button.
    const currentWeekStart = getWeekStartDateKey(todayKey);
    const weekStartKeys = [
        ...new Set(dailyDateKeys.map((dateKey) => getWeekStartDateKey(dateKey))),
    ].filter((weekStart) => weekStart < currentWeekStart);

    return {
        dailyDateKeys,
        weekStartKeys,
        loginDateKey:
            lastSeenDateKey >= oldestSweepable ? lastSeenDateKey : null,
    };
};
