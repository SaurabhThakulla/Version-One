import express from "express";
import type { Request, Response } from "express";
import { and, desc, eq, ilike, isNull, ne, or, sql } from "drizzle-orm";
import { z, ZodError } from "zod";
import { insertFoodSchema, updateFoodSchema } from "../../utils/food.validation.js";
import { FoodStorage, foodServingOptions } from "../../db/food.schema.js";
import { db } from "../../db/index.js";
import { users } from "../../db/schema.js";
import { parseUuidParam } from "../../utils/params.zod.js";
import { normalizeServingOptions } from "./serving-options.js";
import { mapStoredFoods } from "./search-add.service.js";

export const foodRouter = express.Router();

type FoodParams = {
    foodId: string;
};

const foodCategorySchema = z.enum([
    "fruits",
    "vegetables",
    "meat",
    "dairy",
    "grains",
    "beverages",
    "snacks",
    "sweets",
    "fast_food",
    "other",
]);

const foodSearchSchema = z.object({
    q: z.string().trim().max(100).optional(),
    category: foodCategorySchema.optional(),
    limit: z.coerce.number().int().positive().max(100).default(30),
});

const getCurrentUserRole = async (userId: string) => {
    const [currentUser] = await db
        .select({ role: users.role })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

    return currentUser?.role ?? null;
};

type FoodCreatorRow = {
    id: string | null;
    username: string | null;
} | null;

const serializeFoodWithCreator = (
    food: typeof FoodStorage.$inferSelect,
    creator?: FoodCreatorRow
) => ({
    ...food,
    isVerified: food.verification === "verified",
    creator: food.source === "user" && creator?.id && creator.username
        ? {
            id: creator.id,
            username: creator.username,
        }
        : null,
});

const buildManualNutritionSource = (provider: "admin_estimate" | "user_entered") => ({
    provider,
    status: provider === "admin_estimate"
        ? "needs_source_check" as const
        : "user_entered_needs_verification" as const,
    checkedAt: new Date().toISOString(),
    notes: [
        provider === "admin_estimate"
            ? "Food was entered manually by an admin and still needs an external nutrient citation."
            : "Food was entered by a user and needs external verification before it should be treated as trusted.",
    ],
});

const findDuplicateFood = async (
    userId: string,
    food: { name: string; brandname: string | null; barcode: string | null },
    excludedFoodId?: string
) => {
    const sameBrand = food.brandname === null
        ? isNull(FoodStorage.brandname)
        : eq(FoodStorage.brandname, food.brandname);
    const ownedDuplicate = and(
        eq(FoodStorage.createdBy, userId),
        eq(FoodStorage.name, food.name),
        sameBrand
    );
    const duplicateCondition = food.barcode
        ? or(eq(FoodStorage.barcode, food.barcode), ownedDuplicate)
        : ownedDuplicate;

    const [duplicate] = await db
        .select({ id: FoodStorage.id })
        .from(FoodStorage)
        .where(excludedFoodId
            ? and(ne(FoodStorage.id, excludedFoodId), duplicateCondition)
            : duplicateCondition)
        .limit(1);

    return duplicate ?? null;
};

foodRouter.post("/add-food-data", async (req: Request, res: Response) => {
    try {
        const parsed = insertFoodSchema.parse(req.body);
        const userId = req.userId!.id;
        const role = await getCurrentUserRole(userId);

        if (!role) {
            return res.status(401).json({
                success: false,
                message: "Invalid user",
            });
        }

        const isAdmin = role === "admin";
        let servingOptions: ReturnType<typeof normalizeServingOptions> | undefined;
        try {
            servingOptions = normalizeServingOptions(
                parsed.servingSize,
                parsed.servingUnit,
                parsed.servingOptions
            );
        } catch (error) {
            return res.status(400).json({
                success: false,
                message: error instanceof Error ? error.message : "Invalid serving options",
            });
        }
        const existing = await findDuplicateFood(userId, {
            name: parsed.name,
            brandname: parsed.brandname ?? null,
            barcode: parsed.barcode ?? null,
        });

        if (existing) {
            return res.status(409).json({
                success: false,
                message: "Food already exists",
            });
        }

        const result = await db.transaction(async (tx) => {
            const [createdFood] = await tx
                .insert(FoodStorage)
                .values({
                    name: parsed.name,
                    brandname: parsed.brandname ?? null,
                    barcode: parsed.barcode ?? null,
                    foodCategory: parsed.foodCategory,
                    source: isAdmin ? "admin" : "user",
                    verification: isAdmin ? "verified" : "pending",
                    createdBy: userId,
                    visibility: parsed.visibility,
                    nutrients: parsed.nutrients,
                    nutritionSource: buildManualNutritionSource(isAdmin ? "admin_estimate" : "user_entered"),
                    servingUnit: parsed.servingUnit,
                    servingSize: parsed.servingSize.toString(),
                })
                .onConflictDoNothing()
                .returning();

            if (!createdFood) {
                return null;
            }

            const createdServingOptions = await tx
                .insert(foodServingOptions)
                .values(servingOptions.map((option) => ({
                    foodId: createdFood.id,
                    label: option.label,
                    quantity: option.quantity.toString(),
                    unit: option.unit,
                    gramWeight: option.gramWeight.toString(),
                    isDefault: option.isDefault ?? false,
                })))
                .returning();

            return {
                food: createdFood,
                servingOptions: createdServingOptions,
            };
        });

        if (!result) {
            return res.status(409).json({
                success: false,
                message: "Food already exists",
            });
        }

        return res.status(201).json({
            success: true,
            message: isAdmin
                ? "Food has been created and verified"
                : "Food has been submitted for verification",
            food: {
                ...result.food,
                isVerified: result.food.verification === "verified",
            },
            servingOptions: result.servingOptions.map((option) => ({
                id: option.id,
                label: option.label,
                quantity: Number(option.quantity),
                unit: option.unit,
                gramWeight: Number(option.gramWeight),
                isDefault: option.isDefault,
            })),
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({
                success: false,
                message: "Invalid input",
            });
        }

        console.error("Failed to create food:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to create food",
        });
    }
});

