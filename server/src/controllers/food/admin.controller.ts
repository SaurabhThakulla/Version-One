import express from "express";
import type { Request, Response } from "express";
import { and, desc, eq, ilike, inArray, sql } from "drizzle-orm";
import { z, ZodError } from "zod";

import { db } from "../../db/index.js";
import { FoodStorage } from "../../db/food.schema.js";
import { users } from "../../db/schema.js";
import { foodCategoryValues, servingUnitSchema } from "../../utils/food.validation.js";
import { parseUuidParam } from "../../utils/params.zod.js";

export const adminFoodRouter = express.Router();

type FoodParams = {
    foodId: string;
};

const verificationSchema = z.object({
    verification: z.enum(["verified", "rejected"]),
});

const optionalNullableTextSchema = z.preprocess((value) => {
    if (value === null || value === undefined) {
        return value;
    }

    if (typeof value !== "string") {
        return value;
    }

    const trimmedValue = value.trim();
    return trimmedValue ? trimmedValue : null;
}, z.string().max(100).nullable()).optional();

const adminFoodCategorySchema = z.preprocess((value) => {
    if (typeof value !== "string") {
        return value;
    }

    const normalizedValue = value.trim().toLowerCase().replace(/\s+/g, "_");
    return normalizedValue ? normalizedValue : null;
}, z.enum(foodCategoryValues).nullable()).optional();

const adminMacroSchema = z.object({
    calories: z.coerce.number().min(0).optional(),
    protein: z.coerce.number().min(0).optional(),
    carbs: z.coerce.number().min(0).optional(),
    fat: z.coerce.number().min(0).optional(),
    fiber: z.coerce.number().min(0).optional(),
    sugar: z.coerce.number().min(0).optional(),
    saturatedFat: z.coerce.number().min(0).optional(),
    transFat: z.coerce.number().min(0).optional(),
}).refine((macro) => Object.keys(macro).length > 0, {
    message: "At least one macro value is required",
});

const adminMicroSchema = z.object({
    cholesterol: z.coerce.number().min(0).optional(),
    sodium: z.coerce.number().min(0).optional(),
    potassium: z.coerce.number().min(0).optional(),
    calcium: z.coerce.number().min(0).optional(),
    iron: z.coerce.number().min(0).optional(),
    vitaminA: z.coerce.number().min(0).optional(),
    vitaminC: z.coerce.number().min(0).optional(),
    vitaminD: z.coerce.number().min(0).optional(),
    vitaminB12: z.coerce.number().min(0).optional(),
}).refine((micro) => Object.keys(micro).length > 0, {
    message: "At least one micro value is required",
});

const adminFoodUpdateSchema = z.object({
    name: z.string().trim().min(1).max(100).optional(),
    brandname: optionalNullableTextSchema,
    foodCategory: adminFoodCategorySchema,
    servingSize: z.coerce.number().positive().optional(),
    servingUnit: z.preprocess((value) => (
        typeof value === "string" ? value.trim().toLowerCase() : value
    ), servingUnitSchema).optional(),
    nutrients: z.object({
        macro: adminMacroSchema.optional(),
        micro: adminMicroSchema.optional(),
    }).refine((nutrients) => nutrients.macro !== undefined || nutrients.micro !== undefined, {
        message: "At least one nutrient group is required",
    }).optional(),
}).refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
});

const foodListQuerySchema = z.object({
    q: z.string().trim().max(100).optional(),
    verification: z.enum(["verified", "rejected", "pending"]).optional(),
    limit: z.coerce.number().int().positive().max(200).default(100),
    page: z.coerce.number().int().positive().optional(),
    offset: z.coerce.number().int().min(0).optional(),
});

const isAdminUser = async (userId: string) => {
    const [user] = await db
        .select({ role: users.role })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

    return user?.role === "admin";
};

const buildAdminEditedNutritionSource = () => ({
    provider: "admin_estimate" as const,
    status: "needs_source_check" as const,
    checkedAt: new Date().toISOString(),
    notes: [
        "Nutrition was manually edited by an admin and needs an external nutrient citation before it should be treated as trusted.",
    ],
});

type AdminFoodRow = {
    food: typeof FoodStorage.$inferSelect;
    submittedBy: {
        id: string | null;
        username: string | null;
        email: string | null;
    } | null;
};

const withSubmitterApprovedFoodCounts = async (foods: AdminFoodRow[]) => {
    const submitterIds = Array.from(new Set(
        foods
            .map((item) => item.submittedBy?.id)
            .filter((id): id is string => Boolean(id))
    ));

    if (submitterIds.length === 0) {
        return foods;
    }

    const counts = await db
        .select({
            userId: FoodStorage.createdBy,
            approvedFoodCount: sql<number>`count(*)::int`,
        })
        .from(FoodStorage)
        .where(and(
            inArray(FoodStorage.createdBy, submitterIds),
            eq(FoodStorage.source, "user"),
            eq(FoodStorage.verification, "verified")
        ))
        .groupBy(FoodStorage.createdBy);

    const countByUserId = new Map(
        counts.map((count) => [count.userId, Number(count.approvedFoodCount) || 0])
    );

    return foods.map((item) => ({
        ...item,
        submittedBy: item.submittedBy
            ? {
                ...item.submittedBy,
                approvedFoodCount: item.submittedBy.id
                    ? countByUserId.get(item.submittedBy.id) ?? 0
                    : 0,
            }
            : null,
    }));
};

