import type {
    FoodDiaryMeal,
    FoodDiaryNutrients,
    FoodDiaryResponse,
    FoodDiarySearchResult,
    FoodDiaryServingOption,
    FoodDiaryServingUnit,
    NutritionSummaryResponse,
} from "../api/foodDiary";
import { setCachedFoodDiaryLoggedDate } from "./foodDiaryLoggedDates";
import { createClientMutationId, createLocalId, getSQLiteDb, nowIso } from "./sqlite";
import { GLOBAL_DAILY_NUTRIENT_TARGETS } from "../constants/nutritionTargets";

type MealType = FoodDiaryMeal["mealType"];

export type LocalFoodCacheRow = {
    localFoodId: string;
    serverFoodId: string | null;
    userId: string;
    name: string;
    brandname: string | null;
    servingUnit: FoodDiaryServingUnit;
    servingSize: number;
    nutrientsSnapshot: string;
    lastUsedAt: string;
    createdAt: string;
    updatedAt: string;
};

export type FoodLogLocalRow = {
    localLogId: string;
    serverLogId: string | null;
    userId: string;
    foodId: string | null;
    localFoodId: string | null;
    servingOptionId: string | null;
    mealType: MealType;
    diaryDate: string;
    quantity: number;
    unit: FoodDiaryServingUnit;
    calculatedGrams: number | null;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    nutrientsSnapshot: string;
    synced: number;
    clientMutationId: string;
    createdAt: string;
    updatedAt: string;
};

export type OfflineFoodSearchResult = FoodDiarySearchResult & {
    isCached: true;
    localFoodId: string;
    serverFoodId: string | null;
    nutrientsSnapshot: FoodDiaryNutrients;
};

type FoodLogNutrientsSnapshot = FoodDiaryNutrients & {
    name?: string;
};

type CreateOfflineFoodLogInput = {
    userId: string;
    food: FoodDiarySearchResult;
    servingOption: FoodDiaryServingOption;
    quantity: number;
    mealType: MealType;
    diaryDate: string;
};

const UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const toNumber = (value: number | string | null | undefined) => Number(value ?? 0);

const normalizeText = (value: string | null | undefined) =>
    value?.trim().toLowerCase().replace(/\s+/g, " ") ?? "";

const formatQuantity = (value: number) =>
    Number.isInteger(value) ? String(value) : value.toFixed(1);

const toFoodCacheSnapshot = (food: FoodDiarySearchResult): FoodDiaryNutrients => ({
    macro: {
        calories: toNumber(food.calories),
        protein: toNumber(food.proteinGrams),
        carbs: toNumber(food.carbsGrams),
        fat: toNumber(food.fatGrams),
    },
    micro: {},
});

const parseNutrientsSnapshot = (value: string | null | undefined): FoodDiaryNutrients => {
    if (!value) {
        return {
            macro: { calories: 0, protein: 0, carbs: 0, fat: 0 },
            micro: {},
        };
    }

    try {
        const parsed = JSON.parse(value) as Partial<FoodLogNutrientsSnapshot>;
        return {
            macro: {
                calories: toNumber(parsed.macro?.calories),
                protein: toNumber(parsed.macro?.protein),
                carbs: toNumber(parsed.macro?.carbs),
                fat: toNumber(parsed.macro?.fat),
                ...(parsed.macro?.fiber === undefined ? {} : { fiber: toNumber(parsed.macro.fiber) }),
                ...(parsed.macro?.sugar === undefined ? {} : { sugar: toNumber(parsed.macro.sugar) }),
                ...(parsed.macro?.saturatedFat === undefined
                    ? {}
                    : { saturatedFat: toNumber(parsed.macro.saturatedFat) }),
                ...(parsed.macro?.transFat === undefined
                    ? {}
                    : { transFat: toNumber(parsed.macro.transFat) }),
            },
            micro: {
                ...(parsed.micro?.cholesterol === undefined
                    ? {}
                    : { cholesterol: toNumber(parsed.micro.cholesterol) }),
                ...(parsed.micro?.sodium === undefined ? {} : { sodium: toNumber(parsed.micro.sodium) }),
                ...(parsed.micro?.potassium === undefined
                    ? {}
                    : { potassium: toNumber(parsed.micro.potassium) }),
                ...(parsed.micro?.calcium === undefined ? {} : { calcium: toNumber(parsed.micro.calcium) }),
                ...(parsed.micro?.iron === undefined ? {} : { iron: toNumber(parsed.micro.iron) }),
                ...(parsed.micro?.vitaminA === undefined
                    ? {}
                    : { vitaminA: toNumber(parsed.micro.vitaminA) }),
                ...(parsed.micro?.vitaminC === undefined
                    ? {}
                    : { vitaminC: toNumber(parsed.micro.vitaminC) }),
                ...(parsed.micro?.vitaminD === undefined
                    ? {}
                    : { vitaminD: toNumber(parsed.micro.vitaminD) }),
                ...(parsed.micro?.vitaminB12 === undefined
                    ? {}
                    : { vitaminB12: toNumber(parsed.micro.vitaminB12) }),
            },
        };
    } catch {
        return {
            macro: { calories: 0, protein: 0, carbs: 0, fat: 0 },
            micro: {},
        };
    }
};

