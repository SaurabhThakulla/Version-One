import api from "./axios";

export type MembershipPlan = {
    id: string;
    title: string;
    priceMinor: number;
    currency: string;
    durationDays: number;
    benefits: string[];
    badge: string | null;
};

export type ShopBanner = {
    id: string;
    title: string;
    subtitle: string;
    priceCoins: number;
    assetKey: string | null;
    owned: boolean;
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
    wallet: {
        balance: number;
    };
    adReward: {
        rewardCoins: number;
        dailyLimit: number;
        watchedToday: number;
        remainingToday: number;
        resetAt: string;
    };
    membershipPlans: MembershipPlan[];
    banners: ShopBanner[];
    activeSubscription: ActiveSubscription | null;
};

export type ShopResponse = {
    success: boolean;
    shop: Shop;
};

export type ShopMutationResponse = ShopResponse & {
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
