import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

import { and, eq } from "drizzle-orm";

import { db } from "../db/index.js";
import { membershipOrders, membershipPlans, paddleCoinOrders } from "../db/schema.js";
import {
    getMembershipFallbackPriceEnvName,
    membershipPriceMatchesPlan,
    resolveMembershipPriceId,
} from "./paddle-pricing.utils.js";

export type CoinPack = {
    id: string;
    title: string;
    priceMinor: number;
    currency: "USD";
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
};

type PaddleTransactionPayload = {
    data?: {
        id?: string;
        status?: string;
        currency_code?: string;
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
    let normalized = value?.trim() ?? "";
    if (!normalized) return "";

    normalized = normalized
        .replace(/^PADDLE_API_KEY\s*=\s*/i, "")
        .replace(/^Authorization\s*:\s*/i, "")
        .replace(/^Bearer\s+/i, "")
        .trim()
        .replace(/^["'`]+|["'`]+$/g, "")
        .trim();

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

const getFrontendUrl = () =>
    process.env.FRONTEND_URL?.trim() || "https://dashboard.aurax.fit";

const getDefaultSuccessUrl = () =>
    process.env.PADDLE_SUCCESS_URL?.trim() ||
    `${getFrontendUrl().replace(/\/$/, "")}/payment/success`;

const getDefaultCancelUrl = () =>
    process.env.PADDLE_CANCEL_URL?.trim() ||
    `${getFrontendUrl().replace(/\/$/, "")}/payment/cancelled`;

const getPaddleCheckoutUrl = () => process.env.PADDLE_CHECKOUT_URL?.trim();

const withPaddleClientParams = (url: string, clientToken: string) => {
    const parsed = new URL(url);
    parsed.searchParams.set("client_token", clientToken);
    parsed.searchParams.set("paddle_client_token", clientToken);
    parsed.searchParams.set("paddle_env", PADDLE_ENV);
    parsed.searchParams.set("environment", PADDLE_ENV);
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

const readAllowedReturnOrigins = () => {
    const origins = new Set<string>();

    try {
        origins.add(new URL(getFrontendUrl()).origin);
    } catch {
        // FRONTEND_URL validation belongs to deployment config; fall back below.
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

/**
 * Refuses to open a checkout whose Paddle price does not match the price the
 * app is displaying. `membership_plans.price_minor` is only the *displayed*
 * amount -- Paddle charges whatever the price object says -- so without this
 * the two drift silently and the customer is charged something they never saw.
 *
 * Compares against `unit_price`, which is pre-tax and therefore directly
 * comparable to `price_minor`. The webhook's `grand_total` is tax-inclusive
 * and cannot be equality-checked this way.
 *
 * Fails closed: any mismatch, malformed payload, or unreachable Paddle API
 * aborts the checkout rather than risking a wrong charge.
 */
const assertMembershipPriceMatchesPlan = async (
    apiKey: string,
    priceId: string,
    plan: MembershipCheckoutPlan
) => {
    type PaddlePricePayload = {
        data?: {
            unit_price?: { amount?: unknown; currency_code?: unknown };
        };
    };

    let payload: PaddlePricePayload | null;

    try {
        const response = await fetch(
            `${PADDLE_API_BASE}/prices/${encodeURIComponent(priceId)}`,
            {
                headers: { Authorization: `Bearer ${apiKey}` },
                signal: AbortSignal.timeout(10000),
            }
        );
        if (!response.ok) {
            throw new Error(`Paddle price lookup returned ${response.status}`);
        }
        payload = (await response.json()) as PaddlePricePayload | null;
    } catch (error) {
        console.error("Paddle price verification failed", {
            mode: PADDLE_ENV,
            planId: plan.id,
            priceId,
            error: error instanceof Error ? error.message : String(error),
        });
        throw new PaddleServiceError(
            "Membership pricing could not be verified",
            503
        );
    }

    const unitPrice = payload?.data?.unit_price;
    const paddleAmountMinor = parsePaddleAmountMinor(unitPrice?.amount);
    const paddleCurrency = normalizeCurrencyCode(
        typeof unitPrice?.currency_code === "string"
            ? unitPrice.currency_code
            : null
    );

    if (
        !membershipPriceMatchesPlan(
            { amountMinor: paddleAmountMinor, currency: paddleCurrency },
            plan
        )
    ) {
        console.error("Paddle price does not match the displayed plan price", {
            mode: PADDLE_ENV,
            planId: plan.id,
            priceId,
            displayed: { amountMinor: plan.priceMinor, currency: plan.currency },
            paddle: { amountMinor: paddleAmountMinor, currency: paddleCurrency },
        });
        throw new PaddleServiceError(
            "Membership pricing is out of date. Please try again later.",
            503
        );
    }
};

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

export const getPublicCoinPacks = (): CoinPack[] => getInternalCoinPacks().map(toPublicCoinPack);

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

    const coinPackTargets: PaddlePriceValidationTarget[] = getInternalCoinPacks().map((pack) => ({
        kind: "coin_pack",
        id: pack.id,
        title: pack.title,
        priceId: pack.paddlePriceId,
        source: getCoinPackPriceEnvName(pack.id),
    }));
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
        .where(eq(membershipPlans.active, true));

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
    amountMinor?: number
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
        details?: {
            totals?: {
                grand_total?: string | number | null;
            } | null;
        } | null;
        custom_data?: Record<string, unknown>;
    };
};

type PaddleTransactionData = NonNullable<PaddleTransactionPayload["data"]>;

const parseVerifiedWebhookEvent = (
    rawBody: Buffer,
    signatureHeader: unknown
): PaddleWebhookEvent | null => {
    verifyPaddleWebhookSignature(rawBody, signatureHeader);

    const event = JSON.parse(rawBody.toString("utf8")) as PaddleWebhookEvent;
    if (event.event_type !== "transaction.completed" && event.event_type !== "transaction.paid") {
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

    await assertMembershipPriceMatchesPlan(apiKey, priceId, plan);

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

    const [order] = await db
        .select()
        .from(membershipOrders)
        .where(eq(membershipOrders.providerOrderId, providerTransactionId))
        .limit(1);

    if (!order) {
        throw new PaddleServiceError("Membership order was not found for this Paddle transaction", 404);
    }

    const [plan] = await db
        .select()
        .from(membershipPlans)
        .where(eq(membershipPlans.id, order.planId))
        .limit(1);

    if (!plan) {
        throw new PaddleServiceError("Membership plan not found", 404);
    }

    return buildMembershipPaymentFromTransaction(
        providerTransactionId,
        customData,
        order,
        plan,
        event.data?.currency_code,
        parsePaddleAmountMinor(event.data?.details?.totals?.grand_total)
    );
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
                parsePaddleAmountMinor(transaction.details?.totals?.grand_total)
            ),
        notFoundMessage: "Membership order was not found for this Paddle transaction",
        logMessage: "Paddle membership transaction sync failed",
        verificationFailureMessage: "Paddle membership transaction could not be verified",
    });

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