const scaleNutrients = (
    nutrients: FoodDiaryNutrients,
    ratio: number
): FoodDiaryNutrients => ({
    macro: {
        calories: nutrients.macro.calories * ratio,
        protein: nutrients.macro.protein * ratio,
        carbs: nutrients.macro.carbs * ratio,
        fat: nutrients.macro.fat * ratio,
        ...(nutrients.macro.fiber === undefined ? {} : { fiber: nutrients.macro.fiber * ratio }),
        ...(nutrients.macro.sugar === undefined ? {} : { sugar: nutrients.macro.sugar * ratio }),
        ...(nutrients.macro.saturatedFat === undefined
            ? {}
            : { saturatedFat: nutrients.macro.saturatedFat * ratio }),
        ...(nutrients.macro.transFat === undefined
            ? {}
            : { transFat: nutrients.macro.transFat * ratio }),
    },
    micro: {
        ...(nutrients.micro.cholesterol === undefined
            ? {}
            : { cholesterol: nutrients.micro.cholesterol * ratio }),
        ...(nutrients.micro.sodium === undefined ? {} : { sodium: nutrients.micro.sodium * ratio }),
        ...(nutrients.micro.potassium === undefined
            ? {}
            : { potassium: nutrients.micro.potassium * ratio }),
        ...(nutrients.micro.calcium === undefined ? {} : { calcium: nutrients.micro.calcium * ratio }),
        ...(nutrients.micro.iron === undefined ? {} : { iron: nutrients.micro.iron * ratio }),
        ...(nutrients.micro.vitaminA === undefined ? {} : { vitaminA: nutrients.micro.vitaminA * ratio }),
        ...(nutrients.micro.vitaminC === undefined ? {} : { vitaminC: nutrients.micro.vitaminC * ratio }),
        ...(nutrients.micro.vitaminD === undefined ? {} : { vitaminD: nutrients.micro.vitaminD * ratio }),
        ...(nutrients.micro.vitaminB12 === undefined
            ? {}
            : { vitaminB12: nutrients.micro.vitaminB12 * ratio }),
    },
});

const getServerFoodId = (food: FoodDiarySearchResult, override?: string | null) => {
    if (override && UUID_PATTERN.test(override)) {
        return override;
    }

    return food.source === "food_storage" && UUID_PATTERN.test(food.id) ? food.id : null;
};

const getCacheServingOption = (row: LocalFoodCacheRow): FoodDiaryServingOption => {
    const nutrients = parseNutrientsSnapshot(row.nutrientsSnapshot);
    const servingLabel = `${formatQuantity(row.servingSize)} ${row.servingUnit}`;

    return {
        id: "",
        label: servingLabel,
        quantity: row.servingSize,
        unit: row.servingUnit,
        gramWeight: Math.max(row.servingSize, 1),
        calories: nutrients.macro.calories,
        isDefault: true,
    };
};

