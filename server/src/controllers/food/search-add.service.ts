import { and, asc, desc, eq, or, sql } from "drizzle-orm";

import { db } from "../../db/index.js";
import {
    FoodStorage,
    foodDiary,
    foodServingOptions,
} from "../../db/food.schema.js";
import { mapOpenFoodFactsProduct } from "./search-add.mapper.js";
import { logWarning } from "../../utils/logger.js";
import { syncUserDailyStreakInTransaction } from "../../services/user-streak.service.js";
import {
    releaseBarcodeLookup,
    reserveBarcodeLookup,
    settleBarcodeLookup,
} from "../../services/usage-credits.service.js";
import {
    convertMassToGrams,
    isMassUnit,
    normalizeServingOptions,
} from "./serving-options.js";
import type {
    AddSelectedFoodInput,
    DiaryServingInput,
    MappedOpenFoodFactsFood,
    Nutrients,
    OpenFoodFactsProductResponse,
} from "./search-add.types.js";

const DEFAULT_OPEN_FOOD_FACTS_BASE_URL = "https://world.openfoodfacts.org";
const DEFAULT_OPEN_FOOD_FACTS_TIMEOUT_MS = 5000;
const DEFAULT_USER_AGENT = "AURA/1.0 (contact: aura-app)";

export class FoodNotFoundError extends Error {}
export class UnsupportedServingConversionError extends Error {}

type DiaryFood = Pick<
    typeof FoodStorage.$inferSelect,
    "id" | "name" | "nutrients" | "servingSize" | "servingUnit"
>;
type StoredServingOption = typeof foodServingOptions.$inferSelect;

const getOpenFoodFactsBaseUrl = () => {
    const configured = process.env.OPEN_FOOD_FACTS_BASE_URL?.trim();
    if (!configured) {
        return DEFAULT_OPEN_FOOD_FACTS_BASE_URL;
    }

    try {
        return new URL(configured).toString().replace(/\/+$/, "");
    } catch {
        logWarning("OPEN_FOOD_FACTS_BASE_URL is invalid; using the default");
        return DEFAULT_OPEN_FOOD_FACTS_BASE_URL;
    }
};

const getOpenFoodFactsTimeout = () => {
    const configured = Number(process.env.OPEN_FOOD_FACTS_TIMEOUT_MS);
    return Number.isFinite(configured) && configured > 0
        ? configured
        : DEFAULT_OPEN_FOOD_FACTS_TIMEOUT_MS;
};

const getOpenFoodFactsUserAgent = () =>
    process.env.OPEN_FOOD_FACTS_USER_AGENT?.trim() || DEFAULT_USER_AGENT;

const getRequestedQuantity = (input: DiaryServingInput) => {
    const quantity = input.quantity ?? input.servingSize;
    if (!quantity || !Number.isFinite(quantity) || quantity <= 0) {
        throw new UnsupportedServingConversionError("Quantity must be greater than zero");
    }

    return quantity;
};

const scaleNutrients = (nutrients: Nutrients, ratio: number): Nutrients => ({
    macro: {
        calories: nutrients.macro.calories * ratio,
        protein: nutrients.macro.protein * ratio,
        carbs: nutrients.macro.carbs * ratio,
        fat: nutrients.macro.fat * ratio,
        ...(nutrients.macro.fiber === undefined ? {} : { fiber: nutrients.macro.fiber * ratio }),
        ...(nutrients.macro.sugar === undefined ? {} : { sugar: nutrients.macro.sugar * ratio }),
        ...(nutrients.macro.saturatedFat === undefined ? {} : { saturatedFat: nutrients.macro.saturatedFat * ratio }),
        ...(nutrients.macro.transFat === undefined ? {} : { transFat: nutrients.macro.transFat * ratio }),
    },
    micro: {
        ...(nutrients.micro.cholesterol === undefined ? {} : { cholesterol: nutrients.micro.cholesterol * ratio }),
        ...(nutrients.micro.sodium === undefined ? {} : { sodium: nutrients.micro.sodium * ratio }),
        ...(nutrients.micro.potassium === undefined ? {} : { potassium: nutrients.micro.potassium * ratio }),
        ...(nutrients.micro.calcium === undefined ? {} : { calcium: nutrients.micro.calcium * ratio }),
        ...(nutrients.micro.iron === undefined ? {} : { iron: nutrients.micro.iron * ratio }),
        ...(nutrients.micro.vitaminA === undefined ? {} : { vitaminA: nutrients.micro.vitaminA * ratio }),
        ...(nutrients.micro.vitaminC === undefined ? {} : { vitaminC: nutrients.micro.vitaminC * ratio }),
        ...(nutrients.micro.vitaminD === undefined ? {} : { vitaminD: nutrients.micro.vitaminD * ratio }),
        ...(nutrients.micro.vitaminB12 === undefined ? {} : { vitaminB12: nutrients.micro.vitaminB12 * ratio }),
    },
});

