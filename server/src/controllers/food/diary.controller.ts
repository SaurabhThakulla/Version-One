import express from "express";
import type { Request, Response } from "express";
import { and, asc, desc, eq, gte, lte, or } from "drizzle-orm";
import { z, ZodError } from "zod";

import { db } from "../../db/index.js";
import {
    customMealItems,
    customMeals,
    FoodStorage,
    foodDiary,
    userNutritionGoals,
} from "../../db/food.schema.js";
import {
    insertCustomMealItemSchema,
    insertCustomMealSchema,
    insertFoodDiarySchema,
    insertNutritionGoalSchema,
    setCalorieGoalSchema,
    updateCustomMealItemSchema,
    updateCustomMealSchema,
    updateFoodDiarySchema,
} from "../../utils/food.validation.js";
import { parseUuidParam } from "../../utils/params.zod.js";
import { claimMutation, readClientMutationId } from "../../utils/idempotency.js";
import { syncUserDailyStreakInTransaction } from "../../services/user-streak.service.js";
import {
    createDiaryValues,
    FoodNotFoundError,
    resolveSelectedFood,
    UnsupportedServingConversionError,
} from "./search-add.service.js";
import { servingUnits } from "./search-add.types.js";
import { convertMassToGrams } from "./serving-options.js";
import { getRequestDateKey } from "../../utils/task-security.js";
import {
    GLOBAL_DAILY_NUTRIENT_TARGETS,
    NUTRIENT_TARGET_KEYS,
    resolveNutrientTargets,
    type GlobalDailyNutrientTargetKey,
} from "../../constants/nutrition-targets.js";

export const diaryRouter = express.Router();

type DiaryParams = {
    diaryId: string;
};

type MealParams = {
    mealId: string;
};

type MealItemParams = MealParams & {
    itemId: string;
};

type NutrientSnapshot = {
    name?: string;
    ingredients?: Array<{
        name: string;
        quantity: number;
        unit: string;
    }>;
    macro?: {
        calories?: number;
        protein?: number;
        carbs?: number;
        fat?: number;
        saturatedFat?: number;
        transFat?: number;
    };
    micro?: {
        cholesterol?: number;
        [key: string]: number | undefined;
    };
};

const dateQuerySchema = z.object({
    date: z.string().date().optional(),
});

const loggedDatesQuerySchema = z.object({
    startDate: z.string().date(),
    endDate: z.string().date(),
}).refine((query) => query.startDate <= query.endDate, {
    message: "Invalid date range",
});

const selectedFoodSchema = z.discriminatedUnion("source", [
    z.object({
        source: z.literal("open_food_facts"),
        id: z.string().trim().min(4).max(50).regex(/^\d+$/),
    }),
    z.object({
        source: z.literal("food_storage"),
        id: z.string().uuid(),
    }),
]);

const customMealIngredientSchema = z.object({
    food: selectedFoodSchema,
    quantity: z.number().positive(),
    unit: z.enum(servingUnits),
    servingOptionId: z.string().uuid().optional(),
});

const createCompositeMealSchema = insertCustomMealSchema.extend({
    items: z.array(customMealIngredientSchema).max(30).optional().default([]),
});

const logCustomMealSchema = z.object({
    mealType: z.enum(["breakfast", "lunch", "dinner", "snack"]),
    diaryDate: z.string().date(),
});

const legacyDiarySchema = z.object({
    name: z.string().trim().min(1).max(100),
    calories: z.number().min(0),
    proteinGrams: z.number().min(0).default(0),
    carbsGrams: z.number().min(0).default(0),
    fatGrams: z.number().min(0).default(0),
    // Extra nutrients an AI estimate (photo or text scan) provides; kept so the
    // logged food carries its full profile instead of only calories + P/C/F.
    fiberGrams: z.number().min(0).optional(),
    sugarGrams: z.number().min(0).optional(),
    sodiumMg: z.number().min(0).optional(),
    saturatedFatGrams: z.number().min(0).optional(),
    transFatGrams: z.number().min(0).optional(),
    cholesterolMg: z.number().min(0).optional(),
    potassiumMg: z.number().min(0).optional(),
    calciumMg: z.number().min(0).optional(),
    ironMg: z.number().min(0).optional(),
    vitaminAMcg: z.number().min(0).optional(),
    vitaminCMg: z.number().min(0).optional(),
    vitaminDMcg: z.number().min(0).optional(),
    vitaminB12Mcg: z.number().min(0).optional(),
    // The actual serving this entry represents. When omitted, the entry falls
    // back to the historical "100 g" default. The calories/macros above are
    // taken as the totals for this serving and are not rescaled.
    quantity: z.number().positive().optional(),
    unit: z.enum(servingUnits).optional(),
    date: z.string().date().optional(),
    mealType: z.enum(["breakfast", "lunch", "dinner", "snack"]).default("snack"),
});

const getTodayKey = () => new Date().toISOString().slice(0, 10);
const toNumber = (value: string | number | null | undefined) => Number(value ?? 0);
const toDateKey = (value: string | Date) => (
    value instanceof Date ? value.toISOString().slice(0, 10) : value
);

const getDiaryDate = (value?: string) => value ?? getTodayKey();

