import express from "express";
import type { Request, Response } from "express";
import { and, desc, eq, ilike } from "drizzle-orm";
import { z, ZodError } from "zod";

import { db } from "../../db/index.js";
import { FoodStorage } from "../../db/food.schema.js";
import { users } from "../../db/schema.js";
import { parseUuidParam } from "../../utils/params.zod.js";

export const adminFoodRouter = express.Router();

type FoodParams = {
    foodId: string;
};

const verificationSchema = z.object({
    verification: z.enum(["verified", "rejected"]),
});

const foodListQuerySchema = z.object({
    q: z.string().trim().max(100).optional(),
    verification: z.enum(["verified", "rejected", "pending"]).optional(),
    limit: z.coerce.number().int().positive().max(200).default(100),
});

const isAdminUser = async (userId: string) => {
    const [user] = await db
        .select({ role: users.role })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

    return user?.role === "admin";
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
        const [food] = await db
            .update(FoodStorage)
            .set({
                verification: nextVerification,
                updatedAt: new Date(),
            })
            .where(eq(FoodStorage.id, foodId))
            .returning();

        if (!food) {
            return res.status(404).json({ success: false, message: "Food not found" });
        }

        return res.status(200).json({
            success: true,
            message: nextVerification === "verified"
                ? "Food has been verified"
                : "Food has been rejected",
            food,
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
            foods,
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
