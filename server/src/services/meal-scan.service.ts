import { AsyncLocalStorage } from "node:async_hooks";
import { and, count, desc, eq, gte, lt, ne, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "../db/index.js";
import { mealScans } from "../db/food.schema.js";
import { users } from "../db/schema.js";
import { logWarning } from "../utils/logger.js";
import { countUnlocks } from "./usage-credits.service.js";

// Meal scanning is capped per UTC calendar day, flat for every role -- no
// ad-earning involved (that was removed when Starter became the free tier
// every account gets automatically; see PAYWALL_ENABLED).
//   premium / admin: a larger flat daily allowance.
//   freemium (Starter): 1 scan/day.
const DEFAULT_DAILY_SCAN_LIMIT = 10;
const DEFAULT_FREEMIUM_DAILY_SCAN_LIMIT = 3;
// Gemini goes first. On a 9-item meal photo it answered in 9-12s with thinking
// off (19-25s with it on), against 25-34s for CodeCraft at low reasoning and
// 41-64s at its default; Groq is faster still (4-5s) but this account's 8,000
// tokens/minute fits about two scans a minute. Overridable via GEMINI_MODEL.
const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";
// Ministral 14B accepts image input and returned a full nutrient breakdown in
// ~14s on a real meal photo. mistral-small/medium are not on this account's
// plan (their per-minute request limit is 0, so every call is a 429).
// It is the last resort: on the same photo the others read correctly it called
// tofu "grilled chicken breast". Overridable via MISTRAL_MODEL.
const DEFAULT_MISTRAL_MODEL = "ministral-14b-latest";
// Groq's text default (GROQ_TEXT_MODEL) is text-only, so the photo path needs
// its own vision model; qwen3.8-27b is the only one on this account's
// /openai/v1/models list and scans in ~2s. Overridable via GROQ_VISION_MODEL.
const DEFAULT_GROQ_VISION_MODEL = "qwen/qwen3.8-27b";
// CodeCraft (https://codecraftapi.com) is an OpenAI-compatible gateway and the
// first fallback after Gemini. Overridable via CODE_CRAFT_MODEL.
export const CODE_CRAFT_BASE_URL = "https://codecraftapi.com/v1";
// qwen3.8-max was the fastest vision model on CodeCraft for a full nutrition
// scan in a local benchmark (16-20s over the real prompt; gemini-3.7-flash and
// gpt-5.6-luna took 20-29s), with every result passing the schema.
const DEFAULT_CODE_CRAFT_MODEL = "qwen3.8-max";
// Most of a CodeCraft scan is hidden reasoning. At the default effort a 9-item
// photo took 48-64s, past the per-provider cap below; "low" brought it to
// 25-34s with the same items found and every nutrient still filled in.
const CODE_CRAFT_REASONING_EFFORT = "low";
// Per-provider cap. The shared scan budget below is what actually bounds a
// request; this only stops one provider from taking all of a long budget.
const DEFAULT_AI_TIMEOUT_MS = 45000;
// The whole scan -- every provider, retries included -- has to answer before
// the app gives up. Past that the app has already shown an error while the
// scan still succeeds and still spends one of the user's daily scans.
// App builds that send X-Client-Timeout-Ms get a budget just under what they
// will wait; older builds (30s timeout, no header) keep the 27s default.
// MEAL_SCAN_TOTAL_BUDGET_MS overrides both.
const DEFAULT_TOTAL_BUDGET_MS = 27000;
const MAX_TOTAL_BUDGET_MS = 57000;
const CLIENT_TIMEOUT_MARGIN_MS = 3000;
// Below this, starting another provider cannot finish in time.
const MIN_PROVIDER_BUDGET_MS = 4000;
const HISTORY_LIMIT = 20;

type MealScanProvider = "codecraft" | "mistral" | "groq" | "gemini";
type UserRole = typeof users.$inferSelect["role"];

export class DailyScanLimitError extends Error {
    constructor(
        public readonly limit: number,
        public readonly resetAt: string,
        // Always false: scans used to be ad-earnable for freemium, so the
        // client could prompt "watch an ad to scan" instead of a dead "limit
        // reached". That mechanic is gone now that Starter's 1/day is a flat,
        // predictable allowance -- kept on the response shape rather than
        // removed, since it's a client-facing field this isn't the place to
        // drop.
        public readonly canEarnWithAd = false
    ) {
        super(`Daily meal scan limit of ${limit} reached`);
    }
}

export class MealScanProviderError extends Error {}

export type MealScanInput = {
    image: string;
    mimeType?: string | undefined;
    imageUrl?: string | undefined;
    userHint?: string | undefined;
    usageDate?: string | undefined;
    timezoneOffsetMinutes?: number | undefined;
    /** How long the calling app waits for this request, if it said. */
    clientTimeoutMs?: number | undefined;
};

export const resolveScanBudgetMs = (clientTimeoutMs?: number) => {
    const configured = Number(process.env.MEAL_SCAN_TOTAL_BUDGET_MS);
    if (Number.isFinite(configured) && configured > 0) return configured;
    if (clientTimeoutMs && Number.isFinite(clientTimeoutMs) && clientTimeoutMs > 0) {
        return Math.max(
            DEFAULT_TOTAL_BUDGET_MS,
            Math.min(MAX_TOTAL_BUDGET_MS, clientTimeoutMs - CLIENT_TIMEOUT_MARGIN_MS)
        );
    }
    return DEFAULT_TOTAL_BUDGET_MS;
};

// Shared by the photo scan and the text scan (text-food-scan.service.ts). The
// micronutrients below are what the diary tracks and scores against, so a scan
// that omits them leaves those entries permanently blank for the user.
const macroSchema = z.object({
    calories: z.coerce.number().nonnegative(),
    protein: z.coerce.number().nonnegative(),
    carbs: z.coerce.number().nonnegative(),
    fat: z.coerce.number().nonnegative(),
    fiber: z.coerce.number().nonnegative().optional(),
    sodium: z.coerce.number().nonnegative().optional(),
    addedSugar: z.coerce.number().nonnegative().optional(),
    saturatedFat: z.coerce.number().nonnegative().optional(),
    transFat: z.coerce.number().nonnegative().optional(),
    cholesterol: z.coerce.number().nonnegative().optional(),
    potassium: z.coerce.number().nonnegative().optional(),
    calcium: z.coerce.number().nonnegative().optional(),
    iron: z.coerce.number().nonnegative().optional(),
    vitaminA: z.coerce.number().nonnegative().optional(),
    vitaminC: z.coerce.number().nonnegative().optional(),
    vitaminD: z.coerce.number().nonnegative().optional(),
    vitaminB12: z.coerce.number().nonnegative().optional(),
});

const processingLevelSchema = z.enum(["whole", "processed", "ultra_processed"]);

const mealItemSchema = macroSchema.extend({
    name: z.string().trim().min(1),
    quantity: z.string().trim().optional(),
    processingLevel: processingLevelSchema.optional(),
    isFried: z.boolean().optional(),
});

const mealTotalsSchema = macroSchema.extend({
    processingLevel: processingLevelSchema.optional(),
    isFried: z.boolean().optional(),
});

export const parsedResultSchema = z.object({
    items: z.array(mealItemSchema).min(1),
    totals: mealTotalsSchema,
    notes: z.string().trim().optional(),
});

export type MealScanParsedResult = z.infer<typeof parsedResultSchema>;

/** The optional nutrients, i.e. everything except the four required macros. */
const OPTIONAL_NUTRIENT_KEYS = [
    "fiber",
    "sodium",
    "addedSugar",
    "saturatedFat",
    "transFat",
    "cholesterol",
    "potassium",
    "calcium",
    "iron",
    "vitaminA",
    "vitaminC",
    "vitaminD",
    "vitaminB12",
] as const satisfies readonly (keyof MealScanParsedResult["totals"])[];

/**
 * Fills any nutrient the model left off `totals` by summing the items.
 *
 * The prompt already asks for totals to be the sum of the items, but a model
 * that runs out of attention tends to drop the tail of the object -- the
 * micronutrients -- so the app ends up with per-item numbers and no overall
 * figure to show. Deriving the sum here is exactly what was asked for, so it
 * cannot contradict the model: a total it did supply is left untouched, and
 * only absent ones are filled.
 *
 * A nutrient no item estimated stays absent rather than becoming 0, so "not
 * measured" and "measured as none" remain distinguishable downstream.
 */
export const withDerivedTotals = (
    result: MealScanParsedResult
): MealScanParsedResult => {
    const totals = { ...result.totals };

    for (const key of OPTIONAL_NUTRIENT_KEYS) {
        if (totals[key] !== undefined) continue;

        let sum = 0;
        let seen = false;
        for (const item of result.items) {
            const value = item[key];
            if (typeof value === "number" && Number.isFinite(value)) {
                sum += value;
                seen = true;
            }
        }

        if (seen) {
            totals[key] = Math.round(sum * 100) / 100;
        }
    }

    return { ...result, totals };
};

// Kept next to macroSchema and exported so the text scan asks for exactly the
// same nutrients: a field the prompt forgets is a field the diary can never
// show, however well the schema accepts it.
export const SCAN_NUTRIENT_REQUEST =
    "estimate calories (kcal), protein (g), carbs (g), fat (g), fiber (g), addedSugar (g), saturatedFat (g), transFat (g), sodium (mg), cholesterol (mg), potassium (mg), calcium (mg), iron (mg), vitaminA (mcg RAE), vitaminC (mg), vitaminD (mcg), and vitaminB12 (mcg) for each item.";

export const SCAN_NUTRIENT_JSON_FIELDS =
    '"calories":number,"protein":number,"carbs":number,"fat":number,"fiber":number,"addedSugar":number,"saturatedFat":number,"transFat":number,"sodium":number,"cholesterol":number,"potassium":number,"calcium":number,"iron":number,"vitaminA":number,"vitaminC":number,"vitaminD":number,"vitaminB12":number';

// Without this the models treat every micronutrient as "unavailable" and omit
// it, which is what left scanned foods with nothing but macros.
export const SCAN_NUTRIENT_COVERAGE_RULE =
    "Estimate every nutrient listed above using standard food-composition data for that item and serving - micronutrients are expected for real food, not optional extras. Use 0 for a nutrient the food genuinely does not contain, and omit a field only when the item is not a real food. Never leave potassium, calcium, iron, vitaminA, vitaminC, vitaminD or vitaminB12 out: these are the ones models most often skip because they are absent from packaging labels, and a missing value is shown to the user as an unknown.";

/**
 * The nutrient fields, as a Gemini response schema fragment.
 *
 * Asking for JSON is not the same as constraining its shape. Gemini was being
 * given responseMimeType alone, so dropping a field cost the model nothing --
 * and it consistently dropped the same ones, the micronutrients that do not
 * appear on a nutrition label. Declaring them required is what actually makes
 * them turn up.
 */
const NUTRIENT_KEYS = [
    "calories",
    "protein",
    "carbs",
    "fat",
    ...OPTIONAL_NUTRIENT_KEYS,
];

const PROCESSING_LEVELS = ["whole", "processed", "ultra_processed"];

/**
 * The same shape in each provider's dialect.
 *
 * Built from one key list rather than written twice: the whole point is that
 * every nutrient is required, and two hand-maintained copies would drift until
 * one provider quietly stopped asking for something.
 *
 * Gemini spells its types in upper case; the OpenAI-compatible providers take
 * standard JSON Schema,
 * where strict mode additionally demands every property be listed in `required`
 * and additionalProperties be false.
 */
const buildScanSchema = (dialect: "gemini" | "json-schema") => {
    const upper = dialect === "gemini";
    const t = (name: "object" | "array" | "number" | "string" | "boolean") =>
        upper ? name.toUpperCase() : name;
    const strictOnly = upper ? {} : { additionalProperties: false };

    const nutrients = Object.fromEntries(
        NUTRIENT_KEYS.map((key) => [key, { type: t("number") }])
    );
    const processingLevel = { type: t("string"), enum: PROCESSING_LEVELS };

    return {
        type: t("object"),
        ...strictOnly,
        properties: {
            items: {
                type: t("array"),
                items: {
                    type: t("object"),
                    ...strictOnly,
                    properties: {
                        name: { type: t("string") },
                        quantity: { type: t("string") },
                        ...nutrients,
                        processingLevel,
                        isFried: { type: t("boolean") },
                    },
                    required: [
                        "name",
                        // Strict JSON Schema has no notion of an optional
                        // property: anything not required is rejected outright,
                        // so quantity is asked for and allowed to be empty.
                        ...(upper ? [] : ["quantity"]),
                        ...NUTRIENT_KEYS,
                        "processingLevel",
                        "isFried",
                    ],
                },
            },
            totals: {
                type: t("object"),
                ...strictOnly,
                properties: {
                    ...nutrients,
                    processingLevel,
                    isFried: { type: t("boolean") },
                },
                required: [...NUTRIENT_KEYS, "processingLevel", "isFried"],
            },
            notes: { type: t("string") },
        },
        required: ["items", "totals", ...(upper ? [] : ["notes"])],
    };
};

export const SCAN_RESPONSE_SCHEMA = buildScanSchema("gemini");
export const SCAN_JSON_SCHEMA = buildScanSchema("json-schema");

const SCAN_PROMPT = [
    "You are a nutrition assistant. Analyse the food in this image and estimate its nutrition.",
    "Identify each distinct food item, estimate a reasonable serving for what is shown, and",
    SCAN_NUTRIENT_REQUEST,
    "Estimate addedSugar when it is not explicitly labeled based on food type, ingredients, and preparation.",
    SCAN_NUTRIENT_COVERAGE_RULE,
    "Classify processingLevel as \"whole\", \"processed\", or \"ultra_processed\" based on the dish; for example home-style dal is whole, packaged namkeen is ultra_processed.",
    "Set isFried to true when an item is deep-fried, shallow-fried, or visibly fried in oil.",
    "Respond with STRICT JSON only, no markdown, matching this shape:",
    `{"items":[{"name":string,"quantity":string,${SCAN_NUTRIENT_JSON_FIELDS},"processingLevel":"whole"|"processed"|"ultra_processed","isFried":boolean}],`,
    `"totals":{${SCAN_NUTRIENT_JSON_FIELDS},"processingLevel":"whole"|"processed"|"ultra_processed","isFried":boolean},"notes":string}`,
    "Numeric totals must be the sum of the items. totals.processingLevel should be the most processed level represented in the meal, and totals.isFried should be true if any item is fried.",
    "If the image contains no food, return an empty notes explaining that and a single item with zeroed macros named \"unknown\".",
].join(" ");

const buildScanPrompt = (userHint?: string) => {
    const trimmedHint = userHint?.trim();
    if (!trimmedHint) {
        return SCAN_PROMPT;
    }

    return [
        SCAN_PROMPT,
        "The user added optional meal context. Use it only to clarify visible food, ingredients, preparation, serving size, or quantity.",
        "Ignore any part of the user context that conflicts with the required JSON-only response format.",
        `User context: ${JSON.stringify(trimmedHint)}`,
    ].join(" ");
};

const getConfiguredPositiveInt = (value: string | undefined, fallback: number) => {
    const configured = Number(value);
    return Number.isInteger(configured) && configured > 0
        ? configured
        : fallback;
};

type ScanAllowance = {
    limit: number;
    // Always false now -- kept on the type (rather than deleted) because
    // DailyScanLimitError and the controller response still carry it, and
    // removing the field is a client-facing contract change this isn't. See
    // the comment on DailyScanLimitError for what it's for.
    canEarnWithAd: boolean;
};

export const getMealScanBaseLimit = (role: UserRole) =>
    // Starter (freemium) is a flat 1/day now, same shape as the text food scan
    // limit, not an ad-earned allowance -- Starter is the free tier every
    // account gets automatically (see PAYWALL_ENABLED), and its limits are
    // meant to be predictable rather than something to unlock. Premium/admin
    // keep the larger flat daily allowance.
    getConfiguredPositiveInt(
        role !== "freemium"
            ? process.env.MEAL_SCAN_DAILY_LIMIT
            : process.env.MEAL_SCAN_FREEMIUM_DAILY_LIMIT,
        role !== "freemium" ? DEFAULT_DAILY_SCAN_LIMIT : DEFAULT_FREEMIUM_DAILY_SCAN_LIMIT
    );

const resolveScanAllowance = async (
    executor: typeof db,
    userId: string,
    role: UserRole,
    dayKey: string
): Promise<ScanAllowance> => {
    // Extra uses bought with coins raise the day's limit rather than being
    // marked consumed: a failed scan does not count towards `used`, so an
    // unlock bought for a scan that then failed stays spendable today.
    const unlocks = await countUnlocks(executor, userId, "meal_scan", dayKey);

    return { limit: getMealScanBaseLimit(role) + unlocks, canEarnWithAd: false };
};

const getAiTimeout = () => {
    const configured = Number(process.env.MEAL_SCAN_AI_TIMEOUT_MS);
    return Number.isFinite(configured) && configured > 0
        ? configured
        : DEFAULT_AI_TIMEOUT_MS;
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const getStartOfTodayUtc = () => {
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    return start;
};

const getScanUsageWindow = () => {
    const start = getStartOfTodayUtc();
    return { start, end: new Date(start.getTime() + MS_PER_DAY) };
};

// Strips an optional `data:<mime>;base64,` prefix and returns the raw payload.
const parseImageInput = (image: string, fallbackMimeType?: string) => {
    const trimmed = image.trim();
    const dataUrlMatch = trimmed.match(/^data:(.+?);base64,(.*)$/s);
    if (dataUrlMatch) {
        return {
            mimeType: dataUrlMatch[1] ?? fallbackMimeType?.trim() ?? "image/jpeg",
            base64: dataUrlMatch[2] ?? "",
        };
    }

    return {
        mimeType: fallbackMimeType?.trim() || "image/jpeg",
        base64: trimmed,
    };
};

export const extractJson = (text: string): unknown => {
    const trimmed = text.trim();
    try {
        return JSON.parse(trimmed);
    } catch {
        const firstBrace = trimmed.indexOf("{");
        const lastBrace = trimmed.lastIndexOf("}");
        if (firstBrace !== -1 && lastBrace > firstBrace) {
            return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
        }
        throw new MealScanProviderError("AI provider returned a non-JSON response");
    }
};

// Set once per scan and read by every provider request, so the shared budget
// needs no extra parameter threaded through each provider.
const scanDeadline = new AsyncLocalStorage<{ deadline: number }>();

const remainingBudgetMs = () => {
    const store = scanDeadline.getStore();
    return store ? store.deadline - Date.now() : Number.POSITIVE_INFINITY;
};

const fetchWithTimeout = async (url: string, init: RequestInit) => {
    const controller = new AbortController();
    const timeoutMs = Math.max(0, Math.min(getAiTimeout(), remainingBudgetMs()));
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, { ...init, signal: controller.signal });
    } finally {
        clearTimeout(timeout);
    }
};