const updateVerification = async (
    req: Request<FoodParams>,
    res: Response,
    verification?: "verified" | "rejected"
) => {
    try {
        const userId = req.userId!.id;
        if (!await isAdminUser(userId)) {
            return res.status(403).json({ success: false, message: "Admin access required" });
        }

        const foodId = parseUuidParam(req.params.foodId);
        if (!foodId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const nextVerification = verification ?? verificationSchema.parse(req.body).verification;
        const result = await db.transaction(async (tx) => {
            const [existingFood] = await tx
                .select()
                .from(FoodStorage)
                .where(eq(FoodStorage.id, foodId))
                .limit(1)
                .for("update");

            if (!existingFood) {
                return null;
            }

            const shouldReward = nextVerification === "verified"
                && existingFood.verification !== "verified"
                && existingFood.verificationRewardedAt === null
                && Boolean(existingFood.createdBy);
            let xpAwarded = 0;

            if (shouldReward) {
                const rewardedUsers = await tx
                    .update(users)
                    .set({
                        xp: sql`CASE WHEN ${users.xp} + 15 >= ${users.level} * 100
                                     THEN (${users.xp} + 15) - (${users.level} * 100)
                                     ELSE ${users.xp} + 15 END`,
                        level: sql`CASE WHEN ${users.xp} + 15 >= ${users.level} * 100
                                        THEN ${users.level} + 1
                                        ELSE ${users.level} END`,
                    })
                    .where(eq(users.id, existingFood.createdBy))
                    .returning({ id: users.id });

                if (rewardedUsers.length > 0) {
                    xpAwarded = 15;
                }
            }

            const [food] = await tx
                .update(FoodStorage)
                .set({
                    verification: nextVerification,
                    ...(xpAwarded > 0
                        ? {
                            verificationRewardedAt: new Date(),
                            verificationRewardXp: xpAwarded,
                        }
                        : {}),
                    updatedAt: new Date(),
                })
                .where(eq(FoodStorage.id, foodId))
                .returning();

            return {
                food: food!,
                xpAwarded,
            };
        });

        if (!result) {
            return res.status(404).json({ success: false, message: "Food not found" });
        }

        return res.status(200).json({
            success: true,
            message: result.xpAwarded > 0
                ? "Food verified and creator rewarded 15 Aura"
                : "Food verification updated",
            xpAwarded: result.xpAwarded,
            food: result.food,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to update food verification:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update food verification",
        });
    }
};

adminFoodRouter.get("/pending", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        if (!await isAdminUser(userId)) {
            return res.status(403).json({ success: false, message: "Admin access required" });
        }

        const foods = await db
            .select({
                food: FoodStorage,
                submittedBy: {
                    id: users.id,
                    username: users.username,
                    email: users.email,
                },
            })
            .from(FoodStorage)
            .leftJoin(users, eq(FoodStorage.createdBy, users.id))
            .where(eq(FoodStorage.verification, "pending"))
            .orderBy(desc(FoodStorage.createdAt));

        return res.status(200).json({
            success: true,
            message: "Fetched pending foods",
            foods: await withSubmitterApprovedFoodCounts(foods),
        });
    } catch (error) {
        console.error("Failed to fetch pending foods:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch pending foods" });
    }
});

adminFoodRouter.get("/", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        if (!await isAdminUser(userId)) {
            return res.status(403).json({ success: false, message: "Admin access required" });
        }

        const query = foodListQuerySchema.parse(req.query);
        const filters = [
            query.q ? ilike(FoodStorage.name, `%${query.q}%`) : undefined,
            query.verification ? eq(FoodStorage.verification, query.verification) : undefined,
        ].filter((filter) => filter !== undefined);
        const whereClause = filters.length > 0 ? and(...filters) : undefined;
        const offset = query.offset ?? ((query.page ?? 1) - 1) * query.limit;
        const [countRow] = await db
            .select({ total: sql<number>`count(*)::int` })
            .from(FoodStorage)
            .where(whereClause);
        const total = Number(countRow?.total) || 0;
        const foods = await db
            .select({
                food: FoodStorage,
                submittedBy: {
                    id: users.id,
                    username: users.username,
                    email: users.email,
                },
            })
            .from(FoodStorage)
            .leftJoin(users, eq(FoodStorage.createdBy, users.id))
            .where(whereClause)
            .orderBy(desc(FoodStorage.createdAt))
            .offset(offset)
            .limit(query.limit);

        return res.status(200).json({
            success: true,
            message: "Fetched foods",
            foods: await withSubmitterApprovedFoodCounts(foods),
            pagination: {
                limit: query.limit,
                offset,
                page: Math.floor(offset / query.limit) + 1,
                total,
            },
            total,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid query" });
        }

        console.error("Failed to fetch foods for admin:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch foods" });
    }
});