foodRouter.get("/", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const query = foodSearchSchema.parse(req.query);
        const accessCondition = or(
            eq(FoodStorage.createdBy, userId),
            and(
                eq(FoodStorage.visibility, "public"),
                eq(FoodStorage.verification, "verified"),
                sql`${FoodStorage.nutritionSource}->>'status' = 'trusted_source_synced'`
            )
        );
        const filters = [
            accessCondition,
            query.q ? ilike(FoodStorage.name, `%${query.q}%`) : undefined,
            query.category ? eq(FoodStorage.foodCategory, query.category) : undefined,
        ].filter((filter) => filter !== undefined);

        const foods = await db
            .select({
                food: FoodStorage,
                creator: {
                    id: users.id,
                    username: users.username,
                },
            })
            .from(FoodStorage)
            .leftJoin(users, eq(FoodStorage.createdBy, users.id))
            .where(and(...filters))
            .orderBy(desc(FoodStorage.createdAt))
            .limit(query.limit);

        return res.status(200).json({
            success: true,
            message: "Fetched foods",
            foods: foods.map(({ food, creator }) => serializeFoodWithCreator(food, creator)),
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid query" });
        }

        console.error("Failed to fetch foods:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch foods" });
    }
});

foodRouter.get("/my-submissions", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const foods = await db
            .select()
            .from(FoodStorage)
            .where(eq(FoodStorage.createdBy, userId))
            .orderBy(desc(FoodStorage.createdAt));
        const searchFoods = await mapStoredFoods(foods);
        const searchFoodById = new Map(searchFoods.map((food) => [food.id, food]));

        return res.status(200).json({
            success: true,
            message: "Fetched food submissions",
            contributionCount: foods.filter((food) => food.source === "user").length,
            foods: foods.map((food) => ({
                ...food,
                isVerified: food.verification === "verified",
                searchResult: searchFoodById.get(food.id),
            })),
        });
    } catch (error) {
        console.error("Failed to fetch food submissions:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch food submissions",
        });
    }
});

foodRouter.get("/:foodId", async (req: Request<FoodParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
        const foodId = parseUuidParam(req.params.foodId);
        if (!foodId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const [row] = await db
            .select({
                food: FoodStorage,
                creator: {
                    id: users.id,
                    username: users.username,
                },
            })
            .from(FoodStorage)
            .leftJoin(users, eq(FoodStorage.createdBy, users.id))
            .where(and(
                eq(FoodStorage.id, foodId),
                or(
                    eq(FoodStorage.createdBy, userId),
                    and(
                        eq(FoodStorage.visibility, "public"),
                        eq(FoodStorage.verification, "verified"),
                        sql`${FoodStorage.nutritionSource}->>'status' = 'trusted_source_synced'`
                    )
                )
            ))
            .limit(1);

        if (!row) {
            return res.status(404).json({ success: false, message: "Food not found" });
        }

        return res.status(200).json({
            success: true,
            message: "Fetched food",
            food: serializeFoodWithCreator(row.food, row.creator),
        });
    } catch (error) {
        console.error("Failed to fetch food:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch food" });
    }
});