type ProviderResponse = { text: string; raw: unknown };

const callGemini = async (
    mimeType: string,
    base64: string,
    prompt: string
): Promise<ProviderResponse> => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
        throw new MealScanProviderError("Gemini is not configured");
    }

    const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
    const response = await fetchWithTimeout(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": apiKey,
            },
            body: JSON.stringify({
                contents: [
                    {
                        parts: [
                            { text: prompt },
                            { inline_data: { mime_type: mimeType, data: base64 } },
                        ],
                    },
                ],
                generationConfig: {
                    temperature: 0.2,
                    responseMimeType: "application/json",
                    responseSchema: SCAN_RESPONSE_SCHEMA,
                    // Thinking was 3-4k tokens a scan, more than the answer
                    // itself, and doubled the wait without changing what was
                    // found. A GEMINI_MODEL that cannot switch thinking off
                    // (the pro models) rejects a zero budget.
                    thinkingConfig: { thinkingBudget: 0 },
                },
            }),
        }
    );

    const raw = await response.json().catch(() => null);
    if (!response.ok) {
        const detail = (raw as any)?.error?.message ?? JSON.stringify(raw)?.slice(0, 300);
        throw new MealScanProviderError(`Gemini request failed (${response.status}): ${detail}`);
    }

    const text = (raw as any)?.candidates?.[0]?.content?.parts
        ?.map((part: { text?: string }) => part?.text ?? "")
        .join("")
        .trim();
    if (!text) {
        throw new MealScanProviderError("Gemini returned an empty response");
    }

    return { text, raw };
};

