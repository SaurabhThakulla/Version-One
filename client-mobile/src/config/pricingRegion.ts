import type { RevenueCatPeriod } from "./revenueCat";

/**
 * Which pricing a buyer sees on Android (Paddle). iOS is unaffected: the App
 * Store sets its own per-storefront prices.
 *
 *   india         -- the existing flow: Paddle catalogue prices, PROMO50 framing
 *   nepal         -- fixed NPR prices; checkout happens on aurax.fit
 *   international -- Paddle's price for the buyer's country (per-country
 *                    overrides on the Paddle price), shown plainly
 *
 * Detected from the phone's timezone: no permission, works offline, and both
 * India and Nepal have a single zone. Old IANA aliases are included because
 * some Android builds still report them.
 */
export type PricingRegion = "india" | "nepal" | "international";

export const NEPAL_PRICING_URL = "https://aurax.fit/nepali-pricing";

const INDIA_TIMEZONES = new Set(["Asia/Kolkata", "Asia/Calcutta"]);
const NEPAL_TIMEZONES = new Set(["Asia/Kathmandu", "Asia/Katmandu"]);

export const getPricingRegion = (): PricingRegion => {
    let timeZone: string | undefined;
    try {
        timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
        timeZone = undefined;
    }

    // Unknown zone keeps the flow that existed before regions did.
    if (!timeZone || INDIA_TIMEZONES.has(timeZone)) return "india";
    if (NEPAL_TIMEZONES.has(timeZone)) return "nepal";
    return "international";
};

type FixedRegionPrices = {
    currency: string;
    /** Minor units per billing period. */
    amountMinor: Record<RevenueCatPeriod, number>;
};

// Premium only -- the one tier sold on the paywall. Nepal is the only region
// whose price does not come from Paddle, since it does not check out there.
export const NEPAL_PRICES: FixedRegionPrices = {
    currency: "NPR",
    amountMinor: { monthly: 9900, yearly: 99900 },
};
