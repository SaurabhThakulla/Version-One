import { and, desc, eq, ilike, or } from "drizzle-orm";
import { db } from "../../db/index.js";
import { FoodStorage, foodDiary } from "../../db/food.schema.js";
import { mapUsdaFood } from "./search-add.mapper.js";
import type {
    MappedUsdaFood,
    Nutrients,
    AddSelectedFoodInput,
    FoodSearchResult,
    SearchAddInput,
    ServingUnit,
    UsdaSearchResponse,
} from "./search-add.types.js";

const USDA_SEARCH_URL = "https://api.nal.usda.gov/fdc/v1/foods/search";
const USDA_FOOD_URL = "https://api.nal.usda.gov/fdc/v1/food";
const USDA_TIMEOUT_MS = 5000;
const USDA_SEARCH_RESULT_LIMIT = 12;
const STORED_SEARCH_RESULT_LIMIT = 8;

const massUnitFactors: Partial<Record<ServingUnit, number>> = {
    g: 1,
    kg: 1000,
    oz: 28.349523125,
    lb: 453.59237,
};

const volumeUnitFactors: Partial<Record<ServingUnit, number>> = {
    ml: 1,
    l: 1000,
    fl_oz: 29.5735295625,
    cup: 240,
    tbsp: 15,
    tsp: 5,
};

export class FoodNotFoundError extends Error {}
export class UnsupportedServingConversionError extends Error {}

type DiaryServingInput = Omit<SearchAddInput, "query"> & {
    gramEquivalent?: number;
};

const escapeLikePattern = (value: string) => value.replace(/[\\%_]/g, "\\$&");

const getServingRatio = (
    storedServingSize: string,
    storedServingUnit: ServingUnit,
    requestedServingSize: number,
    requestedServingUnit: ServingUnit
) => {
    const baseServingSize = Number(storedServingSize);
    if (!Number.isFinite(baseServingSize) || baseServingSize <= 0) {
        throw new Error("Stored food has an invalid serving size");
    }

    if (storedServingUnit === requestedServingUnit) {
        return requestedServingSize / baseServingSize;
    }

    const storedMassFactor = massUnitFactors[storedServingUnit];
    const requestedMassFactor = massUnitFactors[requestedServingUnit];
    if (storedMassFactor !== undefined && requestedMassFactor !== undefined) {
        return (requestedServingSize * requestedMassFactor) / (baseServingSize * storedMassFactor);
    }

    const storedVolumeFactor = volumeUnitFactors[storedServingUnit];
    const requestedVolumeFactor = volumeUnitFactors[requestedServingUnit];
    if (storedVolumeFactor !== undefined && requestedVolumeFactor !== undefined) {
        return (requestedServingSize * requestedVolumeFactor) / (baseServingSize * storedVolumeFactor);
    }

    throw new UnsupportedServingConversionError(
        `Cannot convert ${requestedServingUnit} to ${storedServingUnit}`
    );
};