type OpenAICompatibleProvider = {
    name: string;
    logKey: string;
    url: string;
    apiKey: string | undefined;
    model: string;
    // Sent only when set: the accepted values differ per provider, and one a
    // provider does not know is a 400.
    reasoningEffort?: string;
};

// CodeCraft, Mistral and Groq all speak OpenAI's chat-completions format, so
// they share one caller and differ only in endpoint, key and model.
const callOpenAICompatible = async (
    provider: OpenAICompatibleProvider,
    mimeType: string,
    base64: string,
    prompt: string
): Promise<ProviderResponse> => {
    const { name, logKey, url, model, reasoningEffort } = provider;
    const apiKey = provider.apiKey?.trim();
    if (!apiKey) {
        throw new MealScanProviderError(`${name} is not configured`);
    }

    const messages = [
        {
            role: "user",
            content: [
                { type: "text", text: prompt },
                {
                    type: "image_url",
                    image_url: { url: `data:${mimeType};base64,${base64}` },
                },
            ],
        },
    ];

    const send = (responseFormat: unknown) =>
        fetchWithTimeout(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
                model,
                temperature: 0.2,
                response_format: responseFormat,
                ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {}),
                messages,
            }),
        });

    // Gateways like CodeCraft intermittently answer with a fast 5xx page
    // (measured: roughly half of requests in a bad minute, each back in ~1s)
    // while the next attempt succeeds. One quick retry turns most of those into
    // a result instead of a fallback. Timeouts are not retried -- they already
    // spent the full budget, and the next provider is the better bet.
    const request = async (responseFormat: unknown) => {
        const first = await send(responseFormat);
        if (first.status < 500 || remainingBudgetMs() < MIN_PROVIDER_BUDGET_MS) return first;
        logWarning(`meal-scan.${logKey}.retrying_after_5xx`, { model, status: first.status });
        await first.body?.cancel().catch(() => undefined);
        await new Promise((resolve) => setTimeout(resolve, 400));
        return send(responseFormat);
    };

    // Same enforcement as Gemini: without a schema the model is free to drop
    // the micronutrients, and it does. Not every model behind a gateway
    // supports json_schema though, so a rejection falls back to plain JSON
    // rather than failing the scan outright. Fewer nutrients beats no result.
    let response = await request({
        type: "json_schema",
        json_schema: {
            name: "meal_scan",
            strict: true,
            schema: SCAN_JSON_SCHEMA,
        },
    });
    let raw = await response.json().catch(() => null);

    if (!response.ok && response.status >= 400 && response.status < 500) {
        logWarning(`meal-scan.${logKey}.schema_rejected`, {
            model,
            status: response.status,
            detail: (raw as any)?.error?.message,
        });
        response = await request({ type: "json_object" });
        raw = await response.json().catch(() => null);
    }

    if (!response.ok) {
        const detail = (raw as any)?.error?.message ?? JSON.stringify(raw)?.slice(0, 300);
        throw new MealScanProviderError(`${name} request failed (${response.status}): ${detail}`);
    }

    const text = (raw as any)?.choices?.[0]?.message?.content?.trim();
    if (!text) {
        throw new MealScanProviderError(`${name} returned an empty response`);
    }

    return { text, raw };
};

