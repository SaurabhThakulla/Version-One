import { and, count, eq, gte, lt, sql } from "drizzle-orm";

import { db } from "../db/index.js";
import { aiTextScans } from "../db/food.schema.js";
import { users } from "../db/schema.js";
import { logWarning } from "../utils/logger.js";
import { countUnlocks } from "./usage-credits.service.js";
import { askBedrock, isBedrockConfigured } from "./bedrock.service.js";
import {
    parsedResultSchema,
    SCAN_NUTRIENT_COVERAGE_RULE,
    SCAN_NUTRIENT_REQUEST,
    withDerivedTotals,
    type MealScanParsedResult,
} from "./meal-scan.service.js";

// Text-only nutrition estimation, for a typed description like
// "1 roti wheat" rather than a photo. Deliberately separate from
// meal-scan.service.ts: that module owns photo scanning. This has its own daily
// quota (freemium 2 / premium 10), counted in the ai_text_scans table so it is
// independent of the photo-scan budget.
//
// gpt-oss-20b on Bedrock answered 24 of 24 test descriptions with valid JSON in
// under 4s, and was closer than gpt-oss-120b on a roti and on boiled eggs. No
// response_format: Bedrock's JSON modes make it emit a doubled opening brace.
const TEXT_SCAN_MODEL = "openai.gpt-oss-20b-1:0";
const DEFAULT_TIMEOUT_MS = 20000;

// Daily caps, keyed by role. Freemium is deliberately low; premium/admin get more.
const DEFAULT_TEXT_SCAN_DAILY_LIMIT = 30;
const DEFAULT_TEXT_SCAN_FREEMIUM_DAILY_LIMIT = 10;

type UserRole = typeof users.$inferSelect["role"];

export class TextFoodScanProviderError extends Error {}

export class TextFoodScanLimitError extends Error {
    constructor(public readonly limit: number, public readonly resetAt: string) {
        super(`Daily text scan limit of ${limit} reached`);
    }
}

// The model repeats every label for every food, so it writes short ones and the
// server expands them: 28% fewer output tokens, same accuracy over 54 test logs.
const NUTRIENT_LABELS = {
    kcal: "calories",
    protein: "protein",
    carbs: "carbs",
    fat: "fat",
    fiber: "fiber",
    sodium: "sodium",
    sugar: "addedSugar",
    sat: "saturatedFat",
    trans: "transFat",
    chol: "cholesterol",
    potassium: "potassium",
    calcium: "calcium",
    iron: "iron",
    vitA: "vitaminA",
    vitC: "vitaminC",
    vitD: "vitaminD",
    b12: "vitaminB12",
};
const LABELS: Record<string, string> = {
    ...NUTRIENT_LABELS,
    level: "processingLevel",
    fried: "isFried",
};

export const expandLabels = (json: unknown): unknown => {
    if (Array.isArray(json)) return json.map(expandLabels);
    if (json === null || typeof json !== "object") return json;
    return Object.fromEntries(
        Object.entries(json).map(([key, value]) => [LABELS[key] ?? key, expandLabels(value)])
    );
};

const PROMPT = [
    "You are a nutrition assistant. Analyse the food described by the user and estimate its nutrition.",
    "Identify each distinct food item, estimate a reasonable serving for what is described, and",
    SCAN_NUTRIENT_REQUEST,
    "Estimate addedSugar when it is not explicitly stated based on food type, ingredients, and preparation.",
    SCAN_NUTRIENT_COVERAGE_RULE,
    'Classify level as "whole", "processed", or "ultra_processed"; for example home-style dal is whole, packaged namkeen is ultra_processed.',
    "Set fried to true when an item is deep-fried, shallow-fried, or cooked in visible oil.",
    "Respond with STRICT JSON only, no markdown, matching this shape:",
    `{"items":[{"name":string,"quantity":string,${Object.keys(NUTRIENT_LABELS).map((label) => `"${label}":number`).join(",")},"level":"whole"|"processed"|"ultra_processed","fried":boolean}],`,
    // The server sums the totals itself, but without these four the model
    // miscounted quantities: 3 eggs once came back as 465 kcal.
    '"totals":{"kcal":number,"protein":number,"carbs":number,"fat":number}}',
    'If the text describes no food, return a single item named "unknown" with zeroed macros.',
    "In the JSON, kcal is calories, sugar is addedSugar, sat is saturatedFat, trans is transFat, chol is cholesterol, vitA, vitC, vitD and b12 are the vitamins.",
    "Item values are for the whole quantity, not one piece. Totals must be the sum of the items.",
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

export type TextFoodScanResult = {
    provider: "bedrock";
    model: string;
    result: MealScanParsedResult;
    raw: unknown;
    usage: TextFoodScanUsage;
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
    if (!isBedrockConfigured()) {
        throw new TextFoodScanProviderError("Bedrock is not configured");
    }

    const window = getUsageWindow();
    const dayKey = window.start.toISOString().slice(0, 10);

    // Reserve a slot before the (paid) AI call so concurrent requests cannot
    // both slip past the cap. The advisory lock serialises the count+insert per
    // user per day; the reserved row is released below if the AI call fails.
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
        const { result, raw } = await askBedrock(
            {
                model: TEXT_SCAN_MODEL,
                content: `${PROMPT}\n\nFood: ${description}`,
                reasoning_effort: "low",
            },
            Date.now() + getTimeoutMs(),
            (json) => withDerivedTotals(parsedResultSchema.parse(expandLabels(json)))
        );
        return { provider: "bedrock", model: TEXT_SCAN_MODEL, result, raw, usage };
    } catch (error) {
        logWarning("Text food scan failed", error);
        // The scan did not happen, so it should not consume the user's quota.
        await db
            .delete(aiTextScans)
            .where(eq(aiTextScans.id, reservationId))
            .catch(() => undefined);
        throw new TextFoodScanProviderError(
            `Text food scan failed: ${error instanceof Error ? error.message : error}`
        );
    }
};