foodRouter.put("/:foodId", async (req: Request<FoodParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
        const foodId = parseUuidParam(req.params.foodId);
        if (!foodId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const parsed = updateFoodSchema.parse(req.body);
        const role = await getCurrentUserRole(userId);
        if (!role) {
            return res.status(401).json({ success: false, message: "Invalid user" });
        }

        const [existingFood] = await db
            .select()
            .from(FoodStorage)
            .where(eq(FoodStorage.id, foodId))
            .limit(1);

        if (!existingFood) {
            return res.status(404).json({ success: false, message: "Food not found" });
        }

        const isAdmin = role === "admin";
        if (!isAdmin && existingFood.createdBy !== userId) {
            return res.status(403).json({ success: false, message: "Forbidden" });
        }

        const name = parsed.name ?? existingFood.name;
        const brandname = parsed.brandname ?? existingFood.brandname;
        const barcode = parsed.barcode ?? existingFood.barcode;
        const duplicate = await findDuplicateFood(
            existingFood.createdBy,
            { name, brandname, barcode },
            foodId
        );

        if (duplicate) {
            return res.status(409).json({ success: false, message: "Food already exists" });
        }

        const updates: Partial<typeof FoodStorage.$inferInsert> = {
            updatedAt: new Date(),
        };
        if (parsed.name !== undefined) updates.name = parsed.name;
        if (parsed.brandname !== undefined) updates.brandname = parsed.brandname;
        if (parsed.barcode !== undefined) updates.barcode = parsed.barcode;
        if (parsed.foodCategory !== undefined) updates.foodCategory = parsed.foodCategory;
        if (parsed.visibility !== undefined) updates.visibility = parsed.visibility;
        if (parsed.nutrients !== undefined) {
            updates.nutrients = parsed.nutrients;
            updates.nutritionSource = buildManualNutritionSource(isAdmin ? "admin_estimate" : "user_entered");
        }
        if (parsed.servingUnit !== undefined) updates.servingUnit = parsed.servingUnit;
        if (parsed.servingSize !== undefined) updates.servingSize = parsed.servingSize.toString();
        if (!isAdmin) updates.verification = "pending";

        let servingOptions: ReturnType<typeof normalizeServingOptions> | undefined;
        if (parsed.servingOptions !== undefined) {
            try {
                servingOptions = normalizeServingOptions(
                    parsed.servingSize ?? Number(existingFood.servingSize),
                    parsed.servingUnit ?? existingFood.servingUnit,
                    parsed.servingOptions
                );
            } catch (error) {
                return res.status(400).json({
                    success: false,
                    message: error instanceof Error ? error.message : "Invalid serving options",
                });
            }
        }

        const food = await db.transaction(async (tx) => {
            const [updatedFood] = await tx
                .update(FoodStorage)
                .set(updates)
                .where(eq(FoodStorage.id, foodId))
                .returning();

            if (servingOptions) {
                await tx
                    .delete(foodServingOptions)
                    .where(eq(foodServingOptions.foodId, foodId));
                await tx.insert(foodServingOptions).values(servingOptions.map((option) => ({
                    foodId,
                    label: option.label,
                    quantity: option.quantity.toString(),
                    unit: option.unit,
                    gramWeight: option.gramWeight.toString(),
                    isDefault: option.isDefault ?? false,
                })));
            }

            return updatedFood!;
        });

        return res.status(200).json({
            success: true,
            message: isAdmin
                ? "Food has been updated"
                : "Food update has been submitted for verification",
            food: {
                ...food,
                isVerified: food.verification === "verified",
            },
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to update food:", error);
        return res.status(500).json({ success: false, message: "Failed to update food" });
    }
});

foodRouter.delete("/:foodId", async (req: Request<FoodParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
        const foodId = parseUuidParam(req.params.foodId);
        if (!foodId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const role = await getCurrentUserRole(userId);
        if (!role) {
            return res.status(401).json({ success: false, message: "Invalid user" });
        }

        const [food] = await db
            .select({ createdBy: FoodStorage.createdBy })
            .from(FoodStorage)
            .where(eq(FoodStorage.id, foodId))
            .limit(1);

        if (!food) {
            return res.status(404).json({ success: false, message: "Food not found" });
        }

        if (role !== "admin" && food.createdBy !== userId) {
            return res.status(403).json({ success: false, message: "Forbidden" });
        }

        await db.delete(FoodStorage).where(eq(FoodStorage.id, foodId));

        return res.status(200).json({ success: true, message: "Food has been deleted" });
    } catch (error) {
        console.error("Failed to delete food:", error);
        return res.status(500).json({ success: false, message: "Failed to delete food" });
    }
});
