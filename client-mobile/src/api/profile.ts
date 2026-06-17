import api from "./axios";

import type { UserRole } from "../types/user";

export type WeeklyDay = { day: string; count: number };

export type ProfilePost = {
    id: string;
    title: string;
    description: string;
    votes: number;
    createdAt: string;
    updatedAt: string;
};

export type Profile = {
    id: string;
    username: string;
    email: string;
    role: UserRole;
    xp: number;
    level: number;
    isPrivate: boolean;
    xpForNextLevel: number;
    tasksDoneToday: number;
    currentStreak: number;
    longestStreak: number;
    weeklyActivity: WeeklyDay[];
    posts: ProfilePost[];
};

export type ProfileResponse = { success: boolean; profile: Profile };

// Another user's profile. Fields beyond the baseline are only present
// when `isAccessible` is true (public account or your own profile).
export type PublicProfile = {
    id: string;
    username: string;
    role: UserRole;
    level: number;
    currentStreak: number;
    isPrivate: boolean;
    isOwnProfile: boolean;
    isAccessible: boolean;
    joinedAt: string;
    // Present only when isAccessible
    xp?: number;
    xpForNextLevel?: number;
    longestStreak?: number;
    tasksDoneToday?: number;
    weeklyActivity?: WeeklyDay[];
    posts?: ProfilePost[];
};

export type PublicProfileResponse = { success: boolean; profile: PublicProfile };

export type PrivacyResponse = { success: boolean; message: string; isPrivate: boolean };

export const getProfile = async (token: string): Promise<ProfileResponse> => {
    const response = await api.get("/profile/me", {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const getUserProfile = async (
    token: string,
    userId: string
): Promise<PublicProfileResponse> => {
    const response = await api.get(`/profile/${userId}`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const updatePrivacy = async (
    token: string,
    isPrivate: boolean
): Promise<PrivacyResponse> => {
    const response = await api.patch(
        "/profile/me/privacy",
        { isPrivate },
        { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
};