const findServingOptionForInput = async (
    foodId: string,
    input: DiaryServingInput
): Promise<StoredServingOption | null> => {
    if (input.servingOptionId) {
        const [option] = await db
            .select()
            .from(foodServingOptions)
            .where(and(
                eq(foodServingOptions.id, input.servingOptionId),
                eq(foodServingOptions.foodId, foodId)
            ))
            .limit(1);

        if (!option || option.unit !== input.servingUnit) {
            throw new UnsupportedServingConversionError(
                "Please select a serving option for this unit"
            );
        }

        return option;
    }

    if (isMassUnit(input.servingUnit)) {
        return null;
    }

    const [option] = await db
        .select()
        .from(foodServingOptions)
        .where(and(
            eq(foodServingOptions.foodId, foodId),
            eq(foodServingOptions.unit, input.servingUnit)
        ))
        .orderBy(desc(foodServingOptions.isDefault), asc(foodServingOptions.createdAt))
        .limit(1);

    if (!option) {
        throw new UnsupportedServingConversionError(
            "Please select a serving option for this unit"
        );
    }

    return option;
};

const getBaseFoodGrams = async (food: DiaryFood) => {
    const baseServingSize = Number(food.servingSize);
    if (!Number.isFinite(baseServingSize) || baseServingSize <= 0) {
        throw new UnsupportedServingConversionError(
            "Stored food has an invalid base serving size"
        );
    }

    const massGrams = convertMassToGrams(baseServingSize, food.servingUnit);
    if (massGrams !== null) {
        return massGrams;
    }

    const [defaultOption] = await db
        .select({ gramWeight: foodServingOptions.gramWeight })
        .from(foodServingOptions)
        .where(and(
            eq(foodServingOptions.foodId, food.id),
            eq(foodServingOptions.isDefault, true)
        ))
        .orderBy(asc(foodServingOptions.createdAt))
        .limit(1);
    const gramWeight = Number(defaultOption?.gramWeight);

    if (!Number.isFinite(gramWeight) || gramWeight <= 0) {
        throw new UnsupportedServingConversionError(
            "This food is missing a gram weight for its base serving"
        );
    }

    return gramWeight;
};

export const createDiaryValues = async (
    userId: string,
    food: DiaryFood,
    input: DiaryServingInput
) => {
    const quantity = getRequestedQuantity(input);
    const option = await findServingOptionForInput(food.id, input);
    const calculatedGrams = option
        ? quantity * Number(option.gramWeight) / Number(option.quantity)
        : convertMassToGrams(quantity, input.servingUnit);

    if (!calculatedGrams || !Number.isFinite(calculatedGrams) || calculatedGrams <= 0) {
        throw new UnsupportedServingConversionError(
            "Please select a serving option for this unit"
        );
    }

    const baseFoodGrams = await getBaseFoodGrams(food);
    const nutrients = food.nutrients as Nutrients;
    const scaledNutrients = scaleNutrients(nutrients, calculatedGrams / baseFoodGrams);

    return {
        userId,
        foodId: food.id,
        servingOptionId: option?.id ?? null,
        mealType: input.mealType,
        diaryDate: input.diaryDate,
        quantity: quantity.toString(),
        unit: input.servingUnit,
        calculatedGrams: calculatedGrams.toString(),
        calories: scaledNutrients.macro.calories.toString(),
        protein: scaledNutrients.macro.protein.toString(),
        carbs: scaledNutrients.macro.carbs.toString(),
        fat: scaledNutrients.macro.fat.toString(),
        nutrientsSnapshot: {
            name: food.name,
            ...scaledNutrients,
        },
    };
};

