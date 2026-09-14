import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

import { and, eq, sql } from "drizzle-orm";

import { db } from "../db/index.js";
import { membershipOrders, membershipPlans, paddleCoinOrders } from "../db/schema.js";
import { getLivePaddlePrices } from "./paddle-catalog.service.js";
import { sanitizePaddleApiKey } from "./paddle-credentials.utils.js";
import {
    getMembershipFallbackPriceEnvName,
    resolveMembershipPriceId,
} from "./paddle-pricing.utils.js";

export type CoinPack = {
    id: string;
    title: string;
    priceMinor: number;
    /** Whatever Paddle localizes to for the buyer, not always the USD fallback. */
    currency: string;
    coins: number;
    equivalentAds: number;
    badge: string | null;
};

type InternalCoinPack = CoinPack & {
    paddlePriceId: string;
};

type CreatePaddleCoinPackCheckoutInput = {
    userId: string;
    coinPackId: string;
    idempotencyKey: string;
    successUrl?: string | undefined;
    cancelUrl?: string | undefined;
};

type MembershipCheckoutPlan = {
    id: string;
    title: string;
    priceMinor: number;
    currency: string;
    durationDays: number;
    paddlePriceId?: string | null;
};

type CreatePaddleMembershipCheckoutInput = {
    userId: string;
    plan: MembershipCheckoutPlan;
    idempotencyKey: string;
    successUrl?: string | undefined;
    cancelUrl?: string | undefined;
};

export type PaddleCoinPackPayment = {
    userId: string;
    coinPackId: string;
    coins: number;
    amountMinor: number;
    currency: string;
    providerTransactionId: string;
    idempotencyKey: string;
};

export type PaddleMembershipPayment = {
    userId: string;
    planId: string;
    durationDays: number;
    amountMinor: number;
    currency: string;
    providerTransactionId: string;
    idempotencyKey: string;
    /** Present when the payment came from a recurring subscription. */
    paddleSubscriptionId?: string | undefined;
    /**
     * True for every billing cycle after the first. Renewals have no order row
     * waiting for them -- the checkout that created one happened months ago --
     * so the credit path has to create it instead of failing to find it.
     */
    isRenewal?: boolean | undefined;
};

export type PaddleSubscriptionLifecycle = {
    paddleSubscriptionId: string;
    /** canceled and paused both mean "stop expecting renewals". */
    state: "canceled" | "paused" | "resumed";
};

type PaddleTransactionPayload = {
    data?: {
        id?: string;
        status?: string;
        currency_code?: string;
        /** Set on transactions that belong to a recurring subscription. */
        subscription_id?: string;
        details?: {
            totals?: {
                grand_total?: string | number | null;
            } | null;
        } | null;
        custom_data?: Record<string, unknown>;
    };
    error?: { code?: string; detail?: string; message?: string; type?: string };
};

export class PaddleServiceError extends Error {
    constructor(
        message: string,
        readonly statusCode: number
    ) {
        super(message);
    }
}

const PADDLE_ENV = process.env.PADDLE_ENV === "live" ? "live" : "sandbox";
const PADDLE_API_BASE =
    PADDLE_ENV === "live"
        ? "https://api.paddle.com"
        : "https://sandbox-api.paddle.com";
const PAID_TRANSACTION_STATUSES = new Set(["paid", "completed"]);
const PADDLE_PRICE_ID_PATTERN = /^pri_[A-Za-z0-9]+$/;
const PADDLE_CLIENT_TOKEN_PATTERN = /^(test|live)_[A-Za-z0-9]{27}$/;

let cachedPaddleApiKey:
    | { env: typeof PADDLE_ENV; rawValue: string | undefined; normalized: string }
    | undefined;
let cachedPaddleClientToken:
    | { env: typeof PADDLE_ENV; rawValue: string | undefined; normalized: string }
    | undefined;

const normalizePaddleApiKey = (value: string | undefined) => {
    // Cleanup is shared with paddle-catalog.service.ts so a key that works for
    // checkout cannot silently fail for pricing; only the validation below is
    // specific to this path.
    const normalized = sanitizePaddleApiKey(value);
    if (!normalized) return "";

    if (/^pdl_ntfset_/i.test(normalized)) {
        throw new PaddleServiceError(
            "PADDLE_API_KEY is set to the Paddle webhook secret. Use the Paddle API key instead.",
            503
        );
    }

    if (/^pri_/i.test(normalized)) {
        throw new PaddleServiceError(
            "PADDLE_API_KEY is set to a Paddle price id. Use the Paddle API key instead.",
            503
        );
    }

    if (/^apikey_/i.test(normalized)) {
        throw new PaddleServiceError(
            "PADDLE_API_KEY is missing the Paddle prefix. Use the full key, like pdl_sdbx_apikey_... or pdl_live_apikey_...",
            503
        );
    }

    const expectedPrefix =
        PADDLE_ENV === "live" ? /^pdl_live_apikey_/i : /^pdl_sdbx_apikey_/i;
    if (!expectedPrefix.test(normalized)) {
        throw new PaddleServiceError(
            `PADDLE_API_KEY must be a ${PADDLE_ENV} API key. Use ${
                PADDLE_ENV === "live" ? "pdl_live_apikey_..." : "pdl_sdbx_apikey_..."
            }`,
            503
        );
    }

    if (/\s/.test(normalized)) {
        throw new PaddleServiceError(
            "PADDLE_API_KEY contains spaces or line breaks. Paste only the raw Paddle API key value.",
            503
        );
    }

    return normalized;
};

const getPaddleApiKey = () => {
    const rawValue = process.env.PADDLE_API_KEY;
    if (cachedPaddleApiKey?.env === PADDLE_ENV && cachedPaddleApiKey.rawValue === rawValue) {
        return cachedPaddleApiKey.normalized;
    }

    const normalized = normalizePaddleApiKey(rawValue);
    cachedPaddleApiKey = { env: PADDLE_ENV, rawValue, normalized };
    return normalized;
};