const toOfflineSearchResult = (row: LocalFoodCacheRow): OfflineFoodSearchResult => {
    const nutrients = parseNutrientsSnapshot(row.nutrientsSnapshot);
    const servingOption = getCacheServingOption(row);

    return {
        id: row.serverFoodId ?? row.localFoodId,
        source: "food_storage",
        name: row.name,
        brandname: row.brandname,
        foodCategory: "other",
        servingSize: row.servingSize,
        servingUnit: row.servingUnit,
        servingLabel: servingOption.label,
        servingOptions: [servingOption],
        calories: nutrients.macro.calories,
        proteinGrams: nutrients.macro.protein,
        carbsGrams: nutrients.macro.carbs,
        fatGrams: nutrients.macro.fat,
        verification: "pending",
        isVerified: false,
        creator: null,
        isCached: true,
        localFoodId: row.localFoodId,
        serverFoodId: row.serverFoodId,
        nutrientsSnapshot: nutrients,
    };
};

export function getFoodIdentityKey(food: FoodDiarySearchResult) {
    const serverFoodId = food.source === "food_storage" && UUID_PATTERN.test(food.id)
        ? food.id
        : null;

    return serverFoodId
        ? `server:${serverFoodId}`
        : `name:${normalizeText(food.name)}:${normalizeText(food.brandname)}`;
}

export function mergeFoodSearchResults(
    cachedFoods: FoodDiarySearchResult[],
    backendFoods: FoodDiarySearchResult[]
) {
    const seenServerIds = new Set<string>();
    const seenNames = new Set<string>();
    const merged: FoodDiarySearchResult[] = [];

    const addFood = (food: FoodDiarySearchResult) => {
        const serverId = food.source === "food_storage" && UUID_PATTERN.test(food.id)
            ? food.id
            : null;
        const nameKey = `${normalizeText(food.name)}:${normalizeText(food.brandname)}`;

        if (serverId && seenServerIds.has(serverId)) {
            return;
        }

        if (seenNames.has(nameKey)) {
            return;
        }

        if (serverId) {
            seenServerIds.add(serverId);
        }
        seenNames.add(nameKey);
        merged.push(food);
    };

    cachedFoods.forEach(addFood);
    backendFoods.forEach(addFood);
    return merged;
}

