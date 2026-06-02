import api from "./axios";

import type { UserRole } from "../types/user";

export type WeeklyDay = { day: string; count: number };

export type Profile = {
    id: string;
    username: string;
    email: string;
    role: UserRole;
    xp: number;
    level: number;
    xpForNextLevel: number;
    tasksDoneToday: number;
    currentStreak: number;
    longestStreak: number;
    weeklyActivity: WeeklyDay[];
    posts: { id: string; title: string; description: string; votes: number; createdAt: string; updatedAt: string }[];
};

export type ProfileResponse = { success: boolean; profile: Profile };

export const getProfile = async (token: string): Promise<ProfileResponse> => {
    const response = await api.get("/profile/me", {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};
