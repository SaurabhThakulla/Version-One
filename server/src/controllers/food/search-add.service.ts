import { and, desc, eq, ilike, or } from "drizzle-orm";
import { db } from "../../db/index.js";
import { FoodStorage, foodDiary } from "../../db/food.schema.js";
import { mapOpenFoodFactsProduct } from "./search-add.mapper.js";
import type {
    AddSelectedFoodInput,
    FoodSearchResult,
    MappedOpenFoodFactsFood,
    Nutrients,
    OpenFoodFactsProductResponse,
    OpenFoodFactsSearchResponse,
    SearchAddInput,
    ServingUnit,
} from "./search-add.types.js";

const OPEN_FOOD_FACTS_PRODUCT_URL = "https://world.openfoodfacts.org/api/v2/product";
const OPEN_FOOD_FACTS_SEARCH_URL = "https://world.openfoodfacts.org/cgi/search.pl";
const OPEN_FOOD_FACTS_TIMEOUT_MS = 5000;
const OPEN_FOOD_FACTS_SEARCH_RESULT_LIMIT = 12;
const STORED_SEARCH_RESULT_LIMIT = 8;
const DEFAULT_USER_AGENT = "AURA/1.0 (contact: aura-app)";
const GRAM_SERVING_SIZE = 100;

const massUnitFactors: Partial<Record<ServingUnit, number>> = {
    g: 1,
    kg: 1000,
    oz: 28.349523125,
    lb: 453.59237,
};

export class FoodNotFoundError extends Error {}
export class UnsupportedServingConversionError extends Error {}

export type DiaryServingInput = Omit<SearchAddInput, "query">;
type DiaryFood = Pick<
    typeof FoodStorage.$inferSelect,
    "id" | "name" | "img" | "nutrients" | "servingSize" | "servingUnit"
>;

const escapeLikePattern = (value: string) => value.replace(/[\\%_]/g, "\\$&");

const getOpenFoodFactsUserAgent = () =>
    process.env.OPEN_FOOD_FACTS_USER_AGENT?.trim() || DEFAULT_USER_AGENT;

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

export const createDiaryValues = (
    userId: string,
    food: DiaryFood,
    input: DiaryServingInput
) => {
    const nutrients = food.nutrients as Nutrients;
    const ratio = getServingRatio(
        food.servingSize,
        food.servingUnit,
        input.servingSize,
        input.servingUnit
    );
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

const fetchOpenFoodFactsJson = async <Payload>(url: URL): Promise<Payload | null> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), OPEN_FOOD_FACTS_TIMEOUT_MS);

    try {
        const response = await fetch(url, {
            signal: controller.signal,
            headers: {
                "User-Agent": getOpenFoodFactsUserAgent(),
            },
        });

        if (!response.ok) {
            console.warn(`Open Food Facts returned ${response.status}; using food storage fallback`);
            return null;
        }

        return await response.json() as Payload;
    } catch (error) {
        console.warn("Open Food Facts request failed; using food storage fallback", error);
        return null;
    } finally {
        clearTimeout(timeout);
    }
};

const searchOpenFoodFacts = async (query: string): Promise<MappedOpenFoodFactsFood[]> => {
    const url = new URL(OPEN_FOOD_FACTS_SEARCH_URL);
    url.searchParams.set("search_terms", query);
    url.searchParams.set("search_simple", "1");
    url.searchParams.set("action", "process");
    url.searchParams.set("json", "1");
    url.searchParams.set("page_size", String(OPEN_FOOD_FACTS_SEARCH_RESULT_LIMIT));
    url.searchParams.set("fields", [
        "code",
        "product_name",
        "product_name_en",
        "generic_name",
        "brands",
        "image_url",
        "image_front_url",
        "categories",
        "categories_tags",
        "nutriments",
        "serving_quantity",
        "serving_quantity_unit",
        "serving_size",
        "product_quantity",
        "product_quantity_unit",
    ].join(","));

    const payload = await fetchOpenFoodFactsJson<OpenFoodFactsSearchResponse>(url);
    return payload?.products
        ?.map(mapOpenFoodFactsProduct)
        .filter((food): food is MappedOpenFoodFactsFood => food !== null) ?? [];
};

const getOpenFoodFactsByBarcode = async (barcode: string): Promise<MappedOpenFoodFactsFood | null> => {
    const url = new URL(`${OPEN_FOOD_FACTS_PRODUCT_URL}/${barcode}.json`);
    url.searchParams.set("fields", [
        "code",
        "product_name",
        "product_name_en",
        "generic_name",
        "brands",
        "image_url",
        "image_front_url",
        "categories",
        "categories_tags",
        "nutriments",
        "serving_quantity",
        "serving_quantity_unit",
        "serving_size",
        "product_quantity",
        "product_quantity_unit",
    ].join(","));

    const payload = await fetchOpenFoodFactsJson<OpenFoodFactsProductResponse>(url);
    if (payload?.status !== 1 || !payload.product) {
        return null;
    }

    return mapOpenFoodFactsProduct(payload.product);
};

const searchOpenFoodFactsFirst = async (query: string): Promise<MappedOpenFoodFactsFood | null> =>
    (await searchOpenFoodFacts(query))[0] ?? null;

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