export async function saveFoodToLocalCache(
    userId: string,
    food: FoodDiarySearchResult,
    serverFoodIdOverride?: string | null
) {
    const db = await getSQLiteDb();
    const updatedAt = nowIso();
    const serverFoodId = getServerFoodId(food, serverFoodIdOverride);
    const normalizedName = normalizeText(food.name);
    const normalizedBrand = normalizeText(food.brandname);
    const existing = serverFoodId
        ? await db.getFirstAsync<LocalFoodCacheRow>(
            `SELECT * FROM local_food_cache
            WHERE userId = ? AND serverFoodId = ?
            LIMIT 1`,
            [userId, serverFoodId]
        )
        : await db.getFirstAsync<LocalFoodCacheRow>(
            `SELECT * FROM local_food_cache
            WHERE userId = ?
                AND LOWER(name) = ?
                AND LOWER(COALESCE(brandname, '')) = ?
            LIMIT 1`,
            [userId, normalizedName, normalizedBrand]
        );
    const localFoodId = existing?.localFoodId ?? createLocalId("food");
    const createdAt = existing?.createdAt ?? updatedAt;
    const nutrientsSnapshot = JSON.stringify(toFoodCacheSnapshot(food));

    if (existing) {
        await db.runAsync(
            `UPDATE local_food_cache
            SET serverFoodId = COALESCE(?, serverFoodId),
                name = ?,
                brandname = ?,
                servingUnit = ?,
                servingSize = ?,
                nutrientsSnapshot = ?,
                lastUsedAt = ?,
                updatedAt = ?
            WHERE localFoodId = ?`,
            [
                serverFoodId,
                food.name,
                food.brandname ?? null,
                food.servingUnit,
                food.servingSize,
                nutrientsSnapshot,
                updatedAt,
                updatedAt,
                localFoodId,
            ]
        );
    } else {
        await db.runAsync(
            `INSERT INTO local_food_cache (
                localFoodId,
                serverFoodId,
                userId,
                name,
                brandname,
                servingUnit,
                servingSize,
                nutrientsSnapshot,
                lastUsedAt,
                createdAt,
                updatedAt
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                localFoodId,
                serverFoodId,
                userId,
                food.name,
                food.brandname ?? null,
                food.servingUnit,
                food.servingSize,
                nutrientsSnapshot,
                updatedAt,
                createdAt,
                updatedAt,
            ]
        );
    }

    return {
        localFoodId,
        serverFoodId,
    };
}

export async function searchLocalFoodCache(userId: string, query: string, limit = 20) {
    const db = await getSQLiteDb();
    const normalizedQuery = normalizeText(query);

    if (!normalizedQuery) {
        const recentRows = await db.getAllAsync<LocalFoodCacheRow>(
            `SELECT * FROM local_food_cache
            WHERE userId = ?
            ORDER BY lastUsedAt DESC
            LIMIT ?`,
            [userId, limit]
        );

        return recentRows.map(toOfflineSearchResult);
    }

    const likeQuery = `%${normalizedQuery}%`;
    const rows = await db.getAllAsync<LocalFoodCacheRow>(
        `SELECT * FROM local_food_cache
        WHERE userId = ?
            AND (
                LOWER(name) LIKE ?
                OR LOWER(COALESCE(brandname, '')) LIKE ?
            )
        ORDER BY lastUsedAt DESC, updatedAt DESC
        LIMIT ?`,
        [userId, likeQuery, likeQuery, limit]
    );

    return rows.map(toOfflineSearchResult);
}

async function findCachedFoodForResult(userId: string, food: FoodDiarySearchResult) {
    const db = await getSQLiteDb();
    const offlineFood = food as Partial<OfflineFoodSearchResult>;

    if (offlineFood.localFoodId) {
        return db.getFirstAsync<LocalFoodCacheRow>(
            "SELECT * FROM local_food_cache WHERE userId = ? AND localFoodId = ? LIMIT 1",
            [userId, offlineFood.localFoodId]
        );
    }

    const serverFoodId = getServerFoodId(food);
    if (serverFoodId) {
        const row = await db.getFirstAsync<LocalFoodCacheRow>(
            "SELECT * FROM local_food_cache WHERE userId = ? AND serverFoodId = ? LIMIT 1",
            [userId, serverFoodId]
        );
        if (row) {
            return row;
        }
    }

    return db.getFirstAsync<LocalFoodCacheRow>(
        `SELECT * FROM local_food_cache
        WHERE userId = ?
            AND LOWER(name) = ?
            AND LOWER(COALESCE(brandname, '')) = ?
        LIMIT 1`,
        [userId, normalizeText(food.name), normalizeText(food.brandname)]
    );
}

export async function createOfflineFoodLog(input: CreateOfflineFoodLogInput) {
    const db = await getSQLiteDb();
    const cachedFood = await findCachedFoodForResult(input.userId, input.food);
    if (!cachedFood) {
        throw new Error("This food is not available offline yet.");
    }

    const createdAt = nowIso();
    const localLogId = createLocalId("food_log");
    const clientMutationId = createClientMutationId("food_log");
    const baseNutrients = parseNutrientsSnapshot(cachedFood.nutrientsSnapshot);
    const baseQuantity = input.servingOption.quantity > 0
        ? input.servingOption.quantity
        : cachedFood.servingSize;
    const ratio = input.quantity / Math.max(baseQuantity, 1);
    const nutrients = scaleNutrients(baseNutrients, ratio);
    const calculatedGrams = input.servingOption.gramWeight > 0
        ? input.servingOption.gramWeight * input.quantity / Math.max(input.servingOption.quantity, 1)
        : null;
    const foodId = cachedFood.serverFoodId && UUID_PATTERN.test(cachedFood.serverFoodId)
        ? cachedFood.serverFoodId
        : null;
    const snapshot: FoodLogNutrientsSnapshot = {
        name: cachedFood.name,
        ...nutrients,
    };
    const row: FoodLogLocalRow = {
        localLogId,
        serverLogId: null,
        userId: input.userId,
        foodId,
        localFoodId: cachedFood.localFoodId,
        servingOptionId: input.servingOption.id || null,
        mealType: input.mealType,
        diaryDate: input.diaryDate,
        quantity: input.quantity,
        unit: input.servingOption.unit,
        calculatedGrams,
        calories: nutrients.macro.calories,
        protein: nutrients.macro.protein,
        carbs: nutrients.macro.carbs,
        fat: nutrients.macro.fat,
        nutrientsSnapshot: JSON.stringify(snapshot),
        synced: 0,
        clientMutationId,
        createdAt,
        updatedAt: createdAt,
    };

    await db.withTransactionAsync(async () => {
        await db.runAsync(
            `INSERT INTO food_logs_local (
                localLogId,
                serverLogId,
                userId,
                foodId,
                localFoodId,
                servingOptionId,
                mealType,
                diaryDate,
                quantity,
                unit,
                calculatedGrams,
                calories,
                protein,
                carbs,
                fat,
                nutrientsSnapshot,
                synced,
                clientMutationId,
                createdAt,
                updatedAt
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
            [
                row.localLogId,
                row.serverLogId,
                row.userId,
                row.foodId,
                row.localFoodId,
                row.servingOptionId,
                row.mealType,
                row.diaryDate,
                row.quantity,
                row.unit,
                row.calculatedGrams,
                row.calories,
                row.protein,
                row.carbs,
                row.fat,
                row.nutrientsSnapshot,
                row.clientMutationId,
                row.createdAt,
                row.updatedAt,
            ]
        );

        await db.runAsync(
            `INSERT OR IGNORE INTO sync_queue (
                id,
                type,
                payloadJson,
                clientMutationId,
                synced,
                createdAt,
                updatedAt
            ) VALUES (?, 'food_log', ?, ?, 0, ?, ?)`,
            [
                createLocalId("queue"),
                JSON.stringify(row),
                row.clientMutationId,
                row.createdAt,
                row.updatedAt,
            ]
        );

        await db.runAsync(
            "UPDATE local_food_cache SET lastUsedAt = ?, updatedAt = ? WHERE localFoodId = ?",
            [createdAt, createdAt, cachedFood.localFoodId]
        );
    });
    await setCachedFoodDiaryLoggedDate(input.userId, input.diaryDate, true);

    return toFoodDiaryMeal(row);
}

