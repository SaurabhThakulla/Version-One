import express from "express";
import type { Request, Response } from "express";
import { and, desc, eq, ilike, isNull, ne, or } from "drizzle-orm";
import { z, ZodError } from "zod";
import { insertFoodSchema, updateFoodSchema } from "../../utils/food.validation.js";
import { FoodStorage } from "../../db/food.schema.js";
import { db } from "../../db/index.js";
import { users } from "../../db/schema.js";
import { parseUuidParam } from "../../utils/params.zod.js";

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

        const [food] = await db
            .insert(FoodStorage)
            .values({
                name: parsed.name,
                brandname: parsed.brandname ?? null,
                img: parsed.img ?? null,
                barcode: parsed.barcode ?? null,
                foodCategory: parsed.foodCategory,
                source: isAdmin ? "admin" : "user",
                verification: isAdmin ? "verified" : "pending",
                createdBy: userId,
                visibility: parsed.visibility,
                nutrients: parsed.nutrients,
                servingUnit: parsed.servingUnit,
                servingSize: parsed.servingSize.toString(),
            })
            .onConflictDoNothing()
            .returning();

        if (!food) {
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
            food,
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
                eq(FoodStorage.verification, "verified")
            )
        );
        const filters = [
            accessCondition,
            query.q ? ilike(FoodStorage.name, `%${query.q}%`) : undefined,
            query.category ? eq(FoodStorage.foodCategory, query.category) : undefined,
        ].filter((filter) => filter !== undefined);

        const foods = await db
            .select()
            .from(FoodStorage)
            .where(and(...filters))
            .orderBy(desc(FoodStorage.createdAt))
            .limit(query.limit);

        return res.status(200).json({
            success: true,
            message: "Fetched foods",
            foods,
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

        return res.status(200).json({
            success: true,
            message: "Fetched food submissions",
            foods,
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

        if (!food) {
            return res.status(404).json({ success: false, message: "Food not found" });
        }

        return res.status(200).json({ success: true, message: "Fetched food", food });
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
        if (parsed.img !== undefined) updates.img = parsed.img;
        if (parsed.barcode !== undefined) updates.barcode = parsed.barcode;
        if (parsed.foodCategory !== undefined) updates.foodCategory = parsed.foodCategory;
        if (parsed.visibility !== undefined) updates.visibility = parsed.visibility;
        if (parsed.nutrients !== undefined) updates.nutrients = parsed.nutrients;
        if (parsed.servingUnit !== undefined) updates.servingUnit = parsed.servingUnit;
        if (parsed.servingSize !== undefined) updates.servingSize = parsed.servingSize.toString();
        if (!isAdmin) updates.verification = "pending";

        const [food] = await db
            .update(FoodStorage)
            .set(updates)
            .where(eq(FoodStorage.id, foodId))
            .returning();

        return res.status(200).json({
            success: true,
            message: isAdmin
                ? "Food has been updated"
                : "Food update has been submitted for verification",
            food,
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