const normalizePaddleClientToken = (value: string | undefined) => {
    let normalized = value?.trim() ?? "";
    if (!normalized) return "";

    normalized = normalized
        .replace(/^PADDLE_CLIENT_TOKEN\s*=\s*/i, "")
        .replace(/^NEXT_PUBLIC_PADDLE_CLIENT_TOKEN\s*=\s*/i, "")
        .trim()
        .replace(/^["'`]+|["'`]+$/g, "")
        .trim();

    if (/^pdl_(live|sdbx)_apikey_/i.test(normalized)) {
        throw new PaddleServiceError(
            "PADDLE_CLIENT_TOKEN is set to the secret Paddle API key. Use a Paddle client-side token instead.",
            503
        );
    }

    if (/^pdl_ntfset_/i.test(normalized)) {
        throw new PaddleServiceError(
            "PADDLE_CLIENT_TOKEN is set to the Paddle webhook secret. Use a Paddle client-side token instead.",
            503
        );
    }

    if (/^pri_/i.test(normalized)) {
        throw new PaddleServiceError(
            "PADDLE_CLIENT_TOKEN is set to a Paddle price id. Use a Paddle client-side token instead.",
            503
        );
    }

    if (!PADDLE_CLIENT_TOKEN_PATTERN.test(normalized)) {
        throw new PaddleServiceError(
            "PADDLE_CLIENT_TOKEN must look like test_... for sandbox or live_... for live.",
            503
        );
    }

    const expectedPrefix = PADDLE_ENV === "live" ? "live_" : "test_";
    if (!normalized.startsWith(expectedPrefix)) {
        throw new PaddleServiceError(
            `PADDLE_CLIENT_TOKEN must be a ${PADDLE_ENV} client-side token.`,
            503
        );
    }

    return normalized;
};

const getPaddleClientToken = () => {
    const rawValue = process.env.PADDLE_CLIENT_TOKEN || process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN;
    if (cachedPaddleClientToken?.env === PADDLE_ENV && cachedPaddleClientToken.rawValue === rawValue) {
        return cachedPaddleClientToken.normalized;
    }

    const normalized = normalizePaddleClientToken(rawValue);
    cachedPaddleClientToken = { env: PADDLE_ENV, rawValue, normalized };
    return normalized;
};

/**
 * Where a buyer comes back to after Paddle.
 *
 * The whole payment flow -- bridge, success, cancelled -- is served by the Astro
 * site on the main domain, so this deliberately does NOT read FRONTEND_URL.
 * That variable points at the dashboard subdomain and exists for CORS and auth
 * redirects; wiring it in here is what used to scatter the flow across two
 * origins.
 */
const getPaymentSiteUrl = () =>
    process.env.PAYMENT_SITE_URL?.trim() || "https://aurax.fit";

const getDefaultSuccessUrl = () =>
    process.env.PADDLE_SUCCESS_URL?.trim() ||
    `${getPaymentSiteUrl().replace(/\/$/, "")}/payment/success`;

const getDefaultCancelUrl = () =>
    process.env.PADDLE_CANCEL_URL?.trim() ||
    `${getPaymentSiteUrl().replace(/\/$/, "")}/payment/cancelled`;

const getPaddleCheckoutUrl = () => process.env.PADDLE_CHECKOUT_URL?.trim();

/**
 * Paddle.js's own vocabulary for Environment.set() and anything reading an
 * `environment` param off the URL: production/staging/sandbox/development/local.
 * PADDLE_ENV is ours -- "live"/"sandbox" -- chosen to match Paddle's account
 * settings and API key prefixes (pdl_live_/pdl_sdbx_), which use "live" too.
 * The two vocabularies were never the same thing.
 */
const toPaddleSdkEnvironment = (env: typeof PADDLE_ENV) =>
    env === "live" ? "production" : "sandbox";

const withPaddleClientParams = (url: string, clientToken: string) => {
    const parsed = new URL(url);
    const sdkEnvironment = toPaddleSdkEnvironment(PADDLE_ENV);
    parsed.searchParams.set("client_token", clientToken);
    parsed.searchParams.set("paddle_client_token", clientToken);
    // Bug this fixes: these used to carry the raw "live"/"sandbox" value.
    // checkout.astro's own Paddle.Environment.set() call already translates it
    // correctly, but Paddle's bundled ProfitWell retention script reads
    // `environment` straight off the URL -- got "live", didn't recognize it
    // ("Expected one of production, staging, sandbox, development, local"),
    // and fell back to loading its script from an insecure -local domain that
    // the browser then blocked as mixed content, breaking the checkout page.
    parsed.searchParams.set("paddle_env", sdkEnvironment);
    parsed.searchParams.set("environment", sdkEnvironment);
    return parsed.toString();
};

const resolveCheckoutUrl = (
    configuredCheckoutUrl: string | undefined,
    paddleCheckoutUrl: string | undefined,
    buildConfiguredUrl: (url: string) => string
) => {
    if (!configuredCheckoutUrl) {
        return paddleCheckoutUrl;
    }

    const configuredUrl = buildConfiguredUrl(configuredCheckoutUrl);
    const clientToken = getPaddleClientToken();
    if (!clientToken) {
        return configuredUrl;
    }

    return withPaddleClientParams(configuredUrl, clientToken);
};

/**
 * Origins a caller-supplied return URL is allowed to point at.
 *
 * Seeded from the payment site rather than FRONTEND_URL, so a client asking to
 * be returned to the dashboard subdomain is rewritten to the aurax.fit page
 * instead of being honoured. Add extra origins via PADDLE_ALLOWED_RETURN_ORIGINS
 * if that is ever wanted deliberately.
 */
const readAllowedReturnOrigins = () => {
    const origins = new Set<string>();

    try {
        origins.add(new URL(getPaymentSiteUrl()).origin);
    } catch {
        // PAYMENT_SITE_URL validation belongs to deployment config; fall back below.
    }

    for (const rawOrigin of (process.env.PADDLE_ALLOWED_RETURN_ORIGINS || "").split(",")) {
        const origin = rawOrigin.trim();
        if (!origin) continue;
        try {
            origins.add(new URL(origin).origin);
        } catch {
            // Ignore malformed optional origins.
        }
    }

    return origins;
};

const sanitizeReturnUrl = (value: string | undefined, fallback: string) => {
    if (!value) return fallback;

    try {
        const requested = new URL(value);
        if (readAllowedReturnOrigins().has(requested.origin)) {
            return requested.toString();
        }
    } catch {
        // Fall through to the configured fallback.
    }

    return fallback;
};

const withCheckoutParams = (url: string, pack: InternalCoinPack) => {
    const parsed = new URL(url);
    parsed.searchParams.set("purchase", "coins");
    parsed.searchParams.set("pack", pack.id);
    parsed.searchParams.set("coins", String(pack.coins));
    return parsed.toString();
};

const withTransactionParams = (
    url: string,
    transactionId: string,
    pack: InternalCoinPack
) => {
    const parsed = new URL(withCheckoutParams(url, pack));
    parsed.searchParams.set("_ptxn", transactionId);
    parsed.searchParams.set("transaction_id", transactionId);
    return parsed.toString();
};

const getMembershipPriceId = (plan: MembershipCheckoutPlan) =>
    resolveMembershipPriceId(plan);

const withMembershipCheckoutParams = (url: string, plan: MembershipCheckoutPlan) => {
    const parsed = new URL(url);
    parsed.searchParams.set("purchase", "membership");
    parsed.searchParams.set("plan", plan.id);
    parsed.searchParams.set("duration_days", String(plan.durationDays));
    return parsed.toString();
};

const withMembershipTransactionParams = (
    url: string,
    transactionId: string,
    plan: MembershipCheckoutPlan
) => {
    const parsed = new URL(withMembershipCheckoutParams(url, plan));
    parsed.searchParams.set("_ptxn", transactionId);
    parsed.searchParams.set("transaction_id", transactionId);
    return parsed.toString();
};

const parsePaddleAmountMinor = (value: unknown) => {
    if (typeof value === "number") {
        return Number.isSafeInteger(value) && value >= 0 ? value : undefined;
    }

    if (typeof value !== "string") {
        return undefined;
    }

    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) {
        return undefined;
    }

    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) ? parsed : undefined;
};

