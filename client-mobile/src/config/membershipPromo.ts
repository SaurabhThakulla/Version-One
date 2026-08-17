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
    enabled: true,
    badge: "PROMO50",
    listPriceMultiplier: 2,
} as const;

export type PlanPriceDisplay = {
    /** Discounted price, expressed per month for both billing periods. */
    perMonth: string;
    /** Struck-through per-month price; null when the promo is off. */
    wasPerMonth: string | null;
    /** "Billed monthly" / "Billed ₹799 yearly (was ₹1,598)". */
    billingNote: string;
    badge: string | null;
};

// Most currencies split into 100; a few have no minor unit at all.
const minorUnitExponent = (currency: string) =>
    currency === "JPY" || currency === "KRW" ? 0 : 2;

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
    months: number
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

    const billingNote =
        months === 1
            ? "Billed monthly"
            : enabled
              ? `Billed ${formatMajor(totalMajor, currency)} yearly (was ${formatMajor(listTotalMajor, currency)})`
              : `Billed ${formatMajor(totalMajor, currency)} yearly`;

    return {
        perMonth: formatMajor(perMonthMajor, currency),
        wasPerMonth: enabled ? formatMajor(listPerMonthMajor, currency) : null,
        billingNote,
        badge: enabled ? badge : null,
    };
};
