import { and, count, eq, gte, lt, sql } from "drizzle-orm";

import { db } from "../db/index.js";
import { aiTextScans } from "../db/food.schema.js";
import { users } from "../db/schema.js";
import { countUnlocks } from "./usage-credits.service.js";
import {
    CODE_CRAFT_BASE_URL,
    extractJson,
    parsedResultSchema,
    SCAN_NUTRIENT_COVERAGE_RULE,
    SCAN_NUTRIENT_JSON_FIELDS,
    SCAN_NUTRIENT_REQUEST,
    withDerivedTotals,
    type MealScanParsedResult,
} from "./meal-scan.service.js";

// Text-only nutrition estimation via Groq, for a typed description like
// "1 roti wheat" rather than a photo. Deliberately separate from
// meal-scan.service.ts: that module owns photo scanning. This has its own daily
// quota (freemium 2 / premium 10), counted in the ai_text_scans table so it is
// independent of the photo-scan budget.
//
// Groq is used here specifically because none of the models available on a
// typical Groq key accept image input (verified against the account's own
// /v1/models list), so it cannot serve meal-scan's photo path - but it works
// well, and cheaply, for plain text.
//
// Verified on this account against Groq's /models list: fast (~1.2s) and more
// accurate for nutrition JSON than llama-3.3-70b (120 vs 75 kcal for a roti),
// while staying cheap and returning strict JSON. Overridable via GROQ_TEXT_MODEL.
const DEFAULT_GROQ_TEXT_MODEL = "openai/gpt-oss-120b";
// Fallback text model on CodeCraft; CODE_CRAFT_TEXT_MODEL overrides it.
const DEFAULT_CODE_CRAFT_TEXT_MODEL = "gemini-3.7-flash";
const DEFAULT_TIMEOUT_MS = 20000;

// Daily caps, keyed by role. Freemium is deliberately low; premium/admin get more.
const DEFAULT_TEXT_SCAN_DAILY_LIMIT = 10;
const DEFAULT_TEXT_SCAN_FREEMIUM_DAILY_LIMIT = 2;

type UserRole = typeof users.$inferSelect["role"];

export class TextFoodScanProviderError extends Error {}

export class TextFoodScanLimitError extends Error {
    constructor(public readonly limit: number, public readonly resetAt: string) {
        super(`Daily text scan limit of ${limit} reached`);
    }
}

const PROMPT = [
    "You are a nutrition assistant. Analyse the food described by the user and estimate its nutrition.",
    "Identify each distinct food item, estimate a reasonable serving for what is described, and",
    SCAN_NUTRIENT_REQUEST,
    "Estimate addedSugar when it is not explicitly stated based on food type, ingredients, and preparation.",
    SCAN_NUTRIENT_COVERAGE_RULE,
    'Classify processingLevel as "whole", "processed", or "ultra_processed"; for example home-style dal is whole, packaged namkeen is ultra_processed.',
    "Set isFried to true when an item is deep-fried, shallow-fried, or cooked in visible oil.",
    "Respond with STRICT JSON only, no markdown, matching this shape:",
    `{"items":[{"name":string,"quantity":string,${SCAN_NUTRIENT_JSON_FIELDS},"processingLevel":"whole"|"processed"|"ultra_processed","isFried":boolean}],`,
    `"totals":{${SCAN_NUTRIENT_JSON_FIELDS},"processingLevel":"whole"|"processed"|"ultra_processed","isFried":boolean},"notes":string}`,
    "Numeric totals must be the sum of the items. totals.processingLevel should be the most processed level represented, and totals.isFried should be true if any item is fried.",
    'If the text describes no food, return a single item named "unknown" with zeroed macros and explain why in notes.',
].join(" ");

const getTimeoutMs = () => {
    const configured = Number(process.env.FOOD_TEXT_SCAN_AI_TIMEOUT_MS);
    return Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_TIMEOUT_MS;
};