const normalizeCurrencyCode = (value: string | null | undefined) => {
    const normalized = value?.trim().toUpperCase();
    return normalized && /^[A-Z]{3}$/.test(normalized) ? normalized : undefined;
};

const normalizeMembershipCurrency = (value: string | null | undefined) => {
    const normalized = value?.trim().toUpperCase();
    return normalized && (normalized === "COIN" || /^[A-Z]{3}$/.test(normalized))
        ? normalized
        : undefined;
};

/**
 * Buying coins for cash is off by default: membership is the only thing sold
 * through Paddle. This gates the *purchase* path only -- the coin wallet itself
 * (earned from ads and XP, spent on banners, frames, and the 3-day pass) is
 * untouched and still works.
 *
 * The webhook and sync paths deliberately stay live regardless, so a transaction
 * that was already in flight when this was switched off still credits instead of
 * taking someone's money and stranding it.
 */
export const isCoinPackCheckoutEnabled = () =>
    process.env.COIN_PACK_CHECKOUT_ENABLED === "true";

/**
 * Coin pack metadata the app owns -- how many coins a pack grants, what it is
 * called, which badge it wears. The *price* is deliberately not here: Paddle
 * decides that, and `priceMinor` below is only the fallback shown when Paddle
 * cannot be reached. Anything that displays a pack must go through
 * getPublicCoinPacks(), which overlays the live amount.
 */
const getInternalCoinPacks = (): InternalCoinPack[] => [
    {
        id: "coins_100",
        title: "Starter Pack",
        priceMinor: 99,
        currency: "USD",
        coins: 100,
        equivalentAds: 10,
        badge: null,
        paddlePriceId: process.env.PADDLE_PRICE_COINS_100?.trim() || "",
    },
    {
        id: "coins_600",
        title: "Boost Pack",
        priceMinor: 499,
        currency: "USD",
        coins: 600,
        equivalentAds: 60,
        badge: "Best start",
        paddlePriceId: process.env.PADDLE_PRICE_COINS_600?.trim() || "",
    },
    {
        id: "coins_1300",
        title: "Creator Pack",
        priceMinor: 999,
        currency: "USD",
        coins: 1300,
        equivalentAds: 130,
        badge: "Popular",
        paddlePriceId: process.env.PADDLE_PRICE_COINS_1300?.trim() || "",
    },
    {
        id: "coins_4500",
        title: "Power Pack",
        priceMinor: 2999,
        currency: "USD",
        coins: 4500,
        equivalentAds: 450,
        badge: "Best value",
        paddlePriceId: process.env.PADDLE_PRICE_COINS_4500?.trim() || "",
    },
];

const toPublicCoinPack = ({ paddlePriceId: _paddlePriceId, ...pack }: InternalCoinPack) => pack;

export const getPublicCoinPacks = async (
    options: { customerIp?: string | undefined } = {}
): Promise<CoinPack[]> => {
    // Nothing to show, and no reason to spend a Paddle call pricing packs that
    // cannot be bought.
    if (!isCoinPackCheckoutEnabled()) return [];

    const packs = getInternalCoinPacks();
    const livePrices = await getLivePaddlePrices(
        packs.map((pack) => pack.paddlePriceId),
        options
    );

    return packs.map((pack) => {
        const live = livePrices.get(pack.paddlePriceId);
        return toPublicCoinPack(
            live
                ? {
                      ...pack,
                      priceMinor: live.amountMinor,
                      currency: live.currency,
                  }
                : pack
        );
    });
};

const getCoinPack = (coinPackId: string) => {
    const pack = getInternalCoinPacks().find((item) => item.id === coinPackId);
    if (!pack) {
        throw new PaddleServiceError("Coin pack not found", 404);
    }
    return pack;
};

type PaddlePriceValidationTarget = {
    kind: "coin_pack" | "membership";
    id: string;
    title: string;
    priceId: string;
    source: string;
};

const getCoinPackPriceEnvName = (coinPackId: string) =>
    `PADDLE_PRICE_${coinPackId.toUpperCase()}`;