const getAccessibleFood = async (userId: string, foodId: string) => {
    const [food] = await db
        .select()
        .from(FoodStorage)
        .where(and(
            eq(FoodStorage.id, foodId),
            or(
                eq(FoodStorage.createdBy, userId),
                and(
                    eq(FoodStorage.visibility, "public"),
                    or(
                        eq(FoodStorage.verification, "verified"),
                        eq(FoodStorage.source, "open_food_facts")
                    )
                )
            )
        ))
        .limit(1);

    return food ?? null;
};

const getDiaryMeals = async (userId: string, diaryDate: string) => {
    const entries = await db
        .select({
            id: foodDiary.id,
            foodId: foodDiary.foodId,
            foodName: FoodStorage.name,
            verification: FoodStorage.verification,
            mealType: foodDiary.mealType,
            diaryDate: foodDiary.diaryDate,
            quantity: foodDiary.quantity,
            unit: foodDiary.unit,
            servingOptionId: foodDiary.servingOptionId,
            calculatedGrams: foodDiary.calculatedGrams,
            calories: foodDiary.calories,
            protein: foodDiary.protein,
            carbs: foodDiary.carbs,
            fat: foodDiary.fat,
            nutrientsSnapshot: foodDiary.nutrientsSnapshot,
            createdAt: foodDiary.createdAt,
            updatedAt: foodDiary.updatedAt,
        })
        .from(foodDiary)
        .leftJoin(FoodStorage, eq(foodDiary.foodId, FoodStorage.id))
        .where(and(eq(foodDiary.userId, userId), eq(foodDiary.diaryDate, diaryDate)))
        .orderBy(asc(foodDiary.createdAt));

    return entries.map((entry) => {
        const snapshot = entry.nutrientsSnapshot as NutrientSnapshot;

        return {
            id: entry.id,
            foodId: entry.foodId,
            name: entry.foodName ?? snapshot.name ?? "Custom food",
            mealType: entry.mealType,
            diaryDate: entry.diaryDate,
            quantity: toNumber(entry.quantity),
            unit: entry.unit,
            servingOptionId: entry.servingOptionId,
            calculatedGrams: entry.calculatedGrams === null
                ? null
                : toNumber(entry.calculatedGrams),
            calories: toNumber(entry.calories),
            proteinGrams: toNumber(entry.protein),
            carbsGrams: toNumber(entry.carbs),
            fatGrams: toNumber(entry.fat),
            ingredients: snapshot.ingredients ?? [],
            nutrientsSnapshot: entry.nutrientsSnapshot,
            verification: entry.verification,
            isVerified: entry.verification === "verified",
            createdAt: entry.createdAt,
            updatedAt: entry.updatedAt,
        };
    });
};

// Logging a meal makes the meal_log challenge *claimable*; it does not pay it
// out. The Aura is collected by the user from the challenges screen, or swept
// once the day closes. See sweepUncollectedAura().
const getDiaryPayload = async (
    userId: string,
    diaryDate: string,
    message: string
) => ({
    success: true,
    message,
    date: diaryDate,
    meals: await getDiaryMeals(userId, diaryDate),
});

const getLatestNutritionGoal = async (userId: string, date: string) => {
    const [goal] = await db
        .select()
        .from(userNutritionGoals)
        .where(and(
            eq(userNutritionGoals.userId, userId),
            lte(userNutritionGoals.effectiveDate, date)
        ))
        .orderBy(desc(userNutritionGoals.effectiveDate))
        .limit(1);

    return goal ?? null;
};

// Writes the extended nutrient targets onto a goal row. An omitted nutrient
// carries forward whatever the user already had - the same way protein, carbs
// and fat inherit - and an explicit null drops back to the app-wide default.
const buildNutrientTargetColumns = (
    overrides: Partial<Record<GlobalDailyNutrientTargetKey, number | null | undefined>> | undefined,
    inheritedGoal: typeof userNutritionGoals.$inferSelect | null
) => {
    const columns: Partial<Record<GlobalDailyNutrientTargetKey, string | null>> = {};

    NUTRIENT_TARGET_KEYS.forEach((key) => {
        const override = overrides?.[key];

        if (override !== undefined) {
            columns[key] = override === null ? null : override.toString();
            return;
        }

        const inherited = inheritedGoal?.[key];
        columns[key] = inherited === null || inherited === undefined ? null : String(inherited);
    });

    return columns;
};

export const getNutritionSummaryPayload = async (userId: string, date = getTodayKey()) => {
    const meals = await getDiaryMeals(userId, date);
    const goal = await getLatestNutritionGoal(userId, date);
    const nutrientTargets = resolveNutrientTargets(goal);

    return {
        success: true,
        message: "Fetched nutrition summary",
        date,
        caloriesConsumed: meals.reduce((sum, meal) => sum + meal.calories, 0),
        calorieGoal: toNumber(goal?.calories),
        proteinGrams: meals.reduce((sum, meal) => sum + meal.proteinGrams, 0),
        carbsGrams: meals.reduce((sum, meal) => sum + meal.carbsGrams, 0),
        fatGrams: meals.reduce((sum, meal) => sum + meal.fatGrams, 0),
        proteinGoal: toNumber(goal?.protein),
        carbsGoal: toNumber(goal?.carbs),
        fatGoal: toNumber(goal?.fat),
        saturatedFatGoal: nutrientTargets.saturatedFat,
        transFatGoal: nutrientTargets.transFat,
        cholesterolGoal: nutrientTargets.cholesterol,
        // The targets in force for this user, and the defaults they fall back
        // to - the goal sheet needs both to show a value as a placeholder
        // rather than an edit.
        nutrientTargets,
        globalNutrientTargets: GLOBAL_DAILY_NUTRIENT_TARGETS,
    };
};

