/**
 * Resolving which Paddle price object a membership plan is sold at, and
 * checking that it still agrees with the price the app displays.
 *
 * Kept free of database and network imports so the rules can be tested
 * directly -- these are the two decisions that determine what a customer is
 * actually charged.
 */

export type MembershipPricingPlan = {
    id: string;
    priceMinor: number;
    currency: string;
};

/**
 * Env fallbacks are keyed by plan id alone, never by duration.
 *
 * This used to fall back on `durationDays` (>=360 => yearly, 28..31 =>
 * monthly). That was safe while Premium was the only cash tier, but Starter
 * ships the same 30/365 durations, so a duration match handed a Starter buyer
 * the *Premium* price object: Starter monthly displayed INR 39 and charged
 * INR 99, Starter yearly displayed INR 299 and charged INR 948.
 *
 * An unknown plan id resolves to "" so checkout fails closed with a 503 rather
 * than guessing a price.
 */
export const MEMBERSHIP_FALLBACK_PRICE_ENV_NAMES: Readonly<
    Record<string, string>
> = {
    weekly: "PADDLE_WEEKLY_PRICE_ID",
    "weekly-membership": "PADDLE_WEEKLY_PRICE_ID",
    monthly: "PADDLE_MONTHLY_PRICE_ID",
    yearly: "PADDLE_YEARLY_PRICE_ID",
    "starter-monthly": "PADDLE_STARTER_MONTHLY_PRICE_ID",
    "starter-yearly": "PADDLE_STARTER_YEARLY_PRICE_ID",
};

export const getMembershipFallbackPriceEnvName = (planId: string) =>
    MEMBERSHIP_FALLBACK_PRICE_ENV_NAMES[planId] ?? "";

/**
 * `membership_plans.paddle_price_id` wins; the env var is the fallback for
 * plans that have never had one written back. Returns "" when neither is
 * configured, which callers must treat as "do not open a checkout".
 */
export const resolveMembershipPriceId = (
    plan: { id: string; paddlePriceId?: string | null },
    env: NodeJS.ProcessEnv = process.env
) => {
    const configuredPriceId = plan.paddlePriceId?.trim();
    if (configuredPriceId) {
        return configuredPriceId;
    }

    const envName = getMembershipFallbackPriceEnvName(plan.id);
    return envName ? env[envName]?.trim() || "" : "";
};

/**
 * True only when Paddle's price object matches the amount and currency the app
 * is showing. `membership_plans.price_minor` is the *displayed* amount and has
 * no effect on what Paddle charges, so the two drift apart silently unless
 * something compares them.
 *
 * Compare against Paddle's `unit_price`, which is pre-tax and so directly
 * comparable to `price_minor`. A webhook's `grand_total` is tax-inclusive and
 * cannot be equality-checked this way.
 */
export const membershipPriceMatchesPlan = (
    paddle: { amountMinor: number | undefined; currency: string | undefined },
    plan: MembershipPricingPlan
) =>
    paddle.amountMinor === plan.priceMinor && paddle.currency === plan.currency;
