/**
 * Live prices, read from Paddle rather than stored in this codebase.
 *
 * Paddle is the only place that knows what a customer is actually charged, so
 * it is the only place worth asking. `membership_plans.price_minor` and the
 * amounts in `getInternalCoinPacks()` are kept purely as a fallback for when
 * Paddle is unreachable -- treating either as the source of truth is what made
 * repricing a two-place edit that silently drifted.
 *
 * Uses the pricing-preview endpoint rather than GET /prices because it returns
 * the total the customer pays, localized to their country and inclusive of tax,
 * which is what the paywall needs to display. Passing the buyer's IP lets Paddle
 * pick the currency; without it Paddle falls back to each price's base currency.
 */

import { sanitizePaddleApiKey } from "./paddle-credentials.utils.js";

const PADDLE_ENV = process.env.PADDLE_ENV === "live" ? "live" : "sandbox";
const PADDLE_API_BASE =
    PADDLE_ENV === "live"
        ? "https://api.paddle.com"
        : "https://sandbox-api.paddle.com";

/** Long enough to spare Paddle a call per paywall view, short enough that a
 *  price change in the dashboard shows up without a deploy. */
const CACHE_TTL_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 8000;
/**
 * Entries are keyed partly by the buyer's IP, so an unbounded map would grow
 * with every distinct visitor and never shrink. Evicting the oldest past this
 * point costs a Paddle call for whoever was evicted, which is far cheaper than
 * a slow leak in a long-lived process.
 */
const MAX_CACHE_ENTRIES = 500;

export type PaddleLivePrice = {
    priceId: string;
    amountMinor: number;
    currency: string;
    /** Paddle's own localized rendering, e.g. "₹99.00". */
    formatted: string | null;
};

type CacheEntry = {
    fetchedAt: number;
    prices: Map<string, PaddleLivePrice>;
};

const cache = new Map<string, CacheEntry>();

/** Exposed so tests and price-changing admin paths can force a refetch. */
export const clearPaddlePriceCache = () => cache.clear();

const parseAmountMinor = (value: unknown) => {
    if (typeof value === "number") {
        return Number.isSafeInteger(value) && value >= 0 ? value : undefined;
    }
    if (typeof value !== "string") return undefined;

    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) return undefined;

    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) ? parsed : undefined;
};

const normalizeCurrency = (value: unknown) => {
    const normalized =
        typeof value === "string" ? value.trim().toUpperCase() : "";
    return /^[A-Z]{3}$/.test(normalized) ? normalized : undefined;
};

type PricingPreviewPayload = {
    data?: {
        currency_code?: unknown;
        details?: {
            line_items?: Array<{
                price?: { id?: unknown };
                formatted_totals?: { total?: unknown };
                totals?: { total?: unknown };
            }>;
        };
    };
    error?: { detail?: string; message?: string };
};

/**
 * Same cleanup checkout applies, so a key pasted with quotes or a `Bearer `
 * prefix cannot work for checkout while silently failing here -- pricing
 * degrades to the stored fallback without an error, so that mismatch would go
 * unnoticed. Validation (right prefix for the environment, not a webhook
 * secret) is deliberately left to paddle.service, which fails loudly; pricing
 * must not throw.
 */
const getPaddleApiKey = () => sanitizePaddleApiKey(process.env.PADDLE_API_KEY);

/**
 * One request covers every price id, so a paywall render costs a single call
 * regardless of how many plans are on it.
 *
 * Never throws: a pricing outage must not take the paywall down with it, so
 * callers get an empty map and fall back to their stored amounts.
 */