const parseDiaryPayload = (body: unknown) => {
    const canonical = insertFoodDiarySchema.safeParse(body);
    if (canonical.success) {
        return canonical.data;
    }

    const legacy = legacyDiarySchema.parse(body);
    // Use the real serving when provided; otherwise keep the legacy 100 g
    // default. Calories/macros are the totals for this serving as given.
    const quantity = legacy.quantity ?? 100;
    const unit = legacy.unit ?? ("g" as const);
    const calculatedGrams = convertMassToGrams(quantity, unit) ?? (legacy.unit ? null : 100);
    return {
        foodId: undefined,
        mealType: legacy.mealType,
        diaryDate: getDiaryDate(legacy.date),
        quantity,
        unit,
        servingOptionId: undefined,
        calculatedGrams,
        calories: legacy.calories,
        protein: legacy.proteinGrams,
        carbs: legacy.carbsGrams,
        fat: legacy.fatGrams,
        nutrientsSnapshot: {
            name: legacy.name,
            macro: {
                calories: legacy.calories,
                protein: legacy.proteinGrams,
                carbs: legacy.carbsGrams,
                fat: legacy.fatGrams,
                ...(legacy.fiberGrams === undefined ? {} : { fiber: legacy.fiberGrams }),
                ...(legacy.sugarGrams === undefined ? {} : { sugar: legacy.sugarGrams }),
                ...(legacy.saturatedFatGrams === undefined ? {} : { saturatedFat: legacy.saturatedFatGrams }),
                ...(legacy.transFatGrams === undefined ? {} : { transFat: legacy.transFatGrams }),
            },
            micro: {
                ...(legacy.sodiumMg === undefined ? {} : { sodium: legacy.sodiumMg }),
                ...(legacy.cholesterolMg === undefined ? {} : { cholesterol: legacy.cholesterolMg }),
                ...(legacy.potassiumMg === undefined ? {} : { potassium: legacy.potassiumMg }),
                ...(legacy.calciumMg === undefined ? {} : { calcium: legacy.calciumMg }),
                ...(legacy.ironMg === undefined ? {} : { iron: legacy.ironMg }),
                ...(legacy.vitaminAMcg === undefined ? {} : { vitaminA: legacy.vitaminAMcg }),
                ...(legacy.vitaminCMg === undefined ? {} : { vitaminC: legacy.vitaminCMg }),
                ...(legacy.vitaminDMcg === undefined ? {} : { vitaminD: legacy.vitaminDMcg }),
                ...(legacy.vitaminB12Mcg === undefined ? {} : { vitaminB12: legacy.vitaminB12Mcg }),
            },
        },
    };
};

const getOwnedCustomMeal = async (userId: string, mealId: string) => {
    const [meal] = await db
        .select()
        .from(customMeals)
        .where(and(eq(customMeals.id, mealId), eq(customMeals.userId, userId)))
        .limit(1);

    return meal ?? null;
};

const getCustomMealPayload = async (meal: typeof customMeals.$inferSelect) => {
    const items = await db
        .select({
            id: customMealItems.id,
            foodId: customMealItems.foodId,
            quantity: customMealItems.quantity,
            unit: customMealItems.unit,
            servingOptionId: customMealItems.servingOptionId,
            calculatedGrams: customMealItems.calculatedGrams,
            foodName: FoodStorage.name,
            nutrients: FoodStorage.nutrients,
            servingSize: FoodStorage.servingSize,
            servingUnit: FoodStorage.servingUnit,
        })
        .from(customMealItems)
        .innerJoin(FoodStorage, eq(customMealItems.foodId, FoodStorage.id))
        .where(eq(customMealItems.mealId, meal.id));

    const normalizedItems = await Promise.all(items.map(async (item) => {
        const diaryValues = await createDiaryValues(meal.userId, {
            id: item.foodId,
            name: item.foodName,
            nutrients: item.nutrients,
            servingSize: item.servingSize,
            servingUnit: item.servingUnit,
        }, {
            quantity: toNumber(item.quantity),
            servingUnit: item.unit,
            ...(item.servingOptionId ? { servingOptionId: item.servingOptionId } : {}),
            mealType: "snack",
            diaryDate: getTodayKey(),
        });

        return {
            id: item.id,
            foodId: item.foodId,
            foodName: item.foodName,
            quantity: toNumber(item.quantity),
            unit: item.unit,
            servingOptionId: item.servingOptionId,
            calculatedGrams: item.calculatedGrams === null
                ? toNumber(diaryValues.calculatedGrams)
                : toNumber(item.calculatedGrams),
            calories: toNumber(diaryValues.calories),
            proteinGrams: toNumber(diaryValues.protein),
            carbsGrams: toNumber(diaryValues.carbs),
            fatGrams: toNumber(diaryValues.fat),
        };
    }));

    return {
        ...meal,
        items: normalizedItems,
        calories: normalizedItems.reduce((sum, item) => sum + item.calories, 0),
        proteinGrams: normalizedItems.reduce((sum, item) => sum + item.proteinGrams, 0),
        carbsGrams: normalizedItems.reduce((sum, item) => sum + item.carbsGrams, 0),
        fatGrams: normalizedItems.reduce((sum, item) => sum + item.fatGrams, 0),
    };
};