const fetchOpenFoodFactsJson = async <Payload>(url: URL): Promise<Payload | null> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), getOpenFoodFactsTimeout());

    try {
        const response = await fetch(url, {
            signal: controller.signal,
            headers: {
                "User-Agent": getOpenFoodFactsUserAgent(),
            },
        });

        if (!response.ok) {
            logWarning(`Open Food Facts returned ${response.status}; using local results`);
            return null;
        }

        return await response.json() as Payload;
    } catch (error) {
        logWarning("Open Food Facts request failed; using local results", error);
        return null;
    } finally {
        clearTimeout(timeout);
    }
};

const openFoodFactsFields = [
    "code",
    "product_name",
    "product_name_en",
    "generic_name",
    "brands",
    "categories",
    "categories_tags",
    "nutriments",
    "serving_quantity",
    "serving_quantity_unit",
    "serving_size",
    "product_quantity",
    "product_quantity_unit",
].join(",");

const getOpenFoodFactsByBarcode = async (barcode: string): Promise<MappedOpenFoodFactsFood | null> => {
    const url = new URL(`/api/v2/product/${barcode}.json`, getOpenFoodFactsBaseUrl());
    url.searchParams.set("fields", openFoodFactsFields);

    const payload = await fetchOpenFoodFactsJson<OpenFoodFactsProductResponse>(url);
    if (payload?.status !== 1 || !payload.product) {
        return null;
    }

    return mapOpenFoodFactsProduct(payload.product);
};

const accessibleFoodCondition = (userId: string) => or(
    eq(FoodStorage.createdBy, userId),
    and(
        eq(FoodStorage.visibility, "public"),
        eq(FoodStorage.verification, "verified"),
        sql`${FoodStorage.nutritionSource}->>'status' = 'trusted_source_synced'`
    )
);

const findAccessibleFoodById = async (userId: string, foodId: string) => {
    const [food] = await db
        .select()
        .from(FoodStorage)
        .where(and(
            eq(FoodStorage.id, foodId),
            accessibleFoodCondition(userId)
        ))
        .limit(1);

    return food ?? null;
};

const findAccessibleFoodByBarcode = async (userId: string, barcode: string) => {
    const [food] = await db
        .select()
        .from(FoodStorage)
        .where(and(
            eq(FoodStorage.barcode, barcode),
            accessibleFoodCondition(userId)
        ))
        .limit(1);

    return food ?? null;
};

const saveOpenFoodFactsFoodToStorage = async (
    userId: string,
    openFood: MappedOpenFoodFactsFood
) => db.transaction(async (tx) => {
    const findExistingFood = async () => {
        const [food] = await tx
            .select()
            .from(FoodStorage)
            .where(eq(FoodStorage.barcode, openFood.barcode))
            .limit(1)
            .for("update");

        return food ?? null;
    };

    let food = await findExistingFood();
    let inserted = false;
    if (!food) {
        const insertedFoods = await tx
            .insert(FoodStorage)
            .values({
                name: openFood.name,
                brandname: openFood.brandname,
                barcode: openFood.barcode,
                foodCategory: openFood.foodCategory,
                source: "open_food_facts",
                verification: "pending",
                createdBy: userId,
                visibility: "public",
                nutrients: openFood.nutrients,
                nutritionSource: openFood.nutritionSource,
                servingUnit: openFood.servingUnit,
                servingSize: openFood.servingSize.toString(),
            })
            .onConflictDoNothing({ target: FoodStorage.barcode })
            .returning();
        food = insertedFoods[0] ?? null;
        inserted = Boolean(food);
    }

    food ??= await findExistingFood();
    if (!food) {
        throw new Error("Could not persist Open Food Facts food");
    }

    const canAccessExistingFood = food.createdBy === userId
        || (
            food.visibility === "public"
            && (
                food.verification === "verified"
                || food.source === "open_food_facts"
            )
        );
    if (!inserted && !canAccessExistingFood) {
        throw new FoodNotFoundError("A private food already uses this barcode");
    }

    const existingOptions = await tx
        .select({ id: foodServingOptions.id })
        .from(foodServingOptions)
        .where(eq(foodServingOptions.foodId, food.id))
        .limit(1);

    if (existingOptions.length === 0) {
        const optionInputs = inserted
            ? openFood.servingOptions.map((option) => ({
                label: option.label,
                quantity: option.quantity,
                unit: option.unit,
                gramWeight: option.gramWeight,
                isDefault: option.isDefault,
            }))
            : normalizeServingOptions(Number(food.servingSize), food.servingUnit);

        await tx.insert(foodServingOptions).values(optionInputs.map((option) => ({
            foodId: food!.id,
            label: option.label,
            quantity: option.quantity.toString(),
            unit: option.unit,
            gramWeight: option.gramWeight.toString(),
            isDefault: option.isDefault ?? false,
        })));
    }

    return food;
});