const getConfiguredPositiveInt = (value: string | undefined, fallback: number) => {
    const configured = Number(value);
    return Number.isInteger(configured) && configured > 0 ? configured : fallback;
};

export const getTextScanBaseLimit = (role: UserRole) =>
    role === "freemium"
        ? getConfiguredPositiveInt(
            process.env.FOOD_TEXT_SCAN_FREEMIUM_DAILY_LIMIT,
            DEFAULT_TEXT_SCAN_FREEMIUM_DAILY_LIMIT
        )
        : getConfiguredPositiveInt(
            process.env.FOOD_TEXT_SCAN_DAILY_LIMIT,
            DEFAULT_TEXT_SCAN_DAILY_LIMIT
        );

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const getUsageWindow = () => {
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    return { start, end: new Date(start.getTime() + MS_PER_DAY) };
};

export type TextFoodScanUsage = {
    used: number;
    limit: number;
    remaining: number;
    resetAt: string;
};

type TextFoodScanProvider = "groq" | "codecraft";

export type TextFoodScanResult = {
    provider: TextFoodScanProvider;
    model: string;
    result: MealScanParsedResult;
    raw: unknown;
    usage: TextFoodScanUsage;
};

// Both providers speak OpenAI's chat-completions format; they differ only in
// endpoint, key and model.
const callChatCompletions = async (
    name: string,
    url: string,
    apiKeyValue: string | undefined,
    model: string,
    description: string
) => {
    const apiKey = apiKeyValue?.trim();
    if (!apiKey) {
        throw new TextFoodScanProviderError(`${name} is not configured`);
    }

    const send = () =>
        fetch(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
                model,
                temperature: 0.2,
                response_format: { type: "json_object" },
                messages: [
                    { role: "user", content: `${PROMPT}\n\nFood: ${description}` },
                ],
            }),
            signal: AbortSignal.timeout(getTimeoutMs()),
        });

    let response: Response;

    try {
        response = await send();
        // Same one-shot retry as meal-scan: gateways throw fast, transient 5xx
        // pages that the very next attempt usually gets past.
        if (response.status >= 500) {
            await response.body?.cancel().catch(() => undefined);
            await new Promise((resolve) => setTimeout(resolve, 400));
            response = await send();
        }
    } catch (error) {
        const timedOut = error instanceof Error
            && (error.name === "TimeoutError" || error.name === "AbortError");
        throw new TextFoodScanProviderError(
            timedOut ? `${name} did not respond in time` : `Could not reach ${name}`
        );
    }

    const raw = await response.json().catch(() => null);
    if (!response.ok) {
        const detail = (raw as any)?.error?.message ?? JSON.stringify(raw)?.slice(0, 300);
        throw new TextFoodScanProviderError(`${name} request failed (${response.status}): ${detail}`);
    }

    const text = (raw as any)?.choices?.[0]?.message?.content?.trim();
    if (!text) {
        throw new TextFoodScanProviderError(`${name} returned an empty response`);
    }

    return {
        model,
        result: withDerivedTotals(parsedResultSchema.parse(extractJson(text))),
        raw,
    };
};

// Groq stays primary for text (fast and cheap for this); CodeCraft is the
// fallback so a Groq outage no longer fails every text log. Only providers
// with a key are tried, in this order.
const TEXT_PROVIDERS: Array<{
    provider: TextFoodScanProvider;
    call: (description: string) => ReturnType<typeof callChatCompletions>;
    configured: () => boolean;
}> = [
    {
        provider: "groq",
        configured: () => Boolean(process.env.GROQ_API_KEY?.trim()),
        call: (description) =>
            callChatCompletions(
                "Groq",
                "https://api.groq.com/openai/v1/chat/completions",
                process.env.GROQ_API_KEY,
                process.env.GROQ_TEXT_MODEL?.trim() || DEFAULT_GROQ_TEXT_MODEL,
                description
            ),
    },
    {
        provider: "codecraft",
        configured: () => Boolean(process.env.CODE_CRAFT_API_KEY?.trim()),
        call: (description) =>
            callChatCompletions(
                "CodeCraft",
                `${CODE_CRAFT_BASE_URL}/chat/completions`,
                process.env.CODE_CRAFT_API_KEY,
                process.env.CODE_CRAFT_TEXT_MODEL?.trim() ||
                    process.env.CODE_CRAFT_MODEL?.trim() ||
                    DEFAULT_CODE_CRAFT_TEXT_MODEL,
                description
            ),
    },
];