export const validatePaddlePriceIdsOnStartup = async () => {
    if (
        process.env.PAYMENT_CHECKOUT_ENABLED !== "true" ||
        process.env.PADDLE_DEMO_MODE === "true"
    ) {
        return;
    }

    // Skipped entirely when coin packs are not for sale, otherwise every boot
    // logs four warnings about price ids nobody is expected to configure.
    const coinPackTargets: PaddlePriceValidationTarget[] = isCoinPackCheckoutEnabled()
        ? getInternalCoinPacks().map((pack) => ({
              kind: "coin_pack",
              id: pack.id,
              title: pack.title,
              priceId: pack.paddlePriceId,
              source: getCoinPackPriceEnvName(pack.id),
          }))
        : [];
    // Coin-priced plans (the 3-Day pass) are bought with the wallet and never
    // open a Paddle checkout, so they have no price id to validate. Including
    // them meant a "Paddle price id is missing" warning on every single boot
    // for a plan that is working exactly as intended -- which is how a warning
    // meant to catch real misconfiguration becomes noise people scroll past.
    const activePlans = await db
        .select({
            id: membershipPlans.id,
            title: membershipPlans.title,
            priceMinor: membershipPlans.priceMinor,
            currency: membershipPlans.currency,
            durationDays: membershipPlans.durationDays,
            paddlePriceId: membershipPlans.paddlePriceId,
        })
        .from(membershipPlans)
        .where(
            and(
                eq(membershipPlans.active, true),
                sql`${membershipPlans.currency} <> 'COIN'`
            )
        );

    const membershipTargets: PaddlePriceValidationTarget[] = activePlans.map((plan) => ({
        kind: "membership",
        id: plan.id,
        title: plan.title,
        priceId: getMembershipPriceId(plan),
        source: plan.paddlePriceId?.trim()
            ? "membership_plans.paddle_price_id"
            : getMembershipFallbackPriceEnvName(plan.id) || "unconfigured",
    }));
    const targets = [...coinPackTargets, ...membershipTargets];
    const validTargets: PaddlePriceValidationTarget[] = [];

    for (const target of targets) {
        if (!target.priceId) {
            console.warn("Paddle price id is missing", {
                mode: PADDLE_ENV,
                kind: target.kind,
                id: target.id,
                title: target.title,
                source: target.source,
            });
            continue;
        }

        if (!PADDLE_PRICE_ID_PATTERN.test(target.priceId)) {
            console.warn("Paddle price id is malformed", {
                mode: PADDLE_ENV,
                kind: target.kind,
                id: target.id,
                title: target.title,
                source: target.source,
                priceId: target.priceId,
            });
            continue;
        }

        validTargets.push(target);
    }

    if (validTargets.length === 0) {
        return;
    }

    if (process.env.PADDLE_VALIDATE_PRICE_IDS_ON_STARTUP !== "true") {
        return;
    }

    let apiKey = "";
    try {
        apiKey = getPaddleApiKey();
    } catch (error) {
        console.warn("Paddle price id validation skipped: invalid API key", {
            mode: PADDLE_ENV,
            error: error instanceof Error ? error.message : String(error),
        });
        return;
    }

    if (!apiKey) {
        console.warn("Paddle price id validation skipped: PADDLE_API_KEY is not configured", {
            mode: PADDLE_ENV,
        });
        return;
    }

    await Promise.all(
        validTargets.map(async (target) => {
            try {
                const response = await fetch(
                    `${PADDLE_API_BASE}/prices/${encodeURIComponent(target.priceId)}`,
                    {
                        headers: { Authorization: `Bearer ${apiKey}` },
                        signal: AbortSignal.timeout(10000),
                    }
                );
                const payload = (await response.json().catch(() => null)) as {
                    error?: { code?: string; detail?: string; message?: string; type?: string };
                } | null;

                if (!response.ok) {
                    console.warn("Paddle price id validation failed", {
                        mode: PADDLE_ENV,
                        kind: target.kind,
                        id: target.id,
                        title: target.title,
                        source: target.source,
                        priceId: target.priceId,
                        status: response.status,
                        error: payload?.error,
                    });
                }
            } catch (error) {
                console.warn("Paddle price id validation request failed", {
                    mode: PADDLE_ENV,
                    kind: target.kind,
                    id: target.id,
                    title: target.title,
                    source: target.source,
                    priceId: target.priceId,
                    error: error instanceof Error ? error.message : String(error),
                });
            }
        })
    );
};

const buildCoinPackPaymentFromTransaction = (
    providerTransactionId: string,
    customData: Record<string, unknown>,
    order?: typeof paddleCoinOrders.$inferSelect,
    currencyCode?: string | null,
    amountMinor?: number
): PaddleCoinPackPayment => {
    const userId = typeof customData.userId === "string" ? customData.userId : order?.userId;
    const coinPackId = typeof customData.coinPackId === "string" ? customData.coinPackId : order?.coinPackId;
    const idempotencyKey =
        typeof customData.idempotencyKey === "string" ? customData.idempotencyKey : order?.idempotencyKey;

    if (!userId || !coinPackId || !idempotencyKey) {
        throw new PaddleServiceError("Paddle transaction is missing coin order metadata", 422);
    }

    const pack = getCoinPack(coinPackId);
    const paidAmountMinor = amountMinor ?? order?.amountMinor ?? pack.priceMinor;
    const paidCurrency =
        normalizeCurrencyCode(currencyCode) ?? normalizeCurrencyCode(order?.currency) ?? pack.currency;

    return {
        userId,
        coinPackId: pack.id,
        coins: pack.coins,
        amountMinor: paidAmountMinor,
        currency: paidCurrency,
        providerTransactionId,
        idempotencyKey,
    };
};

const buildMembershipPaymentFromTransaction = (
    providerTransactionId: string,
    customData: Record<string, unknown>,
    order: typeof membershipOrders.$inferSelect,
    plan: typeof membershipPlans.$inferSelect,
    currencyCode?: string | null,
    amountMinor?: number,
    // Carried through even though only the webhook used to read it: the app
    // syncs the transaction the moment the checkout browser closes, and
    // whichever of the two paths lands first marks the order paid and settles
    // the row. Dropping it here left subscriptions with a null
    // paddle_subscription_id, which is what getActivePaddleSubscription and the
    // cancel endpoint both key off -- so the buyer had no way to stop renewals.
    paddleSubscriptionId?: string | null
): PaddleMembershipPayment => {
    const userId = typeof customData.userId === "string" ? customData.userId : order.userId;
    const planId = typeof customData.planId === "string" ? customData.planId : order.planId;
    const idempotencyKey =
        typeof customData.idempotencyKey === "string" ? customData.idempotencyKey : order.idempotencyKey;
    const customDurationDays = Number(customData.durationDays);
    const durationDays = Number.isFinite(customDurationDays) && customDurationDays > 0
        ? customDurationDays
        : plan.durationDays;

    if (!userId || !planId || !idempotencyKey || !Number.isFinite(durationDays)) {
        throw new PaddleServiceError("Paddle transaction is missing membership metadata", 422);
    }

    const paidAmountMinor = amountMinor ?? order.amountMinor ?? plan.priceMinor;
    const paidCurrency =
        normalizeMembershipCurrency(currencyCode) ??
        normalizeMembershipCurrency(order.currency) ??
        normalizeMembershipCurrency(plan.currency) ??
        plan.currency;

    return {
        userId,
        planId,
        durationDays,
        amountMinor: paidAmountMinor,
        currency: paidCurrency,
        providerTransactionId,
        idempotencyKey,
        paddleSubscriptionId: paddleSubscriptionId ?? undefined,
    };
};