const fetchPricesFromPaddle = async (
    priceIds: string[],
    customerIp: string | undefined
): Promise<Map<string, PaddleLivePrice>> => {
    const prices = new Map<string, PaddleLivePrice>();
    const apiKey = getPaddleApiKey();
    if (!apiKey || priceIds.length === 0) return prices;

    const body: Record<string, unknown> = {
        items: priceIds.map((priceId) => ({ price_id: priceId, quantity: 1 })),
    };
    if (customerIp) {
        body.customer_ip_address = customerIp;
    }

    let payload: PricingPreviewPayload | null;
    try {
        const response = await fetch(`${PADDLE_API_BASE}/pricing-preview`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${apiKey}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        payload = (await response.json().catch(() => null)) as
            | PricingPreviewPayload
            | null;

        if (!response.ok) {
            console.warn("Paddle pricing preview failed", {
                mode: PADDLE_ENV,
                status: response.status,
                error: payload?.error,
            });
            return prices;
        }
    } catch (error) {
        console.warn("Paddle pricing preview request failed", {
            mode: PADDLE_ENV,
            error: error instanceof Error ? error.message : String(error),
        });
        return prices;
    }

    const currency = normalizeCurrency(payload?.data?.currency_code);
    for (const lineItem of payload?.data?.details?.line_items ?? []) {
        const priceId =
            typeof lineItem.price?.id === "string" ? lineItem.price.id : "";
        const amountMinor = parseAmountMinor(lineItem.totals?.total);
        if (!priceId || amountMinor === undefined || !currency) continue;

        prices.set(priceId, {
            priceId,
            amountMinor,
            currency,
            formatted:
                typeof lineItem.formatted_totals?.total === "string"
                    ? lineItem.formatted_totals.total
                    : null,
        });
    }

    return prices;
};

/**
 * Live prices for the given ids, cached per country so buyers in different
 * markets do not read each other's currency.
 *
 * Returns only the ids Paddle answered for. A missing id means "no live price
 * available" -- the caller decides whether to fall back or hide the plan, and
 * must not assume zero.
 */
export const getLivePaddlePrices = async (
    priceIds: string[],
    options: { customerIp?: string | undefined } = {}
): Promise<Map<string, PaddleLivePrice>> => {
    const wanted = [...new Set(priceIds.filter(Boolean))].sort();
    if (wanted.length === 0) return new Map();

    // Country comes from the IP, so the IP is part of the cache identity. Cache
    // per requested id set too, otherwise a call for one plan would serve a
    // truncated map to a later call that wanted all of them.
    const cacheKey = `${options.customerIp ?? "default"}|${wanted.join(",")}`;
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
        return cached.prices;
    }

    const prices = await fetchPricesFromPaddle(wanted, options.customerIp);

    // Caching an empty result would pin the fallback in place for the whole TTL
    // even after Paddle recovers, so only a real answer is stored.
    if (prices.size > 0) {
        // Re-inserting moves the key to the end of Map's insertion order, so the
        // eviction below always drops the least recently refreshed entry.
        cache.delete(cacheKey);
        cache.set(cacheKey, { fetchedAt: Date.now(), prices });

        while (cache.size > MAX_CACHE_ENTRIES) {
            const oldest = cache.keys().next();
            if (oldest.done) break;
            cache.delete(oldest.value);
        }

        return prices;
    }

    // Paddle is unreachable. A stale price beats no price, so an expired entry
    // is served rather than dropping every plan back to its seeded amount.
    return cached?.prices ?? prices;
};

/**
 * Overlays a live Paddle price onto a stored one.
 *
 * Kept separate from the fetch so the fallback rule is testable on its own:
 * a plan with no live price keeps the amount it was seeded with rather than
 * disappearing from the paywall or showing zero.
 */
export const applyLivePrice = <T extends { priceMinor: number; currency: string }>(
    stored: T,
    live: PaddleLivePrice | undefined
): T & { priceFormatted: string | null; priceSource: "paddle" | "stored" } => {
    if (!live) {
        return { ...stored, priceFormatted: null, priceSource: "stored" };
    }

    return {
        ...stored,
        priceMinor: live.amountMinor,
        currency: live.currency,
        priceFormatted: live.formatted,
        priceSource: "paddle",
    };
};
