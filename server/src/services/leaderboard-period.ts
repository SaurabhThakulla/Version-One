export const LEADERBOARD_PERIODS = ["daily", "weekly", "monthly"] as const;

export type LeaderboardPeriod = (typeof LEADERBOARD_PERIODS)[number];

export type LeaderboardWindow = {
    start: Date;
    end: Date;
    startDateKey: string;
    endDateKey: string;
    cacheKey: string;
};

const toDateKey = (date: Date) => date.toISOString().slice(0, 10);

/**
 * Leaderboards reset at 00:00 UTC so every athlete competes in the same window.
 * Weekly windows run Sunday-to-Sunday, and the end is exclusive so timestamp
 * and date-column filters stay consistent.
 */
export function getLeaderboardWindow(
    period: LeaderboardPeriod,
    now: Date = new Date()
): LeaderboardWindow {
    const start = new Date(Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate()
    ));

    if (period === "weekly") {
        const daysSinceSunday = start.getUTCDay();
        start.setUTCDate(start.getUTCDate() - daysSinceSunday);
    } else if (period === "monthly") {
        start.setUTCDate(1);
    }

    const end = new Date(start);
    if (period === "daily") {
        end.setUTCDate(end.getUTCDate() + 1);
    } else if (period === "weekly") {
        end.setUTCDate(end.getUTCDate() + 7);
    } else {
        end.setUTCMonth(end.getUTCMonth() + 1);
    }

    const startDateKey = toDateKey(start);
    const endDateKey = toDateKey(end);

    return {
        start,
        end,
        startDateKey,
        endDateKey,
        cacheKey: `${period}:${startDateKey}`,
    };
}