const parsePaddleSignatureHeader = (signatureHeader: string) => {
    const parts = new Map<string, string>();
    for (const rawPart of signatureHeader.split(";")) {
        const [key, ...valueParts] = rawPart.split("=");
        if (!key || valueParts.length === 0) continue;
        parts.set(key.trim(), valueParts.join("=").trim());
    }
    return {
        timestamp: parts.get("ts"),
        signature: parts.get("h1"),
    };
};

const verifyPaddleWebhookSignature = (rawBody: Buffer, signatureHeader: unknown) => {
    const secret = process.env.PADDLE_WEBHOOK_SECRET?.trim();
    if (!secret) {
        throw new PaddleServiceError("Paddle webhook secret is not configured", 503);
    }

    if (typeof signatureHeader !== "string") {
        throw new PaddleServiceError("Missing Paddle signature", 401);
    }

    const { timestamp, signature } = parsePaddleSignatureHeader(signatureHeader);
    if (!timestamp || !signature) {
        throw new PaddleServiceError("Invalid Paddle signature", 401);
    }

    const expectedHex = createHmac("sha256", secret)
        .update(`${timestamp}:${rawBody.toString("utf8")}`)
        .digest("hex");

    const expected = Buffer.from(expectedHex, "hex");
    const actual = Buffer.from(signature, "hex");
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
        throw new PaddleServiceError("Invalid Paddle signature", 401);
    }
};

type PaddleWebhookEvent = {
    event_type?: string;
    data?: {
        id?: string;
        status?: string;
        currency_code?: string;
        /** Set on transactions that belong to a recurring subscription. */
        subscription_id?: string;
        details?: {
            totals?: {
                grand_total?: string | number | null;
            } | null;
        } | null;
        custom_data?: Record<string, unknown>;
    };
};

const TRANSACTION_EVENT_TYPES = new Set([
    "transaction.completed",
    "transaction.paid",
]);

/**
 * Subscription lifecycle, as far as this codebase cares about it.
 *
 * Access is granted as stacked fixed-length periods, not as a live subscription
 * status, so a cancellation does not revoke anything -- the buyer keeps what
 * they already paid for and simply stops renewing. These events therefore only
 * update the auto-renew flag that the app displays.
 */
const SUBSCRIPTION_EVENT_STATES: Record<string, PaddleSubscriptionLifecycle["state"]> = {
    "subscription.canceled": "canceled",
    "subscription.paused": "paused",
    "subscription.resumed": "resumed",
};

export const parsePaddleSubscriptionLifecycle = (
    rawBody: Buffer,
    signatureHeader: unknown
): PaddleSubscriptionLifecycle | null => {
    verifyPaddleWebhookSignature(rawBody, signatureHeader);

    const event = JSON.parse(rawBody.toString("utf8")) as PaddleWebhookEvent;
    const state = event.event_type
        ? SUBSCRIPTION_EVENT_STATES[event.event_type]
        : undefined;
    if (!state) return null;

    // On subscription.* events the subscription is the subject, so its id is
    // data.id rather than data.subscription_id.
    const paddleSubscriptionId = event.data?.id;
    if (!paddleSubscriptionId) {
        throw new PaddleServiceError(
            "Paddle subscription webhook did not include a subscription id",
            422
        );
    }

    return { paddleSubscriptionId, state };
};

type PaddleTransactionData = NonNullable<PaddleTransactionPayload["data"]>;

const parseVerifiedWebhookEvent = (
    rawBody: Buffer,
    signatureHeader: unknown
): PaddleWebhookEvent | null => {
    verifyPaddleWebhookSignature(rawBody, signatureHeader);

    const event = JSON.parse(rawBody.toString("utf8")) as PaddleWebhookEvent;
    if (!event.event_type || !TRANSACTION_EVENT_TYPES.has(event.event_type)) {
        return null;
    }

    if (!event.data?.id) {
        throw new PaddleServiceError("Paddle webhook did not include a transaction id", 422);
    }

    return event;
};

type PaddleSyncResult<TPayment> = {
    status: string;
    alreadyCredited: boolean;
    payment: TPayment | null;
};

const syncPaddleTransaction = async <
    TOrder extends { userId: string; status: string },
    TContext,
    TPayment,
>(input: {
    userId: string;
    providerTransactionId: string;
    loadOrder: (transactionId: string) => Promise<TOrder | undefined>;
    loadContext: (order: TOrder) => Promise<TContext>;
    buildPayment: (
        transaction: PaddleTransactionData,
        order: TOrder,
        context: TContext
    ) => TPayment;
    notFoundMessage: string;
    logMessage: string;
    verificationFailureMessage: string;
}): Promise<PaddleSyncResult<TPayment>> => {
    const transactionId = input.providerTransactionId.trim();
    if (!/^txn_[A-Za-z0-9]+$/.test(transactionId)) {
        throw new PaddleServiceError("Invalid Paddle transaction id", 400);
    }

    const order = await input.loadOrder(transactionId);
    if (!order) {
        throw new PaddleServiceError(input.notFoundMessage, 404);
    }

    if (order.userId !== input.userId) {
        throw new PaddleServiceError("Paddle transaction belongs to another user", 403);
    }

    if (order.status === "paid") {
        return { status: "paid", alreadyCredited: true, payment: null };
    }

    const context = await input.loadContext(order);
    const apiKey = getPaddleApiKey();
    if (!apiKey) {
        throw new PaddleServiceError("Paddle API key is not configured", 503);
    }

    const paddleResponse = await fetch(`${PADDLE_API_BASE}/transactions/${transactionId}`, {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(15000),
    });
    const paddlePayload = (await paddleResponse.json().catch(() => null)) as PaddleTransactionPayload | null;

    if (!paddleResponse.ok) {
        console.error(input.logMessage, {
            status: paddleResponse.status,
            mode: PADDLE_ENV,
            transactionId,
            error: paddlePayload?.error,
        });

        throw new PaddleServiceError(
            paddlePayload?.error?.detail ||
                paddlePayload?.error?.message ||
                input.verificationFailureMessage,
            502
        );
    }

    const transaction = paddlePayload?.data;
    if (!transaction?.id) {
        throw new PaddleServiceError("Paddle did not return a transaction", 502);
    }

    const status = transaction.status ?? "unknown";
    if (!PAID_TRANSACTION_STATUSES.has(status)) {
        return { status, alreadyCredited: false, payment: null };
    }

    return {
        status,
        alreadyCredited: false,
        payment: input.buildPayment(transaction, order, context),
    };
};
const upsertPendingCoinOrder = async (input: {
    userId: string;
    pack: InternalCoinPack;
    idempotencyKey: string;
    providerTransactionId: string;
    checkoutUrl?: string | undefined;
}) => {
    await db
        .insert(paddleCoinOrders)
        .values({
            userId: input.userId,
            coinPackId: input.pack.id,
            coins: input.pack.coins,
            amountMinor: input.pack.priceMinor,
            currency: input.pack.currency,
            status: "pending",
            idempotencyKey: input.idempotencyKey,
            providerTransactionId: input.providerTransactionId,
            checkoutUrl: input.checkoutUrl,
        })
        .onConflictDoUpdate({
            target: [paddleCoinOrders.userId, paddleCoinOrders.idempotencyKey],
            set: {
                providerTransactionId: input.providerTransactionId,
                checkoutUrl: input.checkoutUrl,
                updatedAt: new Date(),
            },
        });
};