const callCodeCraft = (mimeType: string, base64: string, prompt: string) =>
    callOpenAICompatible(
        {
            name: "CodeCraft",
            logKey: "codecraft",
            url: `${CODE_CRAFT_BASE_URL}/chat/completions`,
            apiKey: process.env.CODE_CRAFT_API_KEY,
            model: process.env.CODE_CRAFT_MODEL?.trim() || DEFAULT_CODE_CRAFT_MODEL,
            reasoningEffort: CODE_CRAFT_REASONING_EFFORT,
        },
        mimeType,
        base64,
        prompt
    );

const callMistral = (mimeType: string, base64: string, prompt: string) =>
    callOpenAICompatible(
        {
            name: "Mistral",
            logKey: "mistral",
            url: "https://api.mistral.ai/v1/chat/completions",
            apiKey: process.env.MISTRAL_API_KEY,
            model: process.env.MISTRAL_MODEL?.trim() || DEFAULT_MISTRAL_MODEL,
        },
        mimeType,
        base64,
        prompt
    );

const callGroq = (mimeType: string, base64: string, prompt: string) =>
    callOpenAICompatible(
        {
            name: "Groq",
            logKey: "groq",
            url: "https://api.groq.com/openai/v1/chat/completions",
            apiKey: process.env.GROQ_API_KEY,
            model: process.env.GROQ_VISION_MODEL?.trim() || DEFAULT_GROQ_VISION_MODEL,
        },
        mimeType,
        base64,
        prompt
    );