diaryRouter.get("/diary", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const query = dateQuerySchema.parse(req.query);
        const diaryDate = getDiaryDate(query.date);

        return res.status(200).json(await getDiaryPayload(userId, diaryDate, "Fetched food diary"));
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid date" });
        }

        console.error("Failed to fetch food diary:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch food diary" });
    }
});

diaryRouter.get("/diary/logged-dates", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const query = loggedDatesQuerySchema.parse(req.query);
        const entries = await db
            .select({ diaryDate: foodDiary.diaryDate })
            .from(foodDiary)
            .where(and(
                eq(foodDiary.userId, userId),
                gte(foodDiary.diaryDate, query.startDate),
                lte(foodDiary.diaryDate, query.endDate)
            ))
            .orderBy(asc(foodDiary.diaryDate));
        const dates = Array.from(new Set(entries.map((entry) => toDateKey(entry.diaryDate))));

        return res.status(200).json({
            success: true,
            message: "Fetched logged diary dates",
            startDate: query.startDate,
            endDate: query.endDate,
            dates,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid date range" });
        }

        console.error("Failed to fetch logged food diary dates:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch logged food diary dates",
        });
    }
});

diaryRouter.post("/diary", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const parsed = parseDiaryPayload(req.body);
        const clientMutationId = readClientMutationId(req.body);

        if (parsed.foodId && !await getAccessibleFood(userId, parsed.foodId)) {
            return res.status(404).json({ success: false, message: "Food not found" });
        }

        await db.transaction(async (tx) => {
            const executor = tx as unknown as typeof db;
            const isNew = await claimMutation(executor, userId, clientMutationId);

            // Skip the insert when this offline log has already been synced.
            if (!isNew) {
                return;
            }

            await tx.insert(foodDiary).values({
                userId,
                foodId: parsed.foodId ?? null,
                mealType: parsed.mealType,
                diaryDate: parsed.diaryDate,
                quantity: parsed.quantity.toString(),
                unit: parsed.unit,
                servingOptionId: parsed.servingOptionId ?? null,
                calculatedGrams: parsed.calculatedGrams?.toString() ?? null,
                calories: parsed.calories.toString(),
                protein: parsed.protein.toString(),
                carbs: parsed.carbs.toString(),
                fat: parsed.fat.toString(),
                nutrientsSnapshot: parsed.nutrientsSnapshot,
            });

            await syncUserDailyStreakInTransaction(executor, userId, parsed.diaryDate);
        });

        return res
            .status(201)
            .json(await getDiaryPayload(userId, parsed.diaryDate, "Food added to diary"));
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to add food diary entry:", error);
        return res.status(500).json({ success: false, message: "Failed to add food diary entry" });
    }
});

diaryRouter.put("/diary/:diaryId", async (req: Request<DiaryParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
        const diaryId = parseUuidParam(req.params.diaryId);
        if (!diaryId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const parsed = updateFoodDiarySchema.parse(req.body);
        const [entry] = await db
            .select()
            .from(foodDiary)
            .where(and(eq(foodDiary.id, diaryId), eq(foodDiary.userId, userId)))
            .limit(1);

        if (!entry) {
            return res.status(404).json({ success: false, message: "Diary entry not found" });
        }

        if (parsed.foodId && !await getAccessibleFood(userId, parsed.foodId)) {
            return res.status(404).json({ success: false, message: "Food not found" });
        }

        const updates: Partial<typeof foodDiary.$inferInsert> = {
            updatedAt: new Date(),
        };
        if (parsed.foodId !== undefined) updates.foodId = parsed.foodId;
        if (parsed.mealType !== undefined) updates.mealType = parsed.mealType;
        if (parsed.diaryDate !== undefined) updates.diaryDate = parsed.diaryDate;
        if (parsed.quantity !== undefined) updates.quantity = parsed.quantity.toString();
        if (parsed.unit !== undefined) updates.unit = parsed.unit;
        if (parsed.servingOptionId !== undefined) {
            updates.servingOptionId = parsed.servingOptionId;
        }
        if (parsed.calculatedGrams !== undefined) {
            updates.calculatedGrams = parsed.calculatedGrams.toString();
        }
        if (parsed.calories !== undefined) updates.calories = parsed.calories.toString();
        if (parsed.protein !== undefined) updates.protein = parsed.protein.toString();
        if (parsed.carbs !== undefined) updates.carbs = parsed.carbs.toString();
        if (parsed.fat !== undefined) updates.fat = parsed.fat.toString();
        if (parsed.nutrientsSnapshot !== undefined) {
            updates.nutrientsSnapshot = parsed.nutrientsSnapshot;
        }

        const diaryDate = parsed.diaryDate ?? entry.diaryDate;
        await db.transaction(async (tx) => {
            const executor = tx as unknown as typeof db;
            await tx
                .update(foodDiary)
                .set(updates)
                .where(and(eq(foodDiary.id, diaryId), eq(foodDiary.userId, userId)));

            await syncUserDailyStreakInTransaction(executor, userId, entry.diaryDate);
            if (diaryDate !== entry.diaryDate) {
                await syncUserDailyStreakInTransaction(executor, userId, diaryDate);
            }
        });

        return res
            .status(200)
            .json(await getDiaryPayload(userId, diaryDate, "Food diary entry updated"));
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to update food diary entry:", error);
        return res.status(500).json({ success: false, message: "Failed to update food diary entry" });
    }
});

