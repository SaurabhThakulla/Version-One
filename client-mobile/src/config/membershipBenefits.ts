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
            "2 text food logs per day",
            "1 AI meal scan per day",
        ],
    },
    premium: {
        name: "Premium",
        tagline: "For serious fitness enthusiasts",
        badge: "MOST POPULAR",
        highlights: [
            "Everything in Starter",
            "5 text food logs per day",
            "5 AI meal scans per day",
            "Extended progress history",
            "Ad-free experience",
        ],
    },
};

export const TIER_HIGHLIGHTS: Record<RevenueCatTier, string[]> = {
    starter: TIER_COPY.starter.highlights,
    premium: TIER_COPY.premium.highlights,
};
