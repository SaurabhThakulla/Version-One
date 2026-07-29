import api from "./axios";

import type { ProfileCatalogItem } from "./profile";
import type { UserRole } from "../types/user";

export type FollowKind = "followers" | "following";

export type FollowSummary = {
    success: boolean;
    message: string;
    followersCount: number;
    followingCount: number;
    isFollowing: boolean;
};

export type FollowUser = {
    userId: string;
    username: string;
    role: UserRole;
    avatarUrl: string | null;
    activeFrame: ProfileCatalogItem | null;
};

export type FollowListResponse = {
    success: boolean;
    message: string;
    users: FollowUser[];
    nextCursor: string | null;
    hasNextPage: boolean;
};

export type FollowSuggestionsResponse = {
    success: boolean;
    message: string;
    users: FollowUser[];
};

export const getFollowSuggestions = async (
    token: string,
    seed: string,
    limit = 5
): Promise<FollowSuggestionsResponse> => {
    const response = await api.get("/follows/suggestions", {
        params: { seed, limit },
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const followUser = async (token: string, userId: string): Promise<FollowSummary> => {
    const response = await api.post(`/follows/${userId}`, undefined, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const unfollowUser = async (token: string, userId: string): Promise<FollowSummary> => {
    const response = await api.delete(`/follows/${userId}`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const getFollowList = async (
    token: string,
    userId: string,
    kind: FollowKind,
    cursor?: string | null
): Promise<FollowListResponse> => {
    const response = await api.get(`/follows/${userId}/${kind}`, {
        params: { limit: 30, ...(cursor ? { cursor } : {}) },
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};
