import api from "./axios";

/**
 * Daily allowances for the food-logging features that are capped, and buying
 * one more use of any of them with coins.
 *
 * The free tier's allowances are small on purpose. Running out used to leave
 * only two ways forward — wait for the reset, or buy a membership — so this is
 * the third: spend coins the user already has for exactly one more use.
 */

export type UsageFeature = "meal_scan" | "text_scan" | "barcode_scan";

export type FeatureCredits = {
    feature: UsageFeature;
    used: number;
    /** Base allowance plus anything already bought today. */
    limit: number;
    baseLimit: number;
    unlocksPurchased: number;
    remaining: number;
    coinPrice: number;
    /** False when the user still has free uses, or cannot afford one. */
    canUnlockWithCoins: boolean;
    resetAt: string;
};

export type UsageCredits = {
    coinBalance: number;
    features: FeatureCredits[];
};

export type UsageCreditsResponse = {
    success: boolean;
    message: string;
    data: UsageCredits;
};

export type UnlockResult = {
    feature: UsageFeature;
    coinsSpent: number;
    coinBalance: number;
    unlocksPurchased: number;
    resetAt: string;
};

export type UnlockUsageResponse = {
    success: boolean;
    message: string;
    data: {
        unlock: UnlockResult;
        credits: UsageCredits;
    };
};

/** Prices are authoritative on the server; these are only for first paint. */
export const FALLBACK_COIN_PRICES: Record<UsageFeature, number> = {
    meal_scan: 10,
    text_scan: 5,
    barcode_scan: 5,
};

export const FEATURE_LABELS: Record<UsageFeature, string> = {
    meal_scan: "photo scan",
    text_scan: "text scan",
    barcode_scan: "barcode scan",
};

export async function getUsageCredits(
    token: string
): Promise<UsageCreditsResponse> {
    const response = await api.get("/food/usage-credits", {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
}

/**
 * Buys one extra use of `feature` for today.
 *
 * `idempotencyKey` must be stable for one intended purchase and different for
 * the next: the server returns the original purchase for a repeated key rather
 * than debiting twice, which is what makes a retry after a dropped response
 * safe.
 */
export async function unlockUsageWithCoins(
    token: string,
    feature: UsageFeature,
    idempotencyKey: string
): Promise<UnlockUsageResponse> {
    const response = await api.post(
        "/food/usage-credits/unlock",
        { feature, idempotencyKey },
        { headers: { Authorization: `Bearer ${token}` } }
    );

    return response.data;
}

/** A fresh key per intended purchase. Long enough for the server's minimum. */
export function createUnlockKey(feature: UsageFeature) {
    return `unlock-${feature}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function findFeatureCredits(
    credits: UsageCredits | null,
    feature: UsageFeature
): FeatureCredits | null {
    return credits?.features.find((entry) => entry.feature === feature) ?? null;
}