const findAccessibleFoodByBarcode = async (userId: string, barcode: string) => {
    const [food] = await db
        .select()
        .from(FoodStorage)
        .where(and(
            eq(FoodStorage.barcode, barcode),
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
    const defaultServingSize = Number(food.servingSize);
    const servingSize = Number.isFinite(defaultServingSize) && defaultServingSize > 0
        ? defaultServingSize
        : GRAM_SERVING_SIZE;
    const servingUnit = food.servingUnit;
    const servingOption = {
        id: servingUnit,
        label: `${servingSize}${servingUnit}`,
        servingSize,
        servingUnit,
        calories: nutrients.macro.calories,
    };

    return {
        id: food.id,
        source: "food_storage",
        name: food.name,
        brandname: food.brandname,
        foodCategory: food.foodCategory ?? "other",
        servingSize,
        servingUnit,
        servingLabel: servingOption.label,
        servingOptions: [servingOption],
        calories: nutrients.macro.calories,
        proteinGrams: nutrients.macro.protein,
        carbsGrams: nutrients.macro.carbs,
        fatGrams: nutrients.macro.fat,
    };
};

const mapOpenFoodFactsSearchResult = (food: MappedOpenFoodFactsFood): FoodSearchResult => {
    const defaultOption = food.servingOptions[0] ?? {
        id: food.servingUnit,
        label: `${food.servingSize}${food.servingUnit}`,
        servingSize: food.servingSize,
        servingUnit: food.servingUnit,
        calories: food.nutrients.macro.calories,
    };

    return {
        id: food.barcode,
        source: "open_food_facts",
        name: food.name,
        brandname: food.brandname,
        foodCategory: food.foodCategory,
        servingSize: defaultOption.servingSize,
        servingUnit: defaultOption.servingUnit,
        servingLabel: defaultOption.label,
        servingOptions: food.servingOptions,
        calories: defaultOption.calories,
        proteinGrams: food.nutrients.macro.protein,
        carbsGrams: food.nutrients.macro.carbs,
        fatGrams: food.nutrients.macro.fat,
    };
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
            .limit(1);

        return food ?? null;
    };

    let food = await findExistingFood();
    if (!food) {
        const insertedFoods = await tx
            .insert(FoodStorage)
            .values({
                name: openFood.name,
                brandname: openFood.brandname,
                img: openFood.img,
                barcode: openFood.barcode,
                foodCategory: openFood.foodCategory,
                source: "admin",
                verification: "verified",
                createdBy: userId,
                visibility: "public",
                nutrients: openFood.nutrients,
                servingUnit: openFood.servingUnit,
                servingSize: openFood.servingSize.toString(),
            })
            .onConflictDoNothing({ target: FoodStorage.barcode })
            .returning();
        food = insertedFoods[0] ?? null;
    }

    food ??= await findExistingFood();
    if (!food) {
        throw new Error("Could not persist Open Food Facts food");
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

    const openFood = await getOpenFoodFactsByBarcode(selection.id);
    if (!openFood) {
        throw new FoodNotFoundError("Selected Open Food Facts product was not found");
    }

    return saveOpenFoodFactsFoodToStorage(userId, openFood);
};

const addOpenFoodFactsFoodToDiary = async (
    userId: string,
    openFood: MappedOpenFoodFactsFood,
    input: DiaryServingInput
) => {
    const food = await saveOpenFoodFactsFoodToStorage(userId, openFood);
    const [diaryEntry] = await db
        .insert(foodDiary)
        .values(createDiaryValues(userId, food, input))
        .returning();

    if (!diaryEntry) {
        throw new Error("Could not persist food diary entry");
    }

    return {
        source: "open_food_facts" as const,
        food,
        diaryEntry,
    };
};

export const searchFoodOptions = async (userId: string, query: string) => {
    const storedFoods = await searchAccessibleFoods(userId, query);
    if (storedFoods.length > 0) {
        return storedFoods.map(mapStoredFoodSearchResult);
    }

    return (await searchOpenFoodFacts(query)).map(mapOpenFoodFactsSearchResult);
};

export const lookupFoodByBarcode = async (userId: string, barcode: string) => {
    const existingFood = await findAccessibleFoodByBarcode(userId, barcode);
    if (existingFood) {
        return {
            source: "food_storage" as const,
            food: existingFood,
        };
    }

    const openFood = await getOpenFoodFactsByBarcode(barcode);
    if (!openFood) {
        throw new FoodNotFoundError("Product not found. Please create custom food.");
    }

    return {
        source: "open_food_facts" as const,
        food: await saveOpenFoodFactsFoodToStorage(userId, openFood),
    };
};

export const addSelectedFoodToDiary = async (
    userId: string,
    input: AddSelectedFoodInput
) => {
    const food = await resolveSelectedFood(userId, input.food);
    const [diaryEntry] = await db
        .insert(foodDiary)
        .values(createDiaryValues(userId, food, input))
        .returning();

    if (!diaryEntry) {
        throw new Error("Could not persist food diary entry");
    }

    return {
        source: input.food.source,
        food,
        diaryEntry,
    };
};

export const searchAndAddFoodToDiary = async (
    userId: string,
    input: SearchAddInput
) => {
    const storedFood = await findGlobalFood(input.query);
    if (storedFood) {
        const [diaryEntry] = await db
            .insert(foodDiary)
            .values(createDiaryValues(userId, storedFood, input))
            .returning();

        if (!diaryEntry) {
            throw new Error("Could not persist food diary entry");
        }

        return {
            source: "food_storage" as const,
            food: storedFood,
            diaryEntry,
        };
    }

    const openFood = await searchOpenFoodFactsFirst(input.query);
    if (!openFood) {
        throw new FoodNotFoundError("Food was not found in Open Food Facts or food storage");
    }

    return addOpenFoodFactsFoodToDiary(userId, openFood, input);
};
