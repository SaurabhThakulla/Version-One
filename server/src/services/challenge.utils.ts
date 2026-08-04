/**
 * Challenge definitions and the pure rules around them. Aura is never awarded
 * automatically: activity fills a challenge's progress, and the user claims it.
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

export type ChallengeDefinition = {
    id: ChallengeId;
    cadence: ChallengeCadence;
    title: string;
    description: string;
    /** Units of progress needed before the reward can be claimed. */
    target: number;
    auraReward: number;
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
    },
    {
        id: "meal_log",
        cadence: "daily",
        title: "Log a meal",
        description: "Add at least one meal to your diary",
        target: 1,
        auraReward: DAILY_AURA,
    },
    {
        id: "workout_session",
        cadence: "daily",
        title: "Train today",
        description: "Finish at least one workout",
        target: 1,
        auraReward: DAILY_AURA,
    },
    {
        id: "weekly_meal_days",
        cadence: "weekly",
        title: "Consistent week",
        description: "Log meals on 5 days this week",
        target: 5,
        auraReward: WEEKLY_AURA,
    },
    {
        id: "weekly_workouts",
        cadence: "weekly",
        title: "Three sessions",
        description: "Complete 3 workouts this week",
        target: 3,
        auraReward: WEEKLY_AURA,
    },
];

export const getChallengeDefinition = (id: string) =>
    CHALLENGE_DEFINITIONS.find((challenge) => challenge.id === id) ?? null;

export const isChallengeId = (value: string): value is ChallengeId =>
    getChallengeDefinition(value) !== null;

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