diaryRouter.delete("/diary/:diaryId", async (req: Request<DiaryParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
        const diaryId = parseUuidParam(req.params.diaryId);
        if (!diaryId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const [entry] = await db
            .select({ diaryDate: foodDiary.diaryDate })
            .from(foodDiary)
            .where(and(eq(foodDiary.id, diaryId), eq(foodDiary.userId, userId)))
            .limit(1);

        if (!entry) {
            return res.status(404).json({ success: false, message: "Diary entry not found" });
        }

        await db.transaction(async (tx) => {
            await tx
                .delete(foodDiary)
                .where(and(eq(foodDiary.id, diaryId), eq(foodDiary.userId, userId)));
            await syncUserDailyStreakInTransaction(
                tx as unknown as typeof db,
                userId,
                entry.diaryDate
            );
        });

        return res
            .status(200)
            .json(await getDiaryPayload(userId, entry.diaryDate, "Food removed from diary"));
    } catch (error) {
        console.error("Failed to delete food diary entry:", error);
        return res.status(500).json({ success: false, message: "Failed to delete food diary entry" });
    }
});

diaryRouter.get("/nutrition-summary", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const query = dateQuerySchema.parse(req.query);
        const date = getDiaryDate(query.date);

        return res.status(200).json(await getNutritionSummaryPayload(userId, date));
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid date" });
        }

        console.error("Failed to fetch nutrition summary:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch nutrition summary" });
    }
});

diaryRouter.get("/nutrition-goal", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const query = dateQuerySchema.parse(req.query);
        const date = getDiaryDate(query.date);
        const goal = await getLatestNutritionGoal(userId, date);

        return res.status(200).json({
            success: true,
            message: "Fetched nutrition goal",
            date,
            goal,
            nutrientTargets: resolveNutrientTargets(goal),
            globalNutrientTargets: GLOBAL_DAILY_NUTRIENT_TARGETS,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid date" });
        }

        console.error("Failed to fetch nutrition goal:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch nutrition goal" });
    }
});

diaryRouter.put("/nutrition-goal", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const parsed = insertNutritionGoalSchema.parse(req.body);
        const [existingGoal] = await db
            .select()
            .from(userNutritionGoals)
            .where(and(
                eq(userNutritionGoals.userId, userId),
                eq(userNutritionGoals.effectiveDate, parsed.effectiveDate)
            ))
            .limit(1);
        const inheritedGoal = existingGoal ?? await getLatestNutritionGoal(
            userId,
            parsed.effectiveDate
        );

        const values = {
            calories: parsed.calories.toString(),
            protein: (parsed.protein ?? toNumber(inheritedGoal?.protein)).toString(),
            carbs: (parsed.carbs ?? toNumber(inheritedGoal?.carbs)).toString(),
            fat: (parsed.fat ?? toNumber(inheritedGoal?.fat)).toString(),
            ...buildNutrientTargetColumns(parsed.nutrientTargets, inheritedGoal),
            effectiveDate: parsed.effectiveDate,
            updatedAt: new Date(),
        };

        const [goal] = existingGoal
            ? await db
                .update(userNutritionGoals)
                .set(values)
                .where(eq(userNutritionGoals.id, existingGoal.id))
                .returning()
            : await db
                .insert(userNutritionGoals)
                .values({ userId, ...values })
                .returning();

        const nutrientTargets = resolveNutrientTargets(goal);

        return res.status(200).json({
            success: true,
            message: "Nutrition goal saved",
            goal,
            calorieGoal: toNumber(goal?.calories),
            proteinGoal: toNumber(goal?.protein),
            carbsGoal: toNumber(goal?.carbs),
            fatGoal: toNumber(goal?.fat),
            saturatedFatGoal: nutrientTargets.saturatedFat,
            transFatGoal: nutrientTargets.transFat,
            cholesterolGoal: nutrientTargets.cholesterol,
            nutrientTargets,
            globalNutrientTargets: GLOBAL_DAILY_NUTRIENT_TARGETS,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to save nutrition goal:", error);
        return res.status(500).json({ success: false, message: "Failed to save nutrition goal" });
    }
});

