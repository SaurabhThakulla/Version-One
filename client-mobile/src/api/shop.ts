import api from "./axios";

import type { ProfileCatalogItem } from "./profile";
import type { UserRole } from "../types/user";

export type MonthlyPurchaseLimit = {
    allowed: boolean;
    status: "available" | "pending" | "purchased";
    resetAt: string;
    usedAt: string | null;
};

export type MembershipPlan = {
    id: string;
    title: string;
    priceMinor: number;
    currency: string;
    priceCoins: number;
    durationDays: number;
    benefits: string[];
    badge: string | null;
    monthlyPurchaseLimit: MonthlyPurchaseLimit | null;
};

export type ShopBanner = {
    id: string;
    title: string;
    subtitle: string;
    priceCoins: number;
    assetKey: string | null;
    imageUrl: string | null;
    owned: boolean;
};

export type ProfileShopItem = ProfileCatalogItem & {
    owned: boolean;
};

export type CoinPass = {
    id: string;
    title: string;
    priceCoins: number;
    durationDays: number;
    monthlyPurchaseLimit: MonthlyPurchaseLimit | null;
};

export type ActiveSubscription = {
    id: string;
    planId: string;
    status: "active";
    startsAt: string;
    endsAt: string;
    autoRenew: boolean;
};

export type Shop = {
    userRole: UserRole;
    cashCheckoutEnabled: boolean;
    wallet: {
        balance: number;
    };
    adReward: {
        rewardCoins: number;
        dailyLimit: number;
        watchedToday: number;
        remainingToday: number;
        resetAt: string;
        verificationMode: AdRewardVerificationMode;
    };
    membershipPlans: MembershipPlan[];
    coinPasses: CoinPass[];
    banners: ShopBanner[];
    activeSubscription: ActiveSubscription | null;
};

export type AdRewardVerificationMode = "client" | "ssv";

export type AdRewardSessionResponse = {
    success: boolean;
    verificationMode: AdRewardVerificationMode;
    serverSideVerificationOptions?: {
        userId: string;
        customData: string;
    };
};

export type ShopResponse = {
    success: boolean;
    shop: Shop;
};

export type ShopMutationResponse = ShopResponse & {
    message: string;
};

export type ProfileFramesResponse = {
    success: boolean;
    userRole: UserRole;
    frames: ProfileShopItem[];
};

export type ProfileFrameMutationResponse = ProfileFramesResponse & {
    message: string;
};

export type MembershipOrderResponse = {
    success: boolean;
    message: string;
    order: {
        id: string;
        planId: string;
        status: "pending" | "paid" | "failed" | "cancelled";
        amountMinor: number;
        currency: string;
        createdAt: string;
    };
};

export const getShop = async (token: string): Promise<ShopResponse> => {
    const response = await api.get("/shop", {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
};

export const claimAdReward = async (
    token: string,
    idempotencyKey: string
): Promise<ShopMutationResponse> => {
    const response = await api.post(
        "/shop/rewards/ads/claim",
        { idempotencyKey },
        { headers: { Authorization: `Bearer ${token}` } }
    );

    return response.data;
};

export const createAdRewardSession = async (
    token: string
): Promise<AdRewardSessionResponse> => {
    const response = await api.post(
        "/shop/rewards/ads/session",
        {},
        { headers: { Authorization: `Bearer ${token}` } }
    );

    return response.data;
};

export const purchaseBanner = async (
    token: string,
    bannerId: string,
    idempotencyKey: string
): Promise<ShopMutationResponse> => {
    const response = await api.post(
        `/shop/banners/${bannerId}/purchase`,
        { idempotencyKey },
        { headers: { Authorization: `Bearer ${token}` } }
    );

    return response.data;
};

export const purchaseMembershipWithCoins = async (
    token: string,
    planId: string,
    idempotencyKey: string
): Promise<ShopMutationResponse> => {
    const response = await api.post(
        `/shop/memberships/${planId}/purchase`,
        { idempotencyKey },
        { headers: { Authorization: `Bearer ${token}` } }
    );

    return response.data;
};

export const createMembershipOrder = async (
    token: string,
    planId: string,
    idempotencyKey: string
): Promise<MembershipOrderResponse> => {
    const response = await api.post(
        `/shop/memberships/${planId}/orders`,
        { idempotencyKey },
        { headers: { Authorization: `Bearer ${token}` } }
    );

    return response.data;
};

export const getProfileFrames = async (
    token: string
): Promise<ProfileFramesResponse> => {
    const response = await api.get("/shop/frames", {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
};

export const buyProfileFrame = async (
    token: string,
    frameId: string
): Promise<ProfileFrameMutationResponse> => {
    const response = await api.post(
        `/shop/frames/${frameId}/buy`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
    );

    return response.data;
};
