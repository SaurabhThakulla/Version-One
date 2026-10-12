import api from "./axios";

import type { UserRole } from "../types/user";
import { getLocalDateKey } from "../utils/date";

export type AuraActivityRangeKey = "weekly" | "monthly" | "threeMonths" | "yearly";

export type AuraActivityPoint = {
    label: string;
    aura: number;
};

export type AuraActivityRange = {
    totalAura: number;
    points: AuraActivityPoint[];
};

export type ProfileAuraActivity = {
    weekly: AuraActivityRange;
    monthly: AuraActivityRange;
    threeMonths: AuraActivityRange | null;
    yearly: AuraActivityRange | null;
};

export type ProfileCatalogItem = {
    id: string;
    name: string;
    imageUrl: string;
    priceCoins: number;
};

export type ProfileMetric = {
    label: string;
    value: number;
    scoring?: "target" | "minimum" | "maximum" | "distribution";
    target?: number;
};

export type ProfileDetailMetrics = {
    metrics: ProfileMetric[];
    expandedMetrics: ProfileMetric[];
};

export type ProfileDetailTimeframe =
    | "last_week"
    | "last_month"
    | "last_3_months"
    | "last_year"
    | "lifetime";

export type ProfileDetailMetricsByTimeframe = Record<ProfileDetailTimeframe, ProfileDetailMetrics>;

export type Profile = {
    id: string;
    username: string;
    email: string;
    role: UserRole;
    avatarUrl: string | null;
    bannerUrl: string | null;
    activeFrame: ProfileCatalogItem | null;
    xp: number;
    level: number;
    isPrivate: boolean;
    /** Tutorial ids already finished or skipped. Missing on older servers. */
    completedTutorials?: string[];
    xpForNextLevel: number;
    currentStreak: number;
    longestStreak: number;
    streakResetsRemaining?: number;
    streakResetDate?: string;
    followersCount: number;
    followingCount: number;
    isFollowing: boolean;
    auraActivity: ProfileAuraActivity;
    exerciseDetail?: ProfileDetailMetrics;
    exerciseDetailsByTimeframe?: ProfileDetailMetricsByTimeframe;
    dietDetail?: ProfileDetailMetrics;
    dietDetailsByTimeframe?: ProfileDetailMetricsByTimeframe;
};

export type ProfileResponse = { success: boolean; profile: Profile };

// Another user's profile. Fields beyond the baseline are only present
// when `isAccessible` is true (public account or your own profile).
export type PublicProfile = {
    id: string;
    username: string;
    role: UserRole;
    avatarUrl: string | null;
    bannerUrl: string | null;
    activeFrame: ProfileCatalogItem | null;
    level: number;
    currentStreak: number;
    isPrivate: boolean;
    isOwnProfile: boolean;
    followersCount: number;
    followingCount: number;
    isFollowing: boolean;
    isAccessible: boolean;
    joinedAt: string;
    // Detailed stats require isAccessible.
    xp?: number;
    xpForNextLevel?: number;
    longestStreak?: number;
    auraActivity?: ProfileAuraActivity;
    /** Their completed workouts from the last 14 days: timing and volume only, for the recovery chart. */
    recentWorkouts?: Array<{ finishedAt: string; totalVolume: number }>;
    detailsUnlocked?: boolean;
    detailsLockReason?: "target_not_premium" | "viewer_not_premium" | null;
    // Whether the *viewer* (not the target) has an active coin pass, which gates
    // in-card detail tools so a freemium user can't unlock them via the own-profile path.
    viewerIsPremium?: boolean;
    exerciseDetail?: ProfileDetailMetrics;
    exerciseDetailsByTimeframe?: ProfileDetailMetricsByTimeframe;
    dietDetail?: ProfileDetailMetrics;
    dietDetailsByTimeframe?: ProfileDetailMetricsByTimeframe;
};

export type PublicProfileResponse = { success: boolean; profile: PublicProfile };

export type PrivacyResponse = { success: boolean; message: string; isPrivate: boolean };

export type DeleteAccountResponse = { success: boolean; message: string };

export type UpdateProfilePayload = {
    username: string;
    email: string;
};

export type UpdateProfileResponse = {
    success: boolean;
    message: string;
    user: {
        id: string;
        username: string;
        email: string;
        role: UserRole;
    };
    profile: {
        avatarUrl: string | null;
        bannerUrl: string | null;
        activeFrame: ProfileCatalogItem | null;
    };
};

export type ProfileImagePayload = {
    image: string;
    mimeType?: string;
};

export type ProfileCustomizationResponse = {
    success: boolean;
    message: string;
    profile: {
        avatarUrl: string | null;
        bannerUrl: string | null;
        activeFrame: ProfileCatalogItem | null;
    };
};

export const getProfile = async (token: string): Promise<ProfileResponse> => {
    const response = await api.get("/profile/me", {
        params: { date: getLocalDateKey() },
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const getUserProfile = async (
    token: string,
    userId: string
): Promise<PublicProfileResponse> => {
    const response = await api.get(`/profile/${userId}`, {
        params: { date: getLocalDateKey() },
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

export type TutorialProgressResponse = {
    success: boolean;
    completedTutorials: string[];
};

export const updateTutorialProgress = async (
    token: string,
    tutorialId: string,
    completed: boolean
): Promise<TutorialProgressResponse> => {
    const response = await api.patch(
        "/profile/me/tutorials",
        { tutorialId, completed },
        { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
};

export const deleteAccount = async (
    token: string
): Promise<DeleteAccountResponse> => {
    const response = await api.delete("/profile/me", {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const updateProfile = async (
    token: string,
    data: UpdateProfilePayload
): Promise<UpdateProfileResponse> => {
    const response = await api.patch("/profile/me", data, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const uploadProfileAvatar = async (
    token: string,
    data: ProfileImagePayload
): Promise<ProfileCustomizationResponse> => {
    const response = await api.post("/profile/avatar", data, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const removeProfileAvatar = async (
    token: string
): Promise<ProfileCustomizationResponse> => {
    const response = await api.delete("/profile/avatar", {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const uploadProfileBanner = async (
    token: string,
    data: ProfileImagePayload
): Promise<ProfileCustomizationResponse> => {
    const response = await api.post("/profile/banner", data, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const equipProfileBanner = async (
    token: string,
    bannerId: string | null
): Promise<ProfileCustomizationResponse> => {
    const response = await api.post(
        "/profile/banner/equip",
        { bannerId },
        { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
};

export const equipProfileFrame = async (
    token: string,
    frameId: string | null
): Promise<ProfileCustomizationResponse> => {
    const response = await api.post(
        "/profile/frame/equip",
        { frameId },
        { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
};