diaryRouter.put("/nutrition-goal/calories", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const parsed = setCalorieGoalSchema.parse(req.body);
        const [existingGoal] = await db
            .select()
            .from(userNutritionGoals)
            .where(and(
                eq(userNutritionGoals.userId, userId),
                eq(userNutritionGoals.effectiveDate, parsed.effectiveDate)
            ))
            .limit(1);
        const inheritedGoal = existingGoal ?? await getLatestNutritionGoal(
            userId,
            parsed.effectiveDate
        );
        const calories = parsed.calories.toString();
        const macroUpdates = {
            ...(parsed.protein === undefined ? {} : { protein: parsed.protein.toString() }),
            ...(parsed.carbs === undefined ? {} : { carbs: parsed.carbs.toString() }),
            ...(parsed.fat === undefined ? {} : { fat: parsed.fat.toString() }),
        };
        const [goal] = existingGoal
            ? await db
                .update(userNutritionGoals)
                .set({
                    calories,
                    ...macroUpdates,
                    // This endpoint patches: nutrient targets are only touched
                    // when the caller actually sent some.
                    ...(parsed.nutrientTargets
                        ? buildNutrientTargetColumns(parsed.nutrientTargets, existingGoal)
                        : {}),
                    updatedAt: new Date(),
                })
                .where(eq(userNutritionGoals.id, existingGoal.id))
                .returning()
            : await db
                .insert(userNutritionGoals)
                .values({
                    userId,
                    calories,
                    protein: (parsed.protein ?? toNumber(inheritedGoal?.protein)).toString(),
                    carbs: (parsed.carbs ?? toNumber(inheritedGoal?.carbs)).toString(),
                    fat: (parsed.fat ?? toNumber(inheritedGoal?.fat)).toString(),
                    ...buildNutrientTargetColumns(parsed.nutrientTargets, inheritedGoal),
                    effectiveDate: parsed.effectiveDate,
                })
                .returning();
        const nutrientTargets = resolveNutrientTargets(goal);

        return res.status(200).json({
            success: true,
            message: "Calorie goal saved",
            calorieGoal: toNumber(goal?.calories),
            proteinGoal: toNumber(goal?.protein),
            carbsGoal: toNumber(goal?.carbs),
            fatGoal: toNumber(goal?.fat),
            saturatedFatGoal: nutrientTargets.saturatedFat,
            transFatGoal: nutrientTargets.transFat,
            cholesterolGoal: nutrientTargets.cholesterol,
            nutrientTargets,
            globalNutrientTargets: GLOBAL_DAILY_NUTRIENT_TARGETS,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to save calorie goal:", error);
        return res.status(500).json({ success: false, message: "Failed to save calorie goal" });
    }
});

diaryRouter.get("/custom-meals", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const meals = await db
            .select()
            .from(customMeals)
            .where(eq(customMeals.userId, userId))
            .orderBy(desc(customMeals.createdAt));

        return res.status(200).json({
            success: true,
            message: "Fetched custom meals",
            meals: await Promise.all(meals.map(getCustomMealPayload)),
        });
    } catch (error) {
        console.error("Failed to fetch custom meals:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch custom meals" });
    }
});

diaryRouter.post("/custom-meals", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const parsed = createCompositeMealSchema.parse(req.body);
        const resolvedItems = await Promise.all(parsed.items.map(async (item) => {
            const food = await resolveSelectedFood(userId, item.food);
            const diaryValues = await createDiaryValues(userId, food, {
                quantity: item.quantity,
                servingUnit: item.unit,
                ...(item.servingOptionId ? { servingOptionId: item.servingOptionId } : {}),
                mealType: "snack",
                diaryDate: getTodayKey(),
            });

            return {
                food,
                quantity: item.quantity,
                unit: item.unit,
                servingOptionId: diaryValues.servingOptionId,
                calculatedGrams: diaryValues.calculatedGrams,
            };
        }));
        const meal = await db.transaction(async (tx) => {
            const [createdMeal] = await tx
                .insert(customMeals)
                .values({ userId, name: parsed.name, description: parsed.description })
                .returning();

            if (!createdMeal) {
                throw new Error("Could not persist custom meal");
            }

            if (resolvedItems.length > 0) {
                await tx.insert(customMealItems).values(resolvedItems.map((item) => ({
                    mealId: createdMeal.id,
                    foodId: item.food.id,
                    quantity: item.quantity.toString(),
                    unit: item.unit,
                    servingOptionId: item.servingOptionId,
                    calculatedGrams: item.calculatedGrams,
                })));
            }

            return createdMeal;
        });

        return res.status(201).json({
            success: true,
            message: "Custom meal created",
            meal: await getCustomMealPayload(meal),
        });
    } catch (error) {
        if (
            error instanceof ZodError ||
            error instanceof UnsupportedServingConversionError
        ) {
            return res.status(400).json({
                success: false,
                message: error instanceof UnsupportedServingConversionError
                    ? error.message
                    : "Invalid input",
            });
        }

        if (error instanceof FoodNotFoundError) {
            return res.status(404).json({ success: false, message: error.message });
        }

        console.error("Failed to create custom meal:", error);
        return res.status(500).json({ success: false, message: "Failed to create custom meal" });
    }
});