adminFoodRouter.patch(
    "/:foodId/verification",
    async (req: Request<FoodParams>, res: Response) => updateVerification(req, res)
);

adminFoodRouter.post(
    "/:foodId/approve",
    async (req: Request<FoodParams>, res: Response) => updateVerification(req, res, "verified")
);

adminFoodRouter.post(
    "/:foodId/reject",
    async (req: Request<FoodParams>, res: Response) => updateVerification(req, res, "rejected")
);

adminFoodRouter.patch("/:foodId", async (req: Request<FoodParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
        if (!await isAdminUser(userId)) {
            return res.status(403).json({ success: false, message: "Admin access required" });
        }

        const foodId = parseUuidParam(req.params.foodId);
        if (!foodId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const parsed = adminFoodUpdateSchema.parse(req.body);
        const food = await db.transaction(async (tx) => {
            const [existingFood] = await tx
                .select()
                .from(FoodStorage)
                .where(eq(FoodStorage.id, foodId))
                .limit(1)
                .for("update");

            if (!existingFood) {
                return null;
            }

            const updates: Partial<typeof FoodStorage.$inferInsert> = {
                updatedAt: new Date(),
            };

            if (parsed.name !== undefined) updates.name = parsed.name;
            if (parsed.brandname !== undefined) updates.brandname = parsed.brandname;
            if (parsed.foodCategory !== undefined) updates.foodCategory = parsed.foodCategory;
            if (parsed.servingSize !== undefined) updates.servingSize = parsed.servingSize.toString();
            if (parsed.servingUnit !== undefined) updates.servingUnit = parsed.servingUnit;
            if (parsed.nutrients !== undefined) {
                const existingNutrients = existingFood.nutrients ?? { macro: {}, micro: {} };
                const existingMacro = existingNutrients.macro;
                const existingMicro = existingNutrients.micro ?? {};
                const nextMacro = parsed.nutrients.macro;
                const nextMicro = parsed.nutrients.micro;
                updates.nutrients = {
                    ...existingNutrients,
                    macro: {
                        calories: nextMacro?.calories ?? existingMacro.calories,
                        protein: nextMacro?.protein ?? existingMacro.protein,
                        carbs: nextMacro?.carbs ?? existingMacro.carbs,
                        fat: nextMacro?.fat ?? existingMacro.fat,
                        fiber: nextMacro?.fiber ?? existingMacro.fiber,
                        sugar: nextMacro?.sugar ?? existingMacro.sugar,
                        saturatedFat: nextMacro?.saturatedFat ?? existingMacro.saturatedFat,
                        transFat: nextMacro?.transFat ?? existingMacro.transFat,
                    },
                    micro: {
                        ...existingMicro,
                        cholesterol: nextMicro?.cholesterol ?? existingMicro.cholesterol,
                        sodium: nextMicro?.sodium ?? existingMicro.sodium,
                        potassium: nextMicro?.potassium ?? existingMicro.potassium,
                        calcium: nextMicro?.calcium ?? existingMicro.calcium,
                        iron: nextMicro?.iron ?? existingMicro.iron,
                        vitaminA: nextMicro?.vitaminA ?? existingMicro.vitaminA,
                        vitaminC: nextMicro?.vitaminC ?? existingMicro.vitaminC,
                        vitaminD: nextMicro?.vitaminD ?? existingMicro.vitaminD,
                        vitaminB12: nextMicro?.vitaminB12 ?? existingMicro.vitaminB12,
                    },
                };
                updates.nutritionSource = buildAdminEditedNutritionSource();
            }

            const [updated] = await tx
                .update(FoodStorage)
                .set(updates)
                .where(eq(FoodStorage.id, foodId))
                .returning();

            return updated ?? null;
        });

        if (!food) {
            return res.status(404).json({ success: false, message: "Food not found" });
        }

        return res.status(200).json({
            success: true,
            message: "Food has been updated",
            food,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to update food as admin:", error);
        return res.status(500).json({ success: false, message: "Failed to update food" });
    }
});

adminFoodRouter.delete("/:foodId", async (req: Request<FoodParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
        if (!await isAdminUser(userId)) {
            return res.status(403).json({ success: false, message: "Admin access required" });
        }

        const foodId = parseUuidParam(req.params.foodId);
        if (!foodId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const deletedFoods = await db
            .delete(FoodStorage)
            .where(eq(FoodStorage.id, foodId))
            .returning({ id: FoodStorage.id });
        if (deletedFoods.length === 0) {
            return res.status(404).json({ success: false, message: "Food not found" });
        }

        return res.status(200).json({ success: true, message: "Food has been deleted" });
    } catch (error) {
        console.error("Failed to delete food as admin:", error);
        return res.status(500).json({ success: false, message: "Failed to delete food" });
    }
});
