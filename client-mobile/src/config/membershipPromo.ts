/**
 * The launch promotion's price presentation: a struck-through "was" price, the
 * discounted price shown per month, and the billing line underneath.
 *
 * Nothing stores a list price -- `membership_plans.price_minor` holds the
 * amount actually charged -- so the struck-through figure is derived from it at
 * LIST_PRICE_MULTIPLIER. That makes it a presentation rule, not a record of a
 * price anyone was ever charged. If the promotion ends, or the "was" figure has
 * to be a real historical price, this needs a `compare_at_price_minor` column
 * rather than a multiplier here.
 *
 * Set `enabled: false` to show plain prices with no promotional framing.
 */
export const MEMBERSHIP_PROMO = {
    enabled: false,
    badge: "PROMO50",
    listPriceMultiplier: 2,
} as const;

export type PlanPriceDisplay = {
    /** The headline price, per `unit`. */
    price: string;
    /** "/ month" or "/ year". */
    unit: string;
    /** Struck-through price; null when the promo is off. */
    wasPrice: string | null;
    /** "Billed monthly" / "Billed ₹1,499 yearly (was ₹2,998)". */
    billingNote: string;
    badge: string | null;
};

// Most currencies split into 100; a few have no minor unit at all. These are
// the zero-decimal currencies Paddle charges in -- missing VND showed Vietnam's
// ₫25,000 as ₫250.
const ZERO_DECIMAL_CURRENCIES = new Set(["CLP", "JPY", "KRW", "VND"]);
export const minorUnitExponent = (currency: string) =>
    ZERO_DECIMAL_CURRENCIES.has(currency) ? 0 : 2;

const formatMajor = (amountMajor: number, currency: string) => {
    try {
        return new Intl.NumberFormat(undefined, {
            style: "currency",
            currency,
            // Whole units read better on a pricing card than 39.00.
            minimumFractionDigits: 0,
            maximumFractionDigits: 0,
        }).format(amountMajor);
    } catch {
        return `${currency} ${amountMajor}`;
    }
};

/**
 * @param amountMinor total charged for one billing period, in minor units
 * @param months      length of that period: 1 for monthly, 12 for yearly
 */
export const buildPlanPriceDisplay = (
    amountMinor: number,
    currency: string,
    months: number,
    // Paddle prices auto-renew; the note has to say so at the point of sale.
    renews = false
): PlanPriceDisplay => {
    const unit = 10 ** minorUnitExponent(currency);
    const totalMajor = Math.round(amountMinor / unit);
    // Yearly plans advertise a per-month figure so the two cards compare
    // directly; the real amount charged goes in the billing note below.
    const perMonthMajor = Math.round(amountMinor / months / unit);

    const { enabled, badge, listPriceMultiplier } = MEMBERSHIP_PROMO;
    // Double the *displayed* per-month figure rather than the raw one, so the
    // struck price is always exactly twice what the user is reading. Doubling
    // before rounding drifts: 79900/12 doubled and rounded gives 133, while the
    // shown price of 67 doubled gives 134.
    const listPerMonthMajor = perMonthMajor * listPriceMultiplier;
    const listTotalMajor = totalMajor * listPriceMultiplier;

    const billed = renews ? "Renews" : "Billed";
    const billingNote =
        (months === 1
            ? `${billed} monthly`
            : enabled
              ? `${billed} ${formatMajor(totalMajor, currency)} yearly (was ${formatMajor(listTotalMajor, currency)})`
              : `${billed} ${formatMajor(totalMajor, currency)} yearly`) +
        (renews ? ", cancel anytime" : "");

    return {
        price: formatMajor(perMonthMajor, currency),
        unit: "/ month",
        wasPrice: enabled ? formatMajor(listPerMonthMajor, currency) : null,
        billingNote,
        badge: enabled ? badge : null,
    };
};

/**
 * Whole percent saved by one yearly payment over twelve monthly ones. Rounded
 * down so the paywall never overstates it; null when yearly is not cheaper.
 */
export const yearlySavingPercent = (monthlyMinor: number, yearlyMinor: number) => {
    const twelveMonths = monthlyMinor * 12;
    if (!(twelveMonths > 0) || !(yearlyMinor > 0) || yearlyMinor >= twelveMonths) {
        return null;
    }
    const percent = Math.floor((1 - yearlyMinor / twelveMonths) * 100);
    return percent > 0 ? percent : null;
};

// Fixed regional prices have cents (4.99), so they cannot use formatMajor's
// whole-unit rounding -- that would advertise $5 and charge $4.99.
const formatExact = (amountMajor: number, currency: string) => {
    const fractionDigits = Number.isInteger(amountMajor) ? 0 : 2;
    try {
        return new Intl.NumberFormat(undefined, {
            style: "currency",
            currency,
            minimumFractionDigits: fractionDigits,
            maximumFractionDigits: fractionDigits,
        }).format(amountMajor);
    } catch {
        return `${currency} ${amountMajor.toFixed(fractionDigits)}`;
    }
};

/**
 * Plain price for the fixed-price regions (see pricingRegion.ts): the amount
 * charged for the period, shown as-is -- yearly reads "per year" rather than
 * a derived monthly figure -- and no promotional framing.
 */
export const buildFixedPlanPriceDisplay = (
    amountMinor: number,
    currency: string,
    months: number,
    renews = false
): PlanPriceDisplay => {
    const amountMajor = amountMinor / 10 ** minorUnitExponent(currency);
    const period = months === 1 ? "monthly" : "yearly";
    return {
        price: formatExact(amountMajor, currency),
        unit: months === 1 ? "/ month" : "/ year",
        wasPrice: null,
        billingNote: renews
            ? `Renews ${period}, cancel anytime`
            : `Billed ${period}`,
        badge: null,
    };
};