const callTextProviders = async (description: string) => {
    const providers = TEXT_PROVIDERS.filter((entry) => entry.configured());
    if (providers.length === 0) {
        throw new TextFoodScanProviderError("No AI provider is configured for text food logging");
    }

    let lastError: unknown = null;
    for (const entry of providers) {
        try {
            return { provider: entry.provider, ...(await entry.call(description)) };
        } catch (error) {
            lastError = error;
            console.warn(`Text food scan via ${entry.provider} failed`, error instanceof Error ? error.message : error);
        }
    }
    throw lastError instanceof Error
        ? lastError
        : new TextFoodScanProviderError("Text food scan failed");
};

export const getTextScanUsage = async (userId: string): Promise<TextFoodScanUsage> => {
    const [user] = await db
        .select({ role: users.role })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
    const window = getUsageWindow();
    const dayKey = window.start.toISOString().slice(0, 10);
    // Extra uses bought with coins are part of today's allowance.
    const limit =
        getTextScanBaseLimit(user?.role ?? "freemium") +
        (await countUnlocks(db, userId, "text_scan", dayKey));
    const [row] = await db
        .select({ value: count() })
        .from(aiTextScans)
        .where(and(
            eq(aiTextScans.userId, userId),
            gte(aiTextScans.createdAt, window.start),
            lt(aiTextScans.createdAt, window.end)
        ));
    const used = Number(row?.value ?? 0);

    return {
        used,
        limit,
        remaining: Math.max(0, limit - used),
        resetAt: window.end.toISOString(),
    };
};

export const scanFoodDescription = async (
    userId: string,
    description: string
): Promise<TextFoodScanResult> => {
    const window = getUsageWindow();
    const dayKey = window.start.toISOString().slice(0, 10);

    // Reserve a slot before the (paid) Groq call so concurrent requests cannot
    // both slip past the cap. The advisory lock serialises the count+insert per
    // user per day; the reserved row is released below if the Groq call fails.
    const { reservationId, usage } = await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`text-scan:${userId}:${dayKey}`}, 0))`);

        const [user] = await tx
            .select({ role: users.role })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);
        // Counted inside the same transaction as the usage below, so two
        // concurrent requests cannot both spend the same single unlock.
        const limit =
            getTextScanBaseLimit(user?.role ?? "freemium") +
            (await countUnlocks(tx, userId, "text_scan", dayKey));

        const [row] = await tx
            .select({ value: count() })
            .from(aiTextScans)
            .where(and(
                eq(aiTextScans.userId, userId),
                gte(aiTextScans.createdAt, window.start),
                lt(aiTextScans.createdAt, window.end)
            ));
        const used = Number(row?.value ?? 0);
        if (used >= limit) {
            throw new TextFoodScanLimitError(limit, window.end.toISOString());
        }

        const [reservation] = await tx
            .insert(aiTextScans)
            .values({ userId })
            .returning({ id: aiTextScans.id });

        if (!reservation) {
            throw new Error("Could not reserve a text scan slot");
        }

        return {
            reservationId: reservation.id,
            usage: {
                used: used + 1,
                limit,
                remaining: Math.max(0, limit - (used + 1)),
                resetAt: window.end.toISOString(),
            },
        };
    });

    try {
        const { provider, model, result, raw } = await callTextProviders(description);
        return { provider, model, result, raw, usage };
    } catch (error) {
        // The scan did not happen, so it should not consume the user's quota.
        await db
            .delete(aiTextScans)
            .where(eq(aiTextScans.id, reservationId))
            .catch(() => undefined);
        throw error;
    }
};
