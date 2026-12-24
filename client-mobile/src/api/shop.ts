import api from "./axios";

import type { ProfileCatalogItem } from "./profile";
import type { UserRole } from "../types/user";

export type MonthlyPurchaseLimit = {
    allowed: boolean;
    status: "available" | "pending" | "purchased";
    resetAt: string;
    usedAt: string | null;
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

export type MembershipPlanTier = "starter" | "premium";

export type MembershipPlan = {
    id: string;
    title: string;
    tier: MembershipPlanTier;
    priceMinor: number;
    currency: string;
    priceCoins: number;
    durationDays: number;
    benefits: string[];
    badge: string | null;
    monthlyPurchaseLimit: MonthlyPurchaseLimit | null;
    /** What buyers in India pay over UPI; only on the membership catalogue. */
    upiPriceMinor?: number | null;
};

export type XpRewardStatus = "locked" | "claimable" | "claimed";

export type XpReward = {
    id: string;
    level: number;
    rewardCoins: number;
    status: XpRewardStatus;
    claimedAt: string | null;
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
    xpRewards: {
        currentLevel: number;
        rewards: XpReward[];
    };
    coinPasses: CoinPass[];
    membershipPlans: MembershipPlan[];
    banners: ShopBanner[];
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

export type MembershipCheckoutMode = "sandbox" | "live" | "demo";

export type MembershipCheckoutResponse = {
    success: boolean;
    message: string;
    checkoutUrl: string;
    transactionId: string;
    mode: MembershipCheckoutMode;
    shop?: Shop;
};

export type MembershipCheckoutSyncResponse = {
    success: boolean;
    credited: boolean;
    alreadyCredited: boolean;
    status: string;
    shop: Shop;
};

export type ProfileFramesResponse = {
    success: boolean;
    userRole: UserRole;
    frames: ProfileShopItem[];
};

export type ProfileFrameMutationResponse = ProfileFramesResponse & {
    message: string;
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

export const claimXpReward = async (
    token: string,
    level: number,
    idempotencyKey: string
): Promise<ShopMutationResponse> => {
    const response = await api.post(
        `/shop/rewards/xp/${level}/claim`,
        { idempotencyKey },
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

export type MembershipCatalogueResponse = {
    success: boolean;
    userRole: UserRole;
    cashCheckoutEnabled: boolean;
    membershipPlans: MembershipPlan[];
};

/**
 * Plans only, and reachable without a subscription -- unlike GET /shop, which
 * sits behind the paywall. The Android paywall needs prices before the user
 * has paid for anything.
 */
export const getMembershipCatalogue = async (
    token: string
): Promise<MembershipCatalogueResponse> => {
    const response = await api.get("/shop/memberships", {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
};

export const createMembershipCheckout = async (
    token: string,
    planId: string,
    idempotencyKey: string
): Promise<MembershipCheckoutResponse> => {
    const response = await api.post(
        `/shop/memberships/${planId}/orders`,
        { idempotencyKey },
        { headers: { Authorization: `Bearer ${token}` } }
    );

    return response.data;
};

export type UpiOrder = {
    id: string;
    planId: string;
    /** The exact amount to pay, paise included. */
    amountMinor: number;
    status: "pending" | "paid" | "failed" | "cancelled";
    /** The buyer sent a UTR and it is being checked by hand. */
    reported: boolean;
    /** False: the buyer has to send the UTR, no bank alert will confirm it. */
    confirmsByItself: boolean;
    upiUri: string;
    createdAt: string;
};

export const createUpiOrder = async (token: string, planId: string): Promise<UpiOrder> => {
    const response = await api.post(
        `/shop/memberships/${planId}/upi-orders`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
    );

    return response.data.order;
};

export const getUpiOrder = async (token: string, orderId: string): Promise<UpiOrder> => {
    const response = await api.get(`/shop/upi-orders/${orderId}`, {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data.order;
};

/** Sends the 12-digit UTR for an admin to check. */
export const reportUpiPayment = async (
    token: string,
    orderId: string,
    utr: string
): Promise<UpiOrder> => {
    const response = await api.post(
        `/shop/upi-orders/${orderId}/report`,
        { utr },
        { headers: { Authorization: `Bearer ${token}` } }
    );

    return response.data.order;
};

export const syncMembershipCheckout = async (
    token: string,
    transactionId: string
): Promise<MembershipCheckoutSyncResponse> => {
    const response = await api.post(
        `/shop/memberships/paddle/${transactionId}/sync`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
    );

    return response.data;
};

export type ActivePaddleSubscription = {
    planId: string;
    autoRenew: boolean;
    endsAt: string;
    /** False once cancelled, so the UI can say "ends on" instead of offering cancel again. */
    cancellable: boolean;
};

export type PaddleSubscriptionResponse = {
    success: boolean;
    subscription: ActivePaddleSubscription | null;
};

export type CancelPaddleSubscriptionResponse = {
    success: boolean;
    alreadyCancelled: boolean;
    accessEndsAt: string;
    message: string;
};

export const getPaddleSubscription = async (
    token: string
): Promise<PaddleSubscriptionResponse> => {
    const response = await api.get("/shop/memberships/subscription", {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
};

/**
 * Stops the next charge. Access is untouched and runs to `accessEndsAt` -- the
 * period is already paid for, so cancelling never takes time away.
 */
export const cancelPaddleSubscription = async (
    token: string
): Promise<CancelPaddleSubscriptionResponse> => {
    const response = await api.post(
        "/shop/memberships/subscription/cancel",
        {},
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
