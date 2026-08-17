import type { RevenueCatPeriod, RevenueCatTier } from "./revenueCat";

// Paddle plan ids for Android checkout. Mirrors REVENUECAT_PACKAGE_IDENTIFIERS
// so the same tier/period selection works on both platforms; Premium reuses
// the plan ids that predate this split (see 0067_revenuecat_launch_pricing.sql).
export const PADDLE_MEMBERSHIP_PLAN_IDS: Record<
    RevenueCatTier,
    Record<RevenueCatPeriod, string>
> = {
    starter: {
        monthly: "starter-monthly",
        yearly: "starter-yearly",
    },
    premium: {
        monthly: "monthly",
        yearly: "yearly",
    },
};
