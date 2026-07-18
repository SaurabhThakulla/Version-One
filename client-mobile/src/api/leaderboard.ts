import api from "./axios";
import type { ProfileCatalogItem } from "./profile";
import type { RankingPeriod } from "../types/types";

export type LeaderboardEntry = {
    userId: string;
    username: string;
    avatarUrl: string | null;
    bannerUrl: string | null;
    activeFrame: ProfileCatalogItem | null;
    rank: number;
    aura: number;
};

export type LeaderboardPeriodSnapshot = {
    period: RankingPeriod;
    windowStart: string;
    windowEnd: string;
    nextResetAt: string;
    leaders: LeaderboardEntry[];
    currentUser: LeaderboardEntry;
};

export type LeaderboardResponse = {
    success: boolean;
    generatedAt: string;
    data: Record<RankingPeriod, LeaderboardPeriodSnapshot>;
};

export async function getLeaderboard(token: string): Promise<LeaderboardResponse> {
    const response = await api.get("/leaderboard", {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
}
