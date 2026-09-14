import type { RevenueCatTier } from "./revenueCat";

export type TierCopy = {
    /** Display name, e.g. "Starter Pack". */
    name: string;
    /** One-line description shown under the name. */
    tagline: string;
    /** Ribbon above the name, e.g. "MOST POPULAR". Omitted for most tiers. */
    badge?: string;
    highlights: string[];
};

/**
 * Marketing copy per tier, matching the pricing page on the web.
 *
 * `highlights` is a fallback: `membership_plans.benefits` comes back on every
 * plan from the shop API and wins where a plan row exists, so benefit copy can
 * change without an app release. This covers the cases where no plan row is
 * available -- iOS, where purchases go through RevenueCat and the catalogue is
 * never loaded, and any tier whose plans are not in the database yet.
 *
 * `name`, `tagline` and `badge` have no catalogue equivalent and always come
 * from here.
 */
export const TIER_COPY: Record<RevenueCatTier, TierCopy> = {
    starter: {
        name: "Starter Pack",
        tagline: "Included free with every account",
        highlights: [
            "Full app access, no locked screens",
            "Track workouts, meals & steps",
            "Offline logging, online or off",
            "Limited text food logs",
            "Limited AI meal scans",
        ],
    },
    premium: {
        // The paid product is a Gold Pass: a one-time purchase that runs for a
        // fixed length and then ends. Nothing here renews, so the copy never
        // promises a subscription. The tier id stays "premium" because it is
        // written into the database enums and the store entitlements.
        name: "Gold Pass",
        tagline: "One payment, no auto-renewal",
        badge: "MOST POPULAR",
        highlights: [
            "Everything in Starter",
            "Extended text food logs",
            "Extended AI meal scans",
            "Extended progress history",
            "Ad-free experience",
        ],
    },
};

export const TIER_HIGHLIGHTS: Record<RevenueCatTier, string[]> = {
    starter: TIER_COPY.starter.highlights,
    premium: TIER_COPY.premium.highlights,
};