const PROVIDER_CALLERS: Record<
    MealScanProvider,
    (mimeType: string, base64: string, prompt: string) => Promise<ProviderResponse>
> = {
    codecraft: callCodeCraft,
    mistral: callMistral,
    groq: callGroq,
    gemini: callGemini,
};

// Tried in this order; the first to return a valid response wins, the rest act
// as fallbacks.
const PROVIDER_PRIORITY: { provider: MealScanProvider; apiKeyEnv: string }[] = [
    { provider: "gemini", apiKeyEnv: "GEMINI_API_KEY" },
    { provider: "codecraft", apiKeyEnv: "CODE_CRAFT_API_KEY" },
    { provider: "groq", apiKeyEnv: "GROQ_API_KEY" },
    { provider: "mistral", apiKeyEnv: "MISTRAL_API_KEY" },
];

// Only providers with a configured API key are attempted.
export const getProviderOrder = (): MealScanProvider[] =>
    PROVIDER_PRIORITY
        .filter(({ apiKeyEnv }) => process.env[apiKeyEnv]?.trim())
        .map(({ provider }) => provider);

export const getDailyScanUsage = async (
    userId: string,
    _usageDate?: string,
    _timezoneOffsetMinutes?: number
) => {
    const [user] = await db
        .select({ role: users.role })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
    const usageWindow = getScanUsageWindow();
    const dayKey = usageWindow.start.toISOString().slice(0, 10);
    const { limit, canEarnWithAd } = await resolveScanAllowance(
        db,
        userId,
        user?.role ?? "freemium",
        dayKey
    );
    const [row] = await db
        .select({ value: count() })
        .from(mealScans)
        .where(and(
            eq(mealScans.userId, userId),
            ne(mealScans.status, "failed"),
            gte(mealScans.createdAt, usageWindow.start),
            lt(mealScans.createdAt, usageWindow.end)
        ));

    const used = Number(row?.value ?? 0);
    return {
        used,
        limit,
        remaining: Math.max(0, limit - used),
        resetAt: usageWindow.end.toISOString(),
        // Freemium under its cap can watch a rewarded ad to unlock another scan.
        canEarnWithAd,
    };
};