export async function getUnsyncedFoodLogs(userId: string) {
    const db = await getSQLiteDb();

    return db.getAllAsync<FoodLogLocalRow>(
        `SELECT * FROM food_logs_local
        WHERE userId = ? AND synced = 0
        ORDER BY createdAt ASC`,
        [userId]
    );
}

export async function markFoodLogSynced(
    clientMutationId: string,
    serverLogId?: string | null
) {
    const db = await getSQLiteDb();
    const updatedAt = nowIso();

    await db.withTransactionAsync(async () => {
        await db.runAsync(
            `UPDATE food_logs_local
            SET synced = 1,
                serverLogId = COALESCE(?, serverLogId),
                updatedAt = ?
            WHERE clientMutationId = ?`,
            [serverLogId ?? null, updatedAt, clientMutationId]
        );

        await db.runAsync(
            "UPDATE sync_queue SET synced = 1, updatedAt = ? WHERE clientMutationId = ?",
            [updatedAt, clientMutationId]
        );
    });
}

export function toFoodDiaryMeal(row: FoodLogLocalRow): FoodDiaryMeal {
    let parsedName = "Cached food";
    let ingredients: FoodDiaryMeal["ingredients"] = [];
    let nutrientsSnapshot: unknown = {
        macro: {
            calories: row.calories,
            protein: row.protein,
            carbs: row.carbs,
            fat: row.fat,
        },
        micro: {},
    };

    try {
        const parsed = JSON.parse(row.nutrientsSnapshot) as FoodLogNutrientsSnapshot & {
            ingredients?: FoodDiaryMeal["ingredients"];
        };
        parsedName = parsed.name ?? parsedName;
        ingredients = parsed.ingredients ?? [];
        nutrientsSnapshot = parsed;
    } catch {
    }

    return {
        id: row.serverLogId ?? row.localLogId,
        foodId: row.foodId,
        name: parsedName,
        mealType: row.mealType,
        diaryDate: row.diaryDate,
        quantity: row.quantity,
        unit: row.unit,
        servingOptionId: row.servingOptionId,
        calculatedGrams: row.calculatedGrams,
        calories: row.calories,
        proteinGrams: row.protein,
        carbsGrams: row.carbs,
        fatGrams: row.fat,
        ingredients,
        nutrientsSnapshot,
        verification: null,
        isVerified: false,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    };
}