diaryRouter.post("/custom-meals/:mealId/log", async (req: Request<MealParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
        const mealId = parseUuidParam(req.params.mealId);
        if (!mealId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const parsed = logCustomMealSchema.parse(req.body);
        const meal = await getOwnedCustomMeal(userId, mealId);
        if (!meal) {
            return res.status(404).json({ success: false, message: "Custom meal not found" });
        }

        const items = await db
            .select({
                food: FoodStorage,
                quantity: customMealItems.quantity,
                unit: customMealItems.unit,
                servingOptionId: customMealItems.servingOptionId,
                calculatedGrams: customMealItems.calculatedGrams,
            })
            .from(customMealItems)
            .innerJoin(FoodStorage, eq(customMealItems.foodId, FoodStorage.id))
            .where(eq(customMealItems.mealId, mealId));

        if (items.length === 0) {
            return res.status(400).json({ success: false, message: "Custom meal has no foods" });
        }

        const scaledItems = await Promise.all(items.map(async (item) => ({
            item,
            values: await createDiaryValues(userId, item.food, {
                quantity: toNumber(item.quantity),
                servingUnit: item.unit,
                ...(item.servingOptionId ? { servingOptionId: item.servingOptionId } : {}),
                mealType: parsed.mealType,
                diaryDate: parsed.diaryDate,
            }),
        })));
        const totals = scaledItems.reduce(
            (sum, item) => ({
                calories: sum.calories + toNumber(item.values.calories),
                protein: sum.protein + toNumber(item.values.protein),
                carbs: sum.carbs + toNumber(item.values.carbs),
                fat: sum.fat + toNumber(item.values.fat),
            }),
            { calories: 0, protein: 0, carbs: 0, fat: 0 }
        );

        await db.transaction(async (tx) => {
            await tx.insert(foodDiary).values({
                userId,
                foodId: null,
                mealType: parsed.mealType,
                diaryDate: parsed.diaryDate,
                quantity: "1",
                unit: "serving",
                calories: totals.calories.toString(),
                protein: totals.protein.toString(),
                carbs: totals.carbs.toString(),
                fat: totals.fat.toString(),
                nutrientsSnapshot: {
                    name: meal.name,
                    ingredients: items.map((item) => ({
                        name: item.food.name,
                        quantity: toNumber(item.quantity),
                        unit: item.unit,
                    })),
                    macro: totals,
                    micro: {},
                },
            });

            await syncUserDailyStreakInTransaction(
                tx as unknown as typeof db,
                userId,
                parsed.diaryDate
            );
        });

        return res.status(201).json(
            await getDiaryPayload(userId, parsed.diaryDate, `${meal.name} added to diary`)
        );
    } catch (error) {
        if (
            error instanceof ZodError ||
            error instanceof UnsupportedServingConversionError
        ) {
            return res.status(400).json({
                success: false,
                message: error instanceof UnsupportedServingConversionError
                    ? error.message
                    : "Invalid input",
            });
        }

        console.error("Failed to log custom meal:", error);
        return res.status(500).json({ success: false, message: "Failed to add custom meal" });
    }
});

diaryRouter.put("/custom-meals/:mealId", async (req: Request<MealParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
        const mealId = parseUuidParam(req.params.mealId);
        if (!mealId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const parsed = updateCustomMealSchema.parse(req.body);
        const meal = await getOwnedCustomMeal(userId, mealId);
        if (!meal) {
            return res.status(404).json({ success: false, message: "Custom meal not found" });
        }

        const [updatedMeal] = await db
            .update(customMeals)
            .set({
                name: parsed.name ?? meal.name,
                description: parsed.description ?? meal.description,
                updatedAt: new Date(),
            })
            .where(and(eq(customMeals.id, mealId), eq(customMeals.userId, userId)))
            .returning();

        return res.status(200).json({
            success: true,
            message: "Custom meal updated",
            meal: await getCustomMealPayload(updatedMeal!),
        });
    } catch (error) {
        if (
            error instanceof ZodError
            || error instanceof UnsupportedServingConversionError
        ) {
            return res.status(400).json({
                success: false,
                message: error instanceof UnsupportedServingConversionError
                    ? error.message
                    : "Invalid input",
            });
        }

        console.error("Failed to update custom meal:", error);
        return res.status(500).json({ success: false, message: "Failed to update custom meal" });
    }
});

diaryRouter.delete("/custom-meals/:mealId", async (req: Request<MealParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
        const mealId = parseUuidParam(req.params.mealId);
        if (!mealId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const meal = await getOwnedCustomMeal(userId, mealId);
        if (!meal) {
            return res.status(404).json({ success: false, message: "Custom meal not found" });
        }

        await db
            .delete(customMeals)
            .where(and(eq(customMeals.id, mealId), eq(customMeals.userId, userId)));

        return res.status(200).json({ success: true, message: "Custom meal deleted" });
    } catch (error) {
        console.error("Failed to delete custom meal:", error);
        return res.status(500).json({ success: false, message: "Failed to delete custom meal" });
    }
});

