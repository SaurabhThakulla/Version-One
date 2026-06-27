import express from "express";
import type { Request, Response } from "express";
import { ZodError } from "zod";
import { and, desc, eq, lt, sql } from "drizzle-orm";

import { db } from "../../db/index.js";
import { waterHydration } from "../../db/hydration.schema.js";
import { hydrationGoalSchema, hydrationUpdateSchema } from "../../utils/hydration.zod.js";
import { getTodayKey, resolveDateKey } from "../../utils/date.js";

export const hydrationRouter = express.Router();

const WATER_STEP_ML = 200;
const INCREMENT_ACTIONS = new Set(["increment", "increase", "add"]);

const getLatestHydrationGoal = async (userId: string, beforeDate: string) => {
    const [latestHydration] = await db
        .select({ goalMl: waterHydration.goalMl })
        .from(waterHydration)
        .where(and(eq(waterHydration.userId, userId), lt(waterHydration.entryDate, beforeDate)))
        .orderBy(desc(waterHydration.entryDate))
        .limit(1);

    return latestHydration?.goalMl ?? 0;
};

export const toHydrationPayload = (hydration: typeof waterHydration.$inferSelect) => {
    const progressPercent = hydration.goalMl > 0
        ? Math.round((hydration.intakeMl / hydration.goalMl) * 100)
        : 0;

    return {
        id: hydration.id,
        entryDate: hydration.entryDate,
        intakeMl: hydration.intakeMl,
        goalMl: hydration.goalMl,
        progressPercent: Math.min(progressPercent, 100),
        createdAt: hydration.createdAt,
        updatedAt: hydration.updatedAt,
    };
};

export const getTodayHydration = async (userId: string, entryDate: string = getTodayKey()) => {
    const existingHydration = await db
        .select()
        .from(waterHydration)
        .where(and(eq(waterHydration.userId, userId), eq(waterHydration.entryDate, entryDate)));

    if (existingHydration[0]) {
        return existingHydration[0];
    }

    const goalMl = await getLatestHydrationGoal(userId, entryDate);

    const [createdHydration] = await db
        .insert(waterHydration)
        .values({
            userId,
            entryDate,
            intakeMl: 0,
            goalMl,
        })
        .onConflictDoNothing()
        .returning();

    if (createdHydration) {
        return createdHydration;
    }

    const hydration = await db
        .select()
        .from(waterHydration)
        .where(and(eq(waterHydration.userId, userId), eq(waterHydration.entryDate, entryDate)));

    return hydration[0]!;
};

const updateWaterIntake = async (userId: string, action: string, entryDate: string) => {
    const hydration = await getTodayHydration(userId, entryDate);
    const isIncrement = INCREMENT_ACTIONS.has(action);

    const [updatedHydration] = await db
        .update(waterHydration)
        .set({
            intakeMl: isIncrement
                ? sql`${waterHydration.intakeMl} + ${WATER_STEP_ML}`
                : sql`GREATEST(${waterHydration.intakeMl} - ${WATER_STEP_ML}, 0)`,
            updatedAt: new Date(),
        })
        .where(and(eq(waterHydration.id, hydration.id), eq(waterHydration.userId, userId)))
        .returning();

    return updatedHydration!;
};

const setWaterGoal = async (userId: string, goalMl: number, entryDate: string) => {
    const hydration = await getTodayHydration(userId, entryDate);

    const [updatedHydration] = await db
        .update(waterHydration)
        .set({
            goalMl,
            updatedAt: new Date(),
        })
        .where(and(eq(waterHydration.id, hydration.id), eq(waterHydration.userId, userId)))
        .returning();

    return updatedHydration!;
};

hydrationRouter.get("/", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const entryDate = resolveDateKey(req.query.date);
        const hydration = await getTodayHydration(userId, entryDate);

        return res.status(200).json({
            success: true,
            message: "Fetched hydration",
            hydration: toHydrationPayload(hydration),
        });
    } catch (error) {
        console.error("Failed to fetch hydration:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch hydration",
        });
    }
});

hydrationRouter.put("/update", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const payload = hydrationUpdateSchema.parse(req.body);
        const entryDate = resolveDateKey(req.body?.date);
        const hydration = await updateWaterIntake(userId, payload.action, entryDate);

        return res.status(200).json({
            success: true,
            message: "Hydration updated",
            hydration: toHydrationPayload(hydration),
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({
                success: false,
                message: "Invalid input",
            });
        }

        console.error("Failed to update hydration:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update hydration",
        });
    }
});

hydrationRouter.put("/goal", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const payload = hydrationGoalSchema.parse(req.body);
        const entryDate = resolveDateKey(req.body?.date);
        const hydration = await setWaterGoal(userId, payload.goalMl, entryDate);

        return res.status(200).json({
            success: true,
            message: "Hydration goal updated",
            hydration: toHydrationPayload(hydration),
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({
                success: false,
                message: "Invalid input",
            });
        }

        console.error("Failed to update hydration goal:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update hydration goal",
        });
    }
});

hydrationRouter.put("/add", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const entryDate = resolveDateKey(req.body?.date);
        const hydration = await updateWaterIntake(userId, "increment", entryDate);

        return res.status(200).json({
            success: true,
            message: "Added 200ml water intake",
            hydration: toHydrationPayload(hydration),
        });
    } catch (error) {
        console.error("Failed to add water intake:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to add water intake",
        });
    }
});

hydrationRouter.put("/remove", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const entryDate = resolveDateKey(req.body?.date);
        const hydration = await updateWaterIntake(userId, "decrement", entryDate);

        return res.status(200).json({
            success: true,
            message: "Removed 200ml water intake",
            hydration: toHydrationPayload(hydration),
        });
    } catch (error) {
        console.error("Failed to remove water intake:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to remove water intake",
        });
    }
});