const scaleNutrients = (nutrients: Nutrients, ratio: number): Nutrients => ({
    macro: {
        calories: nutrients.macro.calories * ratio,
        protein: nutrients.macro.protein * ratio,
        carbs: nutrients.macro.carbs * ratio,
        fat: nutrients.macro.fat * ratio,
        ...(nutrients.macro.fiber === undefined ? {} : { fiber: nutrients.macro.fiber * ratio }),
        ...(nutrients.macro.sugar === undefined ? {} : { sugar: nutrients.macro.sugar * ratio }),
    },
    micro: {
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

const createDiaryValues = (
    userId: string,
    food: typeof FoodStorage.$inferSelect,
    input: DiaryServingInput
) => {
    const nutrients = food.nutrients as Nutrients;
    const storedMassFactor = massUnitFactors[food.servingUnit];
    const ratio = input.gramEquivalent === undefined
        ? getServingRatio(
            food.servingSize,
            food.servingUnit,
            input.servingSize,
            input.servingUnit
        )
        : storedMassFactor === undefined
            ? (() => {
                throw new UnsupportedServingConversionError(
                    `Cannot convert grams to ${food.servingUnit}`
                );
            })()
            : input.gramEquivalent / (Number(food.servingSize) * storedMassFactor);
    const scaledNutrients = scaleNutrients(nutrients, ratio);

    return {
        userId,
        foodId: food.id,
        mealType: input.mealType,
        diaryDate: input.diaryDate,
        quantity: input.servingSize.toString(),
        unit: input.servingUnit,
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

const fetchUsdaJson = async <Payload>(url: URL): Promise<Payload | null> => {
    const apiKey = process.env.USDA_API_KEY;
    if (!apiKey) {
        console.warn("USDA_API_KEY is not configured; using food storage fallback");
        return null;
    }

    url.searchParams.set("api_key", apiKey);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), USDA_TIMEOUT_MS);

    try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) {
            console.warn(`USDA food search returned ${response.status}; using food storage fallback`);
            return null;
        }

        return await response.json() as Payload;
    } catch (error) {
        console.warn("USDA food request failed; using food storage fallback", error);
        return null;
    } finally {
        clearTimeout(timeout);
    }
};

const searchUsdaFoods = async (query: string): Promise<MappedUsdaFood[]> => {
    const url = new URL(USDA_SEARCH_URL);
    url.searchParams.set("query", query);
    url.searchParams.set("pageSize", String(USDA_SEARCH_RESULT_LIMIT));

    const payload = await fetchUsdaJson<UsdaSearchResponse>(url);
    return payload?.foods
        ?.map(mapUsdaFood)
        .filter((food): food is MappedUsdaFood => food !== null) ?? [];
};

const getUsdaFoodById = async (fdcId: number): Promise<MappedUsdaFood | null> => {
    const url = new URL(`${USDA_FOOD_URL}/${fdcId}`);
    const food = await fetchUsdaJson<Parameters<typeof mapUsdaFood>[0]>(url);
    return food ? mapUsdaFood(food) : null;
};

const searchUsda = async (query: string): Promise<MappedUsdaFood | null> =>
    (await searchUsdaFoods(query))[0] ?? null;

const findGlobalFood = async (query: string) => {
    const [food] = await db
        .select()
        .from(FoodStorage)
        .where(and(
            ilike(FoodStorage.name, `%${escapeLikePattern(query)}%`),
            eq(FoodStorage.visibility, "public"),
            eq(FoodStorage.verification, "verified")
        ))
        .orderBy(desc(FoodStorage.updatedAt))
        .limit(1);

    return food ?? null;
};

const findAccessibleFoodById = async (userId: string, foodId: string) => {
    const [food] = await db
        .select()
        .from(FoodStorage)
        .where(and(
            eq(FoodStorage.id, foodId),
            or(
                eq(FoodStorage.createdBy, userId),
                and(
                    eq(FoodStorage.visibility, "public"),
                    eq(FoodStorage.verification, "verified")
                )
            )
        ))
        .limit(1);

    return food ?? null;
};

const searchAccessibleFoods = async (userId: string, query: string) => db
    .select()
    .from(FoodStorage)
    .where(and(
        ilike(FoodStorage.name, `%${escapeLikePattern(query)}%`),
        or(
            eq(FoodStorage.createdBy, userId),
            and(
                eq(FoodStorage.visibility, "public"),
                eq(FoodStorage.verification, "verified")
            )
        )
    ))
    .orderBy(desc(FoodStorage.updatedAt))
    .limit(STORED_SEARCH_RESULT_LIMIT);

const mapStoredFoodSearchResult = (
    food: typeof FoodStorage.$inferSelect
): FoodSearchResult => {
    const nutrients = food.nutrients as Nutrients;
    const servingSize = Number(food.servingSize);
    const servingOption = {
        id: food.servingUnit,
        label: food.servingUnit,
        servingSize,
        servingUnit: food.servingUnit,
        calories: nutrients.macro.calories,
    };

    return {
        id: food.id,
        source: "food_storage",
        name: food.name,
        brandname: food.brandname,
        foodCategory: food.foodCategory ?? "other",
        servingSize,
        servingUnit: food.servingUnit,
        servingLabel: servingOption.label,
        servingOptions: [servingOption],
        calories: nutrients.macro.calories,
        proteinGrams: nutrients.macro.protein,
        carbsGrams: nutrients.macro.carbs,
        fatGrams: nutrients.macro.fat,
    };
};

const mapUsdaFoodSearchResult = (food: MappedUsdaFood): FoodSearchResult => {
    const defaultOption = food.servingOptions[0]!;
    const nutrientRatio = defaultOption.gramsPerUnit * defaultOption.servingSize / 100;

    return {
        id: String(food.fdcId),
        source: "usda",
        name: food.name,
        brandname: food.brandname,
        foodCategory: food.foodCategory,
        servingSize: defaultOption.servingSize,
        servingUnit: defaultOption.servingUnit,
        servingLabel: defaultOption.label,
        servingOptions: food.servingOptions.map((option) => ({
            id: option.id,
            label: option.label,
            servingSize: option.servingSize,
            servingUnit: option.servingUnit,
            calories: option.calories,
        })),
        calories: defaultOption.calories,
        proteinGrams: food.nutrients.macro.protein * nutrientRatio,
        carbsGrams: food.nutrients.macro.carbs * nutrientRatio,
        fatGrams: food.nutrients.macro.fat * nutrientRatio,
    };
};

const addUsdaFoodToDiary = async (
    userId: string,
    usdaFood: MappedUsdaFood,
    input: DiaryServingInput
) => db.transaction(async (tx) => {
    const findExistingFood = async () => {
        const [food] = await tx
            .select()
            .from(FoodStorage)
            .where(and(
                eq(FoodStorage.barcode, usdaFood.barcode),
                eq(FoodStorage.visibility, "public"),
                eq(FoodStorage.verification, "verified")
            ))
            .limit(1);

        return food ?? null;
    };

    let food = await findExistingFood();
    if (!food) {
        const insertedFoods = await tx
            .insert(FoodStorage)
            .values({
                name: usdaFood.name,
                brandname: usdaFood.brandname,
                barcode: usdaFood.barcode,
                foodCategory: usdaFood.foodCategory,
                source: "admin",
                verification: "verified",
                createdBy: userId,
                visibility: "public",
                nutrients: usdaFood.nutrients,
                servingUnit: usdaFood.servingUnit,
                servingSize: usdaFood.servingSize.toString(),
            })
            .onConflictDoNothing({ target: FoodStorage.barcode })
            .returning();
        food = insertedFoods[0] ?? null;
    }

    food ??= await findExistingFood();
    if (!food) {
        throw new Error("Could not persist USDA food");
    }

    const [diaryEntry] = await tx
        .insert(foodDiary)
        .values(createDiaryValues(userId, food, input))
        .returning();

    if (!diaryEntry) {
        throw new Error("Could not persist food diary entry");
    }

    return {
        source: "usda" as const,
        food,
        diaryEntry,
    };
});

export const searchFoodOptions = async (userId: string, query: string) => {
    const [storedFoods, usdaFoods] = await Promise.all([
        searchAccessibleFoods(userId, query),
        searchUsdaFoods(query),
    ]);
    const results = [
        ...usdaFoods.map(mapUsdaFoodSearchResult),
        ...storedFoods.map(mapStoredFoodSearchResult),
    ];
    const uniqueResults = new Map<string, FoodSearchResult>();

    results.forEach((result) => {
        const key = `${result.name.toLowerCase()}::${result.brandname?.toLowerCase() ?? ""}`;
        if (!uniqueResults.has(key)) {
            uniqueResults.set(key, result);
        }
    });

    return [...uniqueResults.values()];
};

export const addSelectedFoodToDiary = async (
    userId: string,
    input: AddSelectedFoodInput
) => {
    if (input.food.source === "food_storage") {
        const food = await findAccessibleFoodById(userId, input.food.id);
        if (!food) {
            throw new FoodNotFoundError("Selected food was not found");
        }

        const [diaryEntry] = await db
            .insert(foodDiary)
            .values(createDiaryValues(userId, food, input))
            .returning();

        if (!diaryEntry) {
            throw new Error("Could not persist food diary entry");
        }

        return {
            source: "food_storage" as const,
            food,
            diaryEntry,
        };
    }

    const fdcId = Number(input.food.id);
    if (!Number.isInteger(fdcId) || fdcId <= 0) {
        throw new FoodNotFoundError("Selected USDA food was not found");
    }

    const food = await getUsdaFoodById(fdcId);
    if (!food) {
        throw new FoodNotFoundError("Selected USDA food was not found");
    }

    const servingOption = input.servingOptionId
        ? food.servingOptions.find((option) =>
            option.id === input.servingOptionId && option.servingUnit === input.servingUnit
        )
        : undefined;
    if (input.servingUnit !== "g" && !servingOption) {
        throw new UnsupportedServingConversionError(
            `Selected ${input.servingUnit} serving is unavailable`
        );
    }

    return addUsdaFoodToDiary(userId, food, {
        ...input,
        ...(servingOption
            ? { gramEquivalent: input.servingSize * servingOption.gramsPerUnit }
            : {}),
    });
};

export const searchAndAddFoodToDiary = async (
    userId: string,
    input: SearchAddInput
) => {
    const usdaFood = await searchUsda(input.query);
    if (usdaFood) {
        return addUsdaFoodToDiary(userId, usdaFood, input);
    }

    const food = await findGlobalFood(input.query);
    if (!food) {
        throw new FoodNotFoundError("Food was not found in USDA or food storage");
    }

    const [diaryEntry] = await db
        .insert(foodDiary)
        .values(createDiaryValues(userId, food, input))
        .returning();

    if (!diaryEntry) {
        throw new Error("Could not persist food diary entry");
    }

    return {
        source: "food_storage" as const,
        food,
        diaryEntry,
    };
};