diaryRouter.post("/custom-meals/:mealId/items", async (req: Request<MealParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
        const mealId = parseUuidParam(req.params.mealId);
        if (!mealId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const parsed = insertCustomMealItemSchema.parse(req.body);
        const meal = await getOwnedCustomMeal(userId, mealId);
        if (!meal) {
            return res.status(404).json({ success: false, message: "Custom meal not found" });
        }

        const food = await getAccessibleFood(userId, parsed.foodId);
        if (!food) {
            return res.status(404).json({ success: false, message: "Food not found" });
        }

        const diaryValues = await createDiaryValues(userId, food, {
            quantity: parsed.quantity,
            servingUnit: parsed.unit,
            ...(parsed.servingOptionId ? { servingOptionId: parsed.servingOptionId } : {}),
            mealType: "snack",
            diaryDate: getTodayKey(),
        });

        await db.insert(customMealItems).values({
            mealId,
            foodId: parsed.foodId,
            quantity: parsed.quantity.toString(),
            unit: parsed.unit,
            servingOptionId: diaryValues.servingOptionId,
            calculatedGrams: diaryValues.calculatedGrams,
        });

        return res.status(201).json({
            success: true,
            message: "Food added to custom meal",
            meal: await getCustomMealPayload(meal),
        });
    } catch (error) {
        if (
            error instanceof ZodError
            || error instanceof UnsupportedServingConversionError
        ) {
            return res.status(400).json({
                success: false,
                message: error instanceof UnsupportedServingConversionError
                    ? error.message
                    : "Invalid input",
            });
        }

        console.error("Failed to add custom meal item:", error);
        return res.status(500).json({ success: false, message: "Failed to add custom meal item" });
    }
});

diaryRouter.put(
    "/custom-meals/:mealId/items/:itemId",
    async (req: Request<MealItemParams>, res: Response) => {
        try {
            const userId = req.userId!.id;
            const mealId = parseUuidParam(req.params.mealId);
            const itemId = parseUuidParam(req.params.itemId);
            if (!mealId || !itemId) {
                return res.status(400).json({ success: false, message: "Invalid id" });
            }

            const parsed = updateCustomMealItemSchema.parse(req.body);
            const meal = await getOwnedCustomMeal(userId, mealId);
            if (!meal) {
                return res.status(404).json({ success: false, message: "Custom meal not found" });
            }

            const [item] = await db
                .select()
                .from(customMealItems)
                .where(and(eq(customMealItems.id, itemId), eq(customMealItems.mealId, mealId)))
                .limit(1);
            if (!item) {
                return res.status(404).json({ success: false, message: "Custom meal item not found" });
            }

            const nextFoodId = parsed.foodId ?? item.foodId;
            const food = await getAccessibleFood(userId, nextFoodId);
            if (!food) {
                return res.status(404).json({ success: false, message: "Food not found" });
            }

            const nextServingOptionId = parsed.servingOptionId
                ?? (nextFoodId === item.foodId ? item.servingOptionId ?? undefined : undefined);
            const diaryValues = await createDiaryValues(userId, food, {
                quantity: parsed.quantity ?? toNumber(item.quantity),
                servingUnit: parsed.unit ?? item.unit,
                ...(nextServingOptionId ? { servingOptionId: nextServingOptionId } : {}),
                mealType: "snack",
                diaryDate: getTodayKey(),
            });

            await db
                .update(customMealItems)
                .set({
                    foodId: nextFoodId,
                    quantity: parsed.quantity?.toString() ?? item.quantity,
                    unit: parsed.unit ?? item.unit,
                    servingOptionId: diaryValues.servingOptionId,
                    calculatedGrams: diaryValues.calculatedGrams,
                })
                .where(and(eq(customMealItems.id, itemId), eq(customMealItems.mealId, mealId)));

            return res.status(200).json({
                success: true,
                message: "Custom meal item updated",
                meal: await getCustomMealPayload(meal),
            });
        } catch (error) {
            if (
                error instanceof ZodError
                || error instanceof UnsupportedServingConversionError
            ) {
                return res.status(400).json({
                    success: false,
                    message: error instanceof UnsupportedServingConversionError
                        ? error.message
                        : "Invalid input",
                });
            }

            console.error("Failed to update custom meal item:", error);
            return res.status(500).json({ success: false, message: "Failed to update custom meal item" });
        }
    }
);

diaryRouter.delete(
    "/custom-meals/:mealId/items/:itemId",
    async (req: Request<MealItemParams>, res: Response) => {
        try {
            const userId = req.userId!.id;
            const mealId = parseUuidParam(req.params.mealId);
            const itemId = parseUuidParam(req.params.itemId);
            if (!mealId || !itemId) {
                return res.status(400).json({ success: false, message: "Invalid id" });
            }

            const meal = await getOwnedCustomMeal(userId, mealId);
            if (!meal) {
                return res.status(404).json({ success: false, message: "Custom meal not found" });
            }

            const deletedItems = await db
                .delete(customMealItems)
                .where(and(eq(customMealItems.id, itemId), eq(customMealItems.mealId, mealId)))
                .returning({ id: customMealItems.id });
            if (deletedItems.length === 0) {
                return res.status(404).json({ success: false, message: "Custom meal item not found" });
            }

            return res.status(200).json({
                success: true,
                message: "Custom meal item deleted",
                meal: await getCustomMealPayload(meal),
            });
        } catch (error) {
            console.error("Failed to delete custom meal item:", error);
            return res.status(500).json({ success: false, message: "Failed to delete custom meal item" });
        }
    }
);