export const createPaddleCoinPackCheckout = async ({
    userId,
    coinPackId,
    idempotencyKey,
    successUrl,
    cancelUrl,
}: CreatePaddleCoinPackCheckoutInput) => {
    if (!isCoinPackCheckoutEnabled()) {
        throw new PaddleServiceError("Coin packs are not for sale", 404);
    }

    const pack = getCoinPack(coinPackId);
    const safeSuccessUrl = withCheckoutParams(sanitizeReturnUrl(successUrl, getDefaultSuccessUrl()), pack);
    const safeCancelUrl = withCheckoutParams(sanitizeReturnUrl(cancelUrl, getDefaultCancelUrl()), pack);

    if (process.env.PADDLE_DEMO_MODE === "true") {
        const transactionId = `demo_${randomUUID()}`;
        await upsertPendingCoinOrder({
            userId,
            pack,
            idempotencyKey,
            providerTransactionId: transactionId,
            checkoutUrl: safeSuccessUrl,
        });

        return {
            success: true,
            checkoutUrl: safeSuccessUrl,
            transactionId,
            mode: "demo" as const,
            coinPack: toPublicCoinPack(pack),
            demoPayment: {
                userId,
                coinPackId: pack.id,
                coins: pack.coins,
                amountMinor: pack.priceMinor,
                currency: pack.currency,
                providerTransactionId: transactionId,
                idempotencyKey,
            } satisfies PaddleCoinPackPayment,
        };
    }

    if (process.env.PAYMENT_CHECKOUT_ENABLED !== "true") {
        throw new PaddleServiceError("Payment checkout is not available yet", 503);
    }

    const apiKey = getPaddleApiKey();
    if (!apiKey) {
        throw new PaddleServiceError("Paddle API key is not configured", 503);
    }

    if (!pack.paddlePriceId) {
        throw new PaddleServiceError("Paddle price id is not configured for this coin pack", 503);
    }

    const configuredCheckoutUrl = getPaddleCheckoutUrl();
    const body: Record<string, unknown> = {
        items: [{ price_id: pack.paddlePriceId, quantity: 1 }],
        collection_mode: "automatic",
        custom_data: {
            userId,
            coinPackId: pack.id,
            coins: pack.coins,
            idempotencyKey,
            successUrl: safeSuccessUrl,
            cancelUrl: safeCancelUrl,
        },
    };

    console.info("Paddle coin pack checkout: sending price id", {
        mode: PADDLE_ENV,
        userId,
        coinPackId: pack.id,
        priceId: pack.paddlePriceId,
    });

    const paddleResponse = await fetch(`${PADDLE_API_BASE}/transactions`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
    });

    const paddlePayload = (await paddleResponse.json().catch(() => null)) as {
        data?: { id?: string; checkout?: { url?: string } };
        error?: { code?: string; detail?: string; message?: string; type?: string };
    } | null;

    if (!paddleResponse.ok) {
        console.error("Paddle checkout creation failed", {
            status: paddleResponse.status,
            mode: PADDLE_ENV,
            apiKeyPrefix: apiKey.slice(0, 16),
            priceIdPrefix: pack.paddlePriceId.slice(0, 8),
            error: paddlePayload?.error,
        });

        throw new PaddleServiceError(
            paddlePayload?.error?.detail ||
                paddlePayload?.error?.message ||
                "Paddle checkout could not be created",
            502
        );
    }

    const transactionId = paddlePayload?.data?.id;
    const paddleCheckoutUrl = paddlePayload?.data?.checkout?.url;
    if (!transactionId) {
        throw new PaddleServiceError("Paddle did not return a transaction id", 502);
    }

    const checkoutUrl = resolveCheckoutUrl(
        configuredCheckoutUrl,
        paddleCheckoutUrl,
        (url) => withTransactionParams(url, transactionId, pack)
    );
    if (!checkoutUrl) {
        throw new PaddleServiceError("Paddle did not return a checkout URL", 502);
    }

    await upsertPendingCoinOrder({
        userId,
        pack,
        idempotencyKey,
        providerTransactionId: transactionId,
        checkoutUrl,
    });

    return {
        success: true,
        checkoutUrl,
        transactionId,
        mode: PADDLE_ENV,
        cancelUrl: safeCancelUrl,
        coinPack: toPublicCoinPack(pack),
    };
};

