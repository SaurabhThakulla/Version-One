import { and, count, desc, eq, gte, lt, ne, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "../db/index.js";
import { mealScans } from "../db/food.schema.js";
import { users } from "../db/schema.js";
import { logWarning } from "../utils/logger.js";
import { askBedrock, isBedrockConfigured } from "./bedrock.service.js";
import { countUnlocks } from "./usage-credits.service.js";

// Meal scanning is capped per UTC calendar day, flat for every role -- no
// ad-earning involved (that was removed when Starter became the free tier
// every account gets automatically; see PAYWALL_ENABLED).
//   premium / admin: a larger flat daily allowance.
//   freemium (Starter): 1 scan/day.
const DEFAULT_DAILY_SCAN_LIMIT = 10;
const DEFAULT_FREEMIUM_DAILY_SCAN_LIMIT = 3;
// Of five Bedrock vision models tested on two meal photos at the app's own image
// quality, Gemma 3 12B was the fastest that named every food correctly each time
// (8 of 8, 7-10s). Gemma 3 27B took 13-19s; Ministral 14B called tofu chicken.
const MEAL_SCAN_MODEL = "google.gemma-3-12b-it";
// The whole scan -- retry included -- has to answer before
// the app gives up. Past that the app has already shown an error while the
// scan still succeeds and still spends one of the user's daily scans.
// App builds that send X-Client-Timeout-Ms get a budget just under what they
// will wait; older builds (30s timeout, no header) keep the 27s default.
// MEAL_SCAN_TOTAL_BUDGET_MS overrides both.
const DEFAULT_TOTAL_BUDGET_MS = 27000;
const MAX_TOTAL_BUDGET_MS = 57000;
const CLIENT_TIMEOUT_MARGIN_MS = 3000;
const HISTORY_LIMIT = 20;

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
 * Makes each nutrient total the sum of the items.
 *
 * The prompt asks the model for exactly that, but its arithmetic is unreliable:
 * totals came back up to 100 kcal away from their own items, and the app shows
 * the totals while logging the items. A total is kept as given only when no
 * item carries that nutrient.
 *
 * A nutrient nobody estimated stays absent rather than becoming 0, so "not
 * measured" and "measured as none" remain distinguishable downstream.
 */
export const withDerivedTotals = (
    result: MealScanParsedResult
): MealScanParsedResult => {
    const totals = { ...result.totals };

    for (const key of NUTRIENT_KEYS) {
        const values = result.items
            .map((item) => item[key])
            .filter((value) => value !== undefined);
        if (values.length > 0) {
            totals[key] = Math.round(values.reduce((sum, value) => sum + value, 0) * 100) / 100;
        }
    }

    return { ...result, totals };
};

// Kept next to macroSchema and exported so the text scan asks for exactly the
// same nutrients: a field the prompt forgets is a field the diary can never
// show, however well the schema accepts it.
export const SCAN_NUTRIENT_REQUEST =
    "estimate calories (kcal), protein (g), carbs (g), fat (g), fiber (g), addedSugar (g), saturatedFat (g), transFat (g), sodium (mg), cholesterol (mg), potassium (mg), calcium (mg), iron (mg), vitaminA (mcg RAE), vitaminC (mg), vitaminD (mcg), and vitaminB12 (mcg) for each item.";

const SCAN_NUTRIENT_JSON_FIELDS =
    '"calories":number,"protein":number,"carbs":number,"fat":number,"fiber":number,"addedSugar":number,"saturatedFat":number,"transFat":number,"sodium":number,"cholesterol":number,"potassium":number,"calcium":number,"iron":number,"vitaminA":number,"vitaminC":number,"vitaminD":number,"vitaminB12":number';

// Without this the models treat every micronutrient as "unavailable" and omit
// it, which is what left scanned foods with nothing but macros.
export const SCAN_NUTRIENT_COVERAGE_RULE =
    "Estimate every nutrient listed above using standard food-composition data for that item and serving - micronutrients are expected for real food, not optional extras. Use 0 for a nutrient the food genuinely does not contain, and omit a field only when the item is not a real food. Never leave potassium, calcium, iron, vitaminA, vitaminC, vitaminD or vitaminB12 out: these are the ones models most often skip because they are absent from packaging labels, and a missing value is shown to the user as an unknown.";

/**
 * Asking for JSON is not the same as constraining its shape: a model that may
 * drop a field drops the micronutrients that do not appear on a nutrition
 * label. Declaring them required is what actually makes them turn up.
 */
const NUTRIENT_KEYS = [
    "calories",
    "protein",
    "carbs",
    "fat",
    ...OPTIONAL_NUTRIENT_KEYS,
] as const;

const nutrientProperties = Object.fromEntries(
    NUTRIENT_KEYS.map((key) => [key, { type: "number" }])
);
const processingLevelProperty = {
    type: "string",
    enum: ["whole", "processed", "ultra_processed"],
};

// Strict mode demands every property be listed in `required` and
// additionalProperties be false.
export const SCAN_JSON_SCHEMA = {
    type: "object",
    additionalProperties: false,
    properties: {
        items: {
            type: "array",
            items: {
                type: "object",
                additionalProperties: false,
                properties: {
                    name: { type: "string" },
                    quantity: { type: "string" },
                    ...nutrientProperties,
                    processingLevel: processingLevelProperty,
                    isFried: { type: "boolean" },
                },
                required: ["name", "quantity", ...NUTRIENT_KEYS, "processingLevel", "isFried"],
            },
        },
        totals: {
            type: "object",
            additionalProperties: false,
            properties: {
                ...nutrientProperties,
                processingLevel: processingLevelProperty,
                isFried: { type: "boolean" },
            },
            required: [...NUTRIENT_KEYS, "processingLevel", "isFried"],
        },
        notes: { type: "string" },
    },
    required: ["items", "totals", "notes"],
};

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
    // Common Gemma mix-ups. On 10 unseen Indian meal photos these took scans with every
    // main dish right from 19 of 30 to 27 of 30.
    "Many meals are Indian. Name each dish specifically, and check these common mix-ups against what is visible. Bread:",
    "puri and luchi are deep-fried, golden and puffed or softly collapsed; bhatura is the same but large; papad is thin,",
    "flat, brittle and blistered; roti and chapati are flat with dry brown spots; naan is thick and charred. Rice: if",
    "the grains are coloured by spices or mixed with meat, egg or vegetables it is biryani, pulao or flavoured rice,",
    "with its oil counted; only white grains are plain rice. Green dishes: call it palak paneer only if white paneer",
    "cubes are visible in smooth green gravy; otherwise name it as saag, green chutney or a vegetable. Yellow dishes:",
    "dal is soupy or has small split lentils; potato curry has chunks. With idli, dosa or vada, a pale or green dip is",
    "chutney and an orange-brown broth is sambar. Count only the pieces you can see, and do not list a food you cannot",
    "see.",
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
    if (!isBedrockConfigured()) {
        throw new MealScanProviderError("Bedrock is not configured");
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
                aiProvider: "bedrock",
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

    try {
        const { result, raw } = await askBedrock(
            {
                model: MEAL_SCAN_MODEL,
                content: [
                    { type: "text", text: prompt },
                    {
                        type: "image_url",
                        image_url: { url: `data:${mimeType};base64,${base64}` },
                    },
                ],
                response_format: {
                    type: "json_schema",
                    json_schema: { name: "meal_scan", strict: true, schema: SCAN_JSON_SCHEMA },
                },
            },
            Date.now() + resolveScanBudgetMs(input.clientTimeoutMs),
            (json) => withDerivedTotals(parsedResultSchema.parse(json))
        );

        const [updated] = await db
            .update(mealScans)
            .set({
                status: "success",
                rawAiResponse: raw,
                parsedResult: result,
                updatedAt: new Date(),
            })
            .where(eq(mealScans.id, scan.id))
            .returning();

        return {
            scan: updated ?? scan,
            provider: scan.aiProvider,
            result,
            usage: {
                limit: usage.limit,
                used: usage.used + 1,
                remaining: Math.max(0, usage.limit - (usage.used + 1)),
                resetAt: usage.resetAt,
            },
        };
    } catch (error) {
        logWarning("Meal scan failed", error);
        await db
            .update(mealScans)
            .set({ status: "failed", updatedAt: new Date() })
            .where(eq(mealScans.id, scan.id));

        throw new MealScanProviderError(
            `Meal scan failed: ${error instanceof Error ? error.message : error}`
        );
    }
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