export async function getLocalFoodDiary(userId: string, diaryDate: string) {
    const db = await getSQLiteDb();
    const rows = await db.getAllAsync<FoodLogLocalRow>(
        `SELECT * FROM food_logs_local
        WHERE userId = ? AND diaryDate = ?
        ORDER BY createdAt ASC`,
        [userId, diaryDate]
    );

    return {
        success: true,
        message: "Fetched offline food diary",
        date: diaryDate,
        meals: rows.map(toFoodDiaryMeal),
    } satisfies FoodDiaryResponse;
}

export async function getLocalNutritionSummary(
    userId: string,
    date: string,
    previous?: NutritionSummaryResponse
) {
    const diary = await getLocalFoodDiary(userId, date);

    // Consumed totals come from the local diary; goals aren't stored offline, so
    // carry over the last summary the server returned while online.
    return {
        success: true,
        message: "Fetched offline nutrition summary",
        date,
        caloriesConsumed: diary.meals.reduce((sum, meal) => sum + meal.calories, 0),
        calorieGoal: previous?.calorieGoal ?? 0,
        proteinGrams: diary.meals.reduce((sum, meal) => sum + meal.proteinGrams, 0),
        carbsGrams: diary.meals.reduce((sum, meal) => sum + meal.carbsGrams, 0),
        fatGrams: diary.meals.reduce((sum, meal) => sum + meal.fatGrams, 0),
        proteinGoal: previous?.proteinGoal ?? 0,
        carbsGoal: previous?.carbsGoal ?? 0,
        fatGoal: previous?.fatGoal ?? 0,
        saturatedFatGoal: previous?.saturatedFatGoal,
        transFatGoal: previous?.transFatGoal,
        cholesterolGoal: previous?.cholesterolGoal,
        nutrientTargets: previous?.nutrientTargets,
        globalNutrientTargets:
            previous?.globalNutrientTargets ?? GLOBAL_DAILY_NUTRIENT_TARGETS,
    } satisfies NutritionSummaryResponse;
}

export function appendLocalMealToFoodDiaryResponse(
    current: FoodDiaryResponse | undefined,
    meal: FoodDiaryMeal,
    date: string
): FoodDiaryResponse {
    const existingMeals = current?.meals ?? [];
    const nextMeals = existingMeals.some((item) => item.id === meal.id)
        ? existingMeals
        : [...existingMeals, meal];

    return {
        success: true,
        message: current?.message ?? "Food added offline",
        date: current?.date ?? date,
        meals: nextMeals,
    };
}

export function addMealToNutritionSummary(
    current: NutritionSummaryResponse | undefined,
    meal: FoodDiaryMeal,
    date: string
): NutritionSummaryResponse {
    return {
        success: true,
        message: current?.message ?? "Nutrition updated offline",
        date: current?.date ?? date,
        caloriesConsumed: (current?.caloriesConsumed ?? 0) + meal.calories,
        calorieGoal: current?.calorieGoal ?? 0,
        proteinGrams: (current?.proteinGrams ?? 0) + meal.proteinGrams,
        carbsGrams: (current?.carbsGrams ?? 0) + meal.carbsGrams,
        fatGrams: (current?.fatGrams ?? 0) + meal.fatGrams,
        proteinGoal: current?.proteinGoal ?? 0,
        carbsGoal: current?.carbsGoal ?? 0,
        fatGoal: current?.fatGoal ?? 0,
        saturatedFatGoal: current?.saturatedFatGoal,
        transFatGoal: current?.transFatGoal,
        cholesterolGoal: current?.cholesterolGoal,
        nutrientTargets: current?.nutrientTargets,
        globalNutrientTargets:
            current?.globalNutrientTargets ?? GLOBAL_DAILY_NUTRIENT_TARGETS,
    };
}