export const resolveSelectedFood = async (
    userId: string,
    selection: AddSelectedFoodInput["food"]
) => {
    if (selection.source === "food_storage") {
        const food = await findAccessibleFoodById(userId, selection.id);
        if (!food) {
            throw new FoodNotFoundError("Selected food was not found");
        }

        return food;
    }

    const existingFood = await findAccessibleFoodByBarcode(userId, selection.id);
    if (existingFood) {
        return existingFood;
    }

    const openFood = await getOpenFoodFactsByBarcode(selection.id);
    if (!openFood) {
        throw new FoodNotFoundError("Selected Open Food Facts product was not found");
    }

    return saveOpenFoodFactsFoodToStorage(userId, openFood);
};

export const lookupFoodByBarcode = async (userId: string, barcode: string) => {
    // Takes the lookup off today's allowance first; a barcode that resolves to
    // nothing is handed straight back below, so only a scan that actually found
    // a product costs the user anything.
    const { reservationId } = await reserveBarcodeLookup(userId, barcode);

    const existingFood = await findAccessibleFoodByBarcode(userId, barcode).catch(
        async (error) => {
            await releaseBarcodeLookup(reservationId);
            throw error;
        }
    );

    if (existingFood) {
        await settleBarcodeLookup(reservationId, "local");
        return {
            source: "food_storage" as const,
            food: existingFood,
        };
    }

    const openFood = await getOpenFoodFactsByBarcode(barcode).catch(
        async (error) => {
            await releaseBarcodeLookup(reservationId);
            throw error;
        }
    );

    if (!openFood) {
        await releaseBarcodeLookup(reservationId);
        throw new FoodNotFoundError("Product not found");
    }

    await settleBarcodeLookup(reservationId, "open_food_facts");

    return {
        source: "open_food_facts" as const,
        food: {
            id: openFood.barcode,
            name: openFood.name,
            brandname: openFood.brandname,
            barcode: openFood.barcode,
            foodCategory: openFood.foodCategory,
            source: "open_food_facts",
            verification: "pending",
            visibility: "public",
            servingSize: openFood.servingSize.toString(),
            servingUnit: openFood.servingUnit,
            nutrients: openFood.nutrients,
            nutritionSource: openFood.nutritionSource,
        },
    };
};

export const addSelectedFoodToDiary = async (
    userId: string,
    input: AddSelectedFoodInput
) => {
    const food = await resolveSelectedFood(userId, input.food);
    const values = await createDiaryValues(userId, food, input);
    const diaryEntry = await db.transaction(async (tx) => {
        const [createdEntry] = await tx
            .insert(foodDiary)
            .values(values)
            .returning();

        if (createdEntry) {
            await syncUserDailyStreakInTransaction(
                tx as unknown as typeof db,
                userId,
                input.diaryDate
            );
        }

        return createdEntry;
    });

    if (!diaryEntry) {
        throw new Error("Could not persist food diary entry");
    }

    return {
        source: input.food.source,
        food,
        diaryEntry,
    };
};
