import { randomUUID } from "node:crypto";

import { ShopServiceError } from "./shop.service.js";

export type CoinPack = {
    id: string;
    title: string;
    priceMinor: number;
    currency: string;
    coins: number;
    equivalentAds: number;
    paddlePriceId: string;
};

export type CoinPackCheckoutInput = {
    idempotencyKey: string;
    successUrl?: string;
    cancelUrl?: string;
};

const PADDLE_ENV = process.env.PADDLE_ENV === "live" ? "live" : "sandbox";
const PADDLE_API_BASE =
    PADDLE_ENV === "live" ? "https://api.paddle.com" : "https://sandbox-api.paddle.com";

const DEFAULT_DASHBOARD_ORIGIN =
    process.env.DASHBOARD_ORIGIN?.trim() ||
    process.env.FRONTEND_URL?.trim() ||
    "http://localhost:5173";

const DEFAULT_SUCCESS_URL =
    process.env.PADDLE_SUCCESS_URL?.trim() ||
    `${DEFAULT_DASHBOARD_ORIGIN}/payment/success`;

const DEFAULT_CANCEL_URL =
    process.env.PADDLE_CANCEL_URL?.trim() ||
    `${DEFAULT_DASHBOARD_ORIGIN}/payment/cancelled`;

const COIN_PACKS: CoinPack[] = [
    {
        id: "coins_100",
        title: "Starter Pack",
        priceMinor: 99,
        currency: "USD",
        coins: 100,
        equivalentAds: 10,
        paddlePriceId: process.env.PADDLE_PRICE_COINS_100?.trim() || "",
    },
    {
        id: "coins_600",
        title: "Boost Pack",
        priceMinor: 499,
        currency: "USD",
        coins: 600,
        equivalentAds: 60,
        paddlePriceId: process.env.PADDLE_PRICE_COINS_600?.trim() || "",
    },
    {
        id: "coins_1300",
        title: "Creator Pack",
        priceMinor: 999,
        currency: "USD",
        coins: 1300,
        equivalentAds: 130,
        paddlePriceId: process.env.PADDLE_PRICE_COINS_1300?.trim() || "",
    },
    {
        id: "coins_4500",
        title: "Power Pack",
        priceMinor: 2999,
        currency: "USD",
        coins: 4500,
        equivalentAds: 450,
        paddlePriceId: process.env.PADDLE_PRICE_COINS_4500?.trim() || "",
    },
];

function appendQueryParams(url: string, params: URLSearchParams) {
    const separator = url.includes("?") ? "&" : "?";
    return `${url}${separator}${params.toString()}`;
}

function getAllowedReturnOrigins() {
    const configured = process.env.PADDLE_ALLOWED_RETURN_ORIGINS?.split(",")
        .map((origin) => origin.trim())
        .filter(Boolean);

    if (configured?.length) {
        return configured;
    }

    try {
        return [new URL(DEFAULT_DASHBOARD_ORIGIN).origin];
    } catch {
        return [];
    }
}

function resolveReturnUrl(inputUrl: string | undefined, fallbackUrl: string) {
    const rawUrl = (inputUrl?.trim() || fallbackUrl).trim();
    let parsedUrl: URL;

    try {
        parsedUrl = new URL(rawUrl);
    } catch {
        throw new ShopServiceError("Invalid checkout return URL", 400);
    }

    const allowedOrigins = getAllowedReturnOrigins();
    if (!allowedOrigins.includes(parsedUrl.origin)) {
        throw new ShopServiceError("Checkout return URL origin is not allowed", 400);
    }

    return parsedUrl.toString();
}

function getCoinPack(coinPackId: string) {
    const pack = COIN_PACKS.find((item) => item.id === coinPackId);
    if (!pack) {
        throw new ShopServiceError("Unknown coin pack", 404);
    }

    return pack;
}

export function listCoinPacks() {
    return COIN_PACKS.map(({ paddlePriceId: _paddlePriceId, ...pack }) => pack);
}

export async function createCoinPackCheckout(
    userId: string,
    coinPackId: string,
    input: CoinPackCheckoutInput
) {
    if (process.env.PAYMENT_CHECKOUT_ENABLED !== "true") {
        throw new ShopServiceError("Payment checkout is not available yet", 503);
    }

    const pack = getCoinPack(coinPackId);
    const successUrl = resolveReturnUrl(input.successUrl, DEFAULT_SUCCESS_URL);
    const cancelUrl = resolveReturnUrl(input.cancelUrl, DEFAULT_CANCEL_URL);

    if (process.env.PADDLE_DEMO_MODE === "true") {
        const params = new URLSearchParams({
            pack: pack.id,
            coins: String(pack.coins),
            amount: String(pack.priceMinor),
            mode: "demo",
        });

        return {
            success: true,
            mode: "demo" as const,
            transactionId: `demo_${randomUUID()}`,
            checkoutUrl: appendQueryParams(successUrl, params),
            coinPack: listCoinPacks().find((item) => item.id === pack.id),
        };
    }

    const paddleApiKey = process.env.PADDLE_API_KEY?.trim();
    if (!paddleApiKey) {
        throw new ShopServiceError("Paddle API key is not configured", 503);
    }

    if (!pack.paddlePriceId) {
        throw new ShopServiceError("Paddle price ID is not configured for this coin pack", 503);
    }

    const paddleResponse = await fetch(`${PADDLE_API_BASE}/transactions`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${paddleApiKey}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            items: [{ price_id: pack.paddlePriceId, quantity: 1 }],
            custom_data: {
                userId,
                coinPackId: pack.id,
                coins: pack.coins,
                idempotencyKey: input.idempotencyKey,
            },
            checkout: {
                url: successUrl,
            },
            collection_mode: "automatic",
        }),
    });

    const paddlePayload = await paddleResponse.json().catch(() => null) as {
        data?: { id?: string; checkout?: { url?: string } };
        error?: { detail?: string };
    } | null;

    if (!paddleResponse.ok) {
        throw new ShopServiceError(
            paddlePayload?.error?.detail || "Paddle transaction creation failed",
            502
        );
    }

    return {
        success: true,
        mode: PADDLE_ENV,
        transactionId: paddlePayload?.data?.id,
        checkoutUrl: paddlePayload?.data?.checkout?.url || cancelUrl,
        coinPack: listCoinPacks().find((item) => item.id === pack.id),
    };
}
