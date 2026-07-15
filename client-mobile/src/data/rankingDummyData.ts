import type { RankingPeriod } from "../types/types";

export type RankingListItem = {
    id: string;
    rank: number;
    username: string;
    xp: number;
};

const NAMES = [
    "AaravFit",
    "DiyaMoves",
    "KabirStrong",
    "MeeraActive",
    "RohanRuns",
    "AnayaLifts",
    "VivaanFit",
    "IshaWellness",
    "ArjunCore",
    "SaraSweats",
] as const;

const PERIOD_XP: Record<RankingPeriod, readonly number[]> = {
    daily: [120, 110, 98, 90, 82, 74, 66, 58, 50, 44],
    weekly: [840, 790, 735, 680, 625, 570, 515, 465, 410, 360],
    monthly: [3260, 3075, 2890, 2700, 2510, 2325, 2130, 1945, 1760, 1580],
};

export const DUMMY_CURRENT_USER_RANKING: Record<RankingPeriod, { rank: number; xp: number }> = {
    daily: { rank: 14, xp: 32 },
    weekly: { rank: 21, xp: 285 },
    monthly: { rank: 37, xp: 1240 },
};

export const getDummyRankingUsers = (period: RankingPeriod): RankingListItem[] =>
    NAMES.map((username, index) => ({
        id: `${period}-${index + 1}`,
        rank: index + 1,
        username,
        xp: PERIOD_XP[period][index] ?? 0,
    }));