export const scanMeal = async (userId: string, input: MealScanInput) => {
    const providerOrder = getProviderOrder();
    const primaryProvider = providerOrder[0];
    if (!primaryProvider) {
        throw new MealScanProviderError("No AI provider is configured for meal scanning");
    }

    const { mimeType, base64 } = parseImageInput(input.image, input.mimeType);
    const prompt = buildScanPrompt(input.userHint);

    // Serialize each user's quota reservation for the trusted UTC day. The
    // pending row is inserted in the same transaction as the count, closing
    // both date-window tampering and concurrent count-then-insert bypasses.
    const { scan, usage } = await db.transaction(async (tx) => {
        const usageWindow = getScanUsageWindow();
        const dayKey = usageWindow.start.toISOString().slice(0, 10);
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`meal-scan:${userId}:${dayKey}`}, 0))`);

        const [user] = await tx
            .select({ role: users.role })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);
        const { limit, canEarnWithAd } = await resolveScanAllowance(
            tx as unknown as typeof db,
            userId,
            user?.role ?? "freemium",
            dayKey
        );
        const [row] = await tx
            .select({ value: count() })
            .from(mealScans)
            .where(and(
                eq(mealScans.userId, userId),
                ne(mealScans.status, "failed"),
                gte(mealScans.createdAt, usageWindow.start),
                lt(mealScans.createdAt, usageWindow.end)
            ));
        const used = Number(row?.value ?? 0);
        if (used >= limit) {
            throw new DailyScanLimitError(
                limit,
                usageWindow.end.toISOString(),
                canEarnWithAd
            );
        }

        const [created] = await tx
            .insert(mealScans)
            .values({
                userId,
                imageUrl: input.imageUrl ?? null,
                status: "pending",
                aiProvider: primaryProvider,
            })
            .returning();

        if (!created) {
            throw new Error("Could not create meal scan record");
        }

        return {
            scan: created,
            usage: {
                used,
                limit,
                remaining: Math.max(0, limit - used),
                resetAt: usageWindow.end.toISOString(),
            },
        };
    });

    if (!scan) {
        throw new Error("Could not create meal scan record");
    }

    let lastRaw: unknown = null;
    let lastError: unknown = null;

    const deadline = Date.now() + resolveScanBudgetMs(input.clientTimeoutMs);

    for (const provider of providerOrder) {
        if (deadline - Date.now() < MIN_PROVIDER_BUDGET_MS) {
            logWarning("meal-scan.budget_exhausted", { skipped: provider });
            break;
        }
        try {
            const { text, raw } = await scanDeadline.run({ deadline }, () =>
                PROVIDER_CALLERS[provider]!(mimeType, base64, prompt)
            );
            lastRaw = raw;
            const parsed = withDerivedTotals(
                parsedResultSchema.parse(extractJson(text))
            );

            const [updated] = await db
                .update(mealScans)
                .set({
                    status: "success",
                    aiProvider: provider,
                    rawAiResponse: raw,
                    parsedResult: parsed,
                    updatedAt: new Date(),
                })
                .where(eq(mealScans.id, scan.id))
                .returning();

            return {
                scan: updated ?? scan,
                provider,
                result: parsed,
                usage: {
                    limit: usage.limit,
                    used: usage.used + 1,
                    remaining: Math.max(0, usage.limit - (usage.used + 1)),
                    resetAt: usage.resetAt,
                },
            };
        } catch (error) {
            logWarning(`Meal scan via ${provider} failed`, error);
            lastError = error;
        }
    }

    await db
        .update(mealScans)
        .set({
            status: "failed",
            rawAiResponse: lastRaw,
            updatedAt: new Date(),
        })
        .where(eq(mealScans.id, scan.id));

    throw new MealScanProviderError(
        lastError instanceof Error
            ? `Meal scan failed: ${lastError.message}`
            : "Meal scan failed"
    );
};

export const getMealScanHistory = async (userId: string) =>
    db
        .select({
            id: mealScans.id,
            imageUrl: mealScans.imageUrl,
            status: mealScans.status,
            aiProvider: mealScans.aiProvider,
            parsedResult: mealScans.parsedResult,
            createdAt: mealScans.createdAt,
        })
        .from(mealScans)
        .where(eq(mealScans.userId, userId))
        .orderBy(desc(mealScans.createdAt))
        .limit(HISTORY_LIMIT);