export const createPaddleMembershipCheckout = async ({
    userId,
    plan,
    idempotencyKey,
    successUrl,
    cancelUrl,
}: CreatePaddleMembershipCheckoutInput) => {
    const safeSuccessUrl = withMembershipCheckoutParams(
        sanitizeReturnUrl(successUrl, getDefaultSuccessUrl()),
        plan
    );
    const safeCancelUrl = withMembershipCheckoutParams(
        sanitizeReturnUrl(cancelUrl, getDefaultCancelUrl()),
        plan
    );

    if (process.env.PADDLE_DEMO_MODE === "true") {
        const transactionId = `demo_${randomUUID()}`;
        return {
            success: true,
            checkoutUrl: safeSuccessUrl,
            transactionId,
            mode: "demo" as const,
            demoPayment: {
                userId,
                planId: plan.id,
                durationDays: plan.durationDays,
                amountMinor: plan.priceMinor,
                currency: plan.currency,
                providerTransactionId: transactionId,
                idempotencyKey,
            } satisfies PaddleMembershipPayment,
        };
    }

    if (process.env.PAYMENT_CHECKOUT_ENABLED !== "true") {
        throw new PaddleServiceError("Payment checkout is not available yet", 503);
    }

    const apiKey = getPaddleApiKey();
    if (!apiKey) {
        throw new PaddleServiceError("Paddle API key is not configured", 503);
    }

    const priceId = getMembershipPriceId(plan);
    if (!priceId) {
        throw new PaddleServiceError("Paddle price id is not configured for this membership plan", 503);
    }

    // No displayed-vs-charged price check any more, and none is needed: the
    // paywall renders whatever getLivePaddlePrices() read from this same price
    // id, so the two cannot disagree. The old guard existed only because
    // membership_plans.price_minor was a second, independently edited copy of
    // the price -- see paddle-catalog.service.ts.
    console.info("Paddle membership checkout: sending price id", {
        mode: PADDLE_ENV,
        userId,
        planId: plan.id,
        priceId,
    });

    const body: Record<string, unknown> = {
        items: [{ price_id: priceId, quantity: 1 }],
        collection_mode: "automatic",
        custom_data: {
            purchase: "membership",
            userId,
            planId: plan.id,
            durationDays: plan.durationDays,
            idempotencyKey,
            successUrl: safeSuccessUrl,
            cancelUrl: safeCancelUrl,
        },
    };

    const paddleResponse = await fetch(`${PADDLE_API_BASE}/transactions`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
    });

    const paddlePayload = (await paddleResponse.json().catch(() => null)) as {
        data?: { id?: string; checkout?: { url?: string } };
        error?: { code?: string; detail?: string; message?: string; type?: string };
    } | null;

    if (!paddleResponse.ok) {
        console.error("Paddle membership checkout creation failed", {
            status: paddleResponse.status,
            mode: PADDLE_ENV,
            apiKeyPrefix: apiKey.slice(0, 16),
            priceIdPrefix: priceId.slice(0, 8),
            error: paddlePayload?.error,
        });

        throw new PaddleServiceError(
            paddlePayload?.error?.detail ||
                paddlePayload?.error?.message ||
                "Paddle membership checkout could not be created",
            502
        );
    }

    const transactionId = paddlePayload?.data?.id;
    const paddleCheckoutUrl = paddlePayload?.data?.checkout?.url;
    if (!transactionId) {
        throw new PaddleServiceError("Paddle did not return a transaction id", 502);
    }

    const configuredCheckoutUrl = getPaddleCheckoutUrl();
    const checkoutUrl = resolveCheckoutUrl(
        configuredCheckoutUrl,
        paddleCheckoutUrl,
        (url) => withMembershipTransactionParams(url, transactionId, plan)
    );
    if (!checkoutUrl) {
        throw new PaddleServiceError("Paddle did not return a checkout URL", 502);
    }

    return {
        success: true,
        checkoutUrl,
        transactionId,
        mode: PADDLE_ENV,
        cancelUrl: safeCancelUrl,
    };
};
export const parsePaddleCoinPackPayment = async (
    rawBody: Buffer,
    signatureHeader: unknown
): Promise<PaddleCoinPackPayment | null> => {
    const event = parseVerifiedWebhookEvent(rawBody, signatureHeader);
    if (!event) return null;

    const providerTransactionId = event.data!.id!;
    const customData = event.data?.custom_data ?? {};
    if (customData.purchase === "membership" || customData.planId) {
        return null;
    }

    const [order] = await db
        .select()
        .from(paddleCoinOrders)
        .where(eq(paddleCoinOrders.providerTransactionId, providerTransactionId))
        .limit(1);

    // Nothing ties this transaction to a coin purchase: no order row from a
    // checkout this app opened, and no coin metadata on the event itself.
    //
    // Declining is the point. This parser runs FIRST in handlePaddleWebhook, so
    // throwing here ends the request before parsePaddleMembershipPayment ever
    // sees it -- which would 422 a renewal whose custom_data did not carry
    // over, and 422 every transaction that did not originate in this app
    // (dashboard-created invoices, adjustments), leaving Paddle retrying a
    // webhook nothing could ever accept. Returning null hands it to the
    // membership parser, and failing that to the handler's "ignored" branch.
    //
    // Deliberately not gated on isCoinPackCheckoutEnabled(): a coin order that
    // was already in flight when coin sales were switched off must still
    // credit, and the order lookup above is what decides that.
    const hasCoinMetadata = typeof customData.coinPackId === "string";
    if (!order && !hasCoinMetadata) {
        return null;
    }

    return buildCoinPackPaymentFromTransaction(
        providerTransactionId,
        customData,
        order,
        event.data?.currency_code,
        parsePaddleAmountMinor(event.data?.details?.totals?.grand_total)
    );
};

export const parsePaddleMembershipPayment = async (
    rawBody: Buffer,
    signatureHeader: unknown
): Promise<PaddleMembershipPayment | null> => {
    const event = parseVerifiedWebhookEvent(rawBody, signatureHeader);
    if (!event) return null;

    const providerTransactionId = event.data!.id!;
    const customData = event.data?.custom_data ?? {};
    if (customData.purchase !== "membership" && !customData.planId) {
        return null;
    }

    const userId = typeof customData.userId === "string" ? customData.userId : "";
    const planId = typeof customData.planId === "string" ? customData.planId : "";
    const idempotencyKey =
        typeof customData.idempotencyKey === "string" ? customData.idempotencyKey : "";
    const durationDays = Number(customData.durationDays);

    if (!userId || !planId || !idempotencyKey || !Number.isFinite(durationDays)) {
        throw new PaddleServiceError("Paddle transaction is missing membership metadata", 422);
    }

    const paddleSubscriptionId = event.data?.subscription_id;

    const [order] = await db
        .select()
        .from(membershipOrders)
        .where(eq(membershipOrders.providerOrderId, providerTransactionId))
        .limit(1);

    if (!order) {
        // A renewal: Paddle copies the original checkout's custom_data onto the
        // subscription, so every billing cycle arrives with the userId and planId
        // intact but with a transaction id nothing has seen before. Refusing it
        // for want of an order row would mean taking the payment and granting
        // nothing, so the credit path creates the row instead.
        if (!paddleSubscriptionId) {
            throw new PaddleServiceError(
                "Membership order was not found for this Paddle transaction",
                404
            );
        }

        const [renewalPlan] = await db
            .select()
            .from(membershipPlans)
            .where(eq(membershipPlans.id, planId))
            .limit(1);

        if (!renewalPlan) {
            throw new PaddleServiceError("Membership plan not found", 404);
        }

        return {
            userId,
            planId,
            durationDays: Number.isFinite(durationDays) && durationDays > 0
                ? durationDays
                : renewalPlan.durationDays,
            amountMinor:
                parsePaddleAmountMinor(event.data?.details?.totals?.grand_total) ??
                renewalPlan.priceMinor,
            currency:
                normalizeMembershipCurrency(event.data?.currency_code) ??
                renewalPlan.currency,
            providerTransactionId,
            // The inherited key is identical on every cycle, and orders are unique
            // per (userId, idempotencyKey) -- reusing it would make the second
            // renewal collide with the first. The transaction id is unique per
            // cycle and is what actually identifies this payment.
            idempotencyKey: `paddle-renewal:${providerTransactionId}`,
            paddleSubscriptionId,
            isRenewal: true,
        };
    }

    const [plan] = await db
        .select()
        .from(membershipPlans)
        .where(eq(membershipPlans.id, order.planId))
        .limit(1);

    if (!plan) {
        throw new PaddleServiceError("Membership plan not found", 404);
    }

    return {
        ...buildMembershipPaymentFromTransaction(
            providerTransactionId,
            customData,
            order,
            plan,
            event.data?.currency_code,
            parsePaddleAmountMinor(event.data?.details?.totals?.grand_total)
        ),
        paddleSubscriptionId,
        isRenewal: false,
    };
};

