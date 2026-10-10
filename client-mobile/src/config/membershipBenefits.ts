import {
    FREE_ROUTINE_LIMIT,
    PREMIUM_ROUTINE_LIMIT,
} from "../constants/routineLimits";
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
            "Track workouts & meals",
            "Offline logging, online or off",
            "Limited text food logs",
            "Limited AI meal scans",
        ],
    },
    premium: {
        name: "Gold Pass",
        tagline: "For serious fitness enthusiasts",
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

/**
 * What Gold Pass adds, for the paywall's checklist. Every line is a difference
 * the app or server really enforces. History ranges are gated in ProfileScreen
 * and WorkoutBreakdownScreen; ads in useAdEligibility.
 *
 * The scan lines say "Unlimited" rather than a daily number, by product
 * decision. Gold is still capped on the server -- meal-scan.service.ts
 * (10 / day), text-food-scan.service.ts (30 / day) and the barcode cap in
 * usage-credits.service.ts (100 / day) -- so "Unlimited" is only true if those
 * caps are lifted.
 */
export const PREMIUM_BENEFITS: string[] = [
    "Unlimited AI meal scans",
    "Unlimited text food logs",
    "Unlimited barcode scans",
    `${PREMIUM_ROUTINE_LIMIT} saved routines instead of ${FREE_ROUTINE_LIMIT}`,
    "A full year of progress history",
    "No ads",
    "Premium badge on your profile",
];