export const syncPaddleCoinPackTransaction = async (
    userId: string,
    providerTransactionId: string
): Promise<PaddleSyncResult<PaddleCoinPackPayment>> =>
    syncPaddleTransaction({
        userId,
        providerTransactionId,
        loadOrder: async (transactionId) => {
            const [order] = await db
                .select()
                .from(paddleCoinOrders)
                .where(eq(paddleCoinOrders.providerTransactionId, transactionId))
                .limit(1);
            return order;
        },
        loadContext: async () => undefined,
        buildPayment: (transaction, order) =>
            buildCoinPackPaymentFromTransaction(
                transaction.id!,
                transaction.custom_data ?? {},
                order,
                transaction.currency_code,
                parsePaddleAmountMinor(transaction.details?.totals?.grand_total)
            ),
        notFoundMessage: "Coin order was not found for this Paddle transaction",
        logMessage: "Paddle transaction sync failed",
        verificationFailureMessage: "Paddle transaction could not be verified",
    });

export const syncPaddleMembershipTransaction = async (
    userId: string,
    providerTransactionId: string
): Promise<PaddleSyncResult<PaddleMembershipPayment>> =>
    syncPaddleTransaction({
        userId,
        providerTransactionId,
        loadOrder: async (transactionId) => {
            const [order] = await db
                .select()
                .from(membershipOrders)
                .where(eq(membershipOrders.providerOrderId, transactionId))
                .limit(1);
            return order;
        },
        loadContext: async (order) => {
            const [plan] = await db
                .select()
                .from(membershipPlans)
                .where(eq(membershipPlans.id, order.planId))
                .limit(1);

            if (!plan) {
                throw new PaddleServiceError("Membership plan not found", 404);
            }

            return plan;
        },
        buildPayment: (transaction, order, plan) =>
            buildMembershipPaymentFromTransaction(
                transaction.id!,
                transaction.custom_data ?? {},
                order,
                plan,
                transaction.currency_code,
                parsePaddleAmountMinor(transaction.details?.totals?.grand_total),
                transaction.subscription_id
            ),
        notFoundMessage: "Membership order was not found for this Paddle transaction",
        logMessage: "Paddle membership transaction sync failed",
        verificationFailureMessage: "Paddle membership transaction could not be verified",
    });

/**
 * Cancels a Paddle subscription at the end of the period already paid for.
 *
 * `next_billing_period`, never `immediately`: access here is stacked fixed-length
 * periods that were paid for up front, so an immediate cancel would take away
 * time the customer already owns and invite a refund dispute. This stops the
 * next charge and nothing else -- which is also why no access rows are touched.
 *
 * Treats "already cancelled" as success. A user tapping cancel twice, or
 * cancelling in Paddle's portal first, should not see an error for reaching the
 * state they asked for.
 */
export const cancelPaddleSubscription = async (paddleSubscriptionId: string) => {
    const apiKey = getPaddleApiKey();
    if (!apiKey) {
        throw new PaddleServiceError("Paddle API key is not configured", 503);
    }

    const response = await fetch(
        `${PADDLE_API_BASE}/subscriptions/${encodeURIComponent(paddleSubscriptionId)}/cancel`,
        {
            method: "POST",
            headers: {
                Authorization: `Bearer ${apiKey}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ effective_from: "next_billing_period" }),
            signal: AbortSignal.timeout(15000),
        }
    );

    const payload = (await response.json().catch(() => null)) as {
        data?: { status?: string; scheduled_change?: { action?: string } | null };
        error?: { code?: string; detail?: string; message?: string };
    } | null;

    if (!response.ok) {
        const alreadyCancelled =
            response.status === 409 ||
            payload?.error?.code === "subscription_update_when_canceled";

        if (!alreadyCancelled) {
            console.error("Paddle subscription cancel failed", {
                mode: PADDLE_ENV,
                status: response.status,
                paddleSubscriptionId,
                error: payload?.error,
            });

            throw new PaddleServiceError(
                payload?.error?.detail ||
                    payload?.error?.message ||
                    "Your subscription could not be cancelled. Please try again.",
                502
            );
        }
    }

    return {
        status: payload?.data?.status ?? "canceled",
        scheduledAction: payload?.data?.scheduled_change?.action ?? "cancel",
    };
};

export const markPaddleCoinOrderFailed = async (providerTransactionId: string) => {
    await db
        .update(paddleCoinOrders)
        .set({ status: "failed", updatedAt: new Date() })
        .where(
            and(
                eq(paddleCoinOrders.providerTransactionId, providerTransactionId),
                eq(paddleCoinOrders.status, "pending")
            )
        );
};

export const markPaddleMembershipOrderFailed = async (providerTransactionId: string) => {
    await db
        .update(membershipOrders)
        .set({ status: "failed", updatedAt: new Date() })
        .where(
            and(
                eq(membershipOrders.providerOrderId, providerTransactionId),
                eq(membershipOrders.status, "pending")
            )
        );
};
