import express from "express";
import type { Request, Response } from "express";
import { z, ZodError } from "zod";
import { and, asc, desc, eq, gt, lt, lte, gte, sql } from "drizzle-orm";

import { db } from "../../db/index.js";
import { waterHydration } from "../../db/hydration.schema.js";
import { hydrationGoalSchema, hydrationUpdateSchema } from "../../utils/hydration.zod.js";
import { getTodayKey, resolveDateKey } from "../../utils/date.js";
import { claimMutation, readClientMutationId } from "../../utils/idempotency.js";

export const hydrationRouter = express.Router();

const WATER_STEP_ML = 200;
const INCREMENT_ACTIONS = new Set(["increment", "increase", "add"]);
const loggedDatesQuerySchema = z.object({
    startDate: z.string().date(),
    endDate: z.string().date(),
}).refine((query) => query.startDate <= query.endDate, {
    message: "Invalid date range",
});

const getLatestHydrationGoal = async (
    userId: string,
    beforeDate: string,
    executor: typeof db = db
) => {
    const [latestHydration] = await executor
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

export const getTodayHydration = async (
    userId: string,
    entryDate: string = getTodayKey(),
    executor: typeof db = db
) => {
    const existingHydration = await executor
        .select()
        .from(waterHydration)
        .where(and(eq(waterHydration.userId, userId), eq(waterHydration.entryDate, entryDate)));

    if (existingHydration[0]) {
        return existingHydration[0];
    }

    const goalMl = await getLatestHydrationGoal(userId, entryDate, executor);

    const [createdHydration] = await executor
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

    const hydration = await executor
        .select()
        .from(waterHydration)
        .where(and(eq(waterHydration.userId, userId), eq(waterHydration.entryDate, entryDate)));

    return hydration[0]!;
};

const updateWaterIntake = async (
    userId: string,
    action: string,
    entryDate: string,
    executor: typeof db = db
) => {
    const hydration = await getTodayHydration(userId, entryDate, executor);
    const isIncrement = INCREMENT_ACTIONS.has(action);

    const [updatedHydration] = await executor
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

const setWaterGoal = async (
    userId: string,
    goalMl: number,
    entryDate: string,
    executor: typeof db = db
) => {
    const hydration = await getTodayHydration(userId, entryDate, executor);

    const [updatedHydration] = await executor
        .update(waterHydration)
        .set({
            goalMl,
            updatedAt: new Date(),
        })
        .where(and(eq(waterHydration.id, hydration.id), eq(waterHydration.userId, userId)))
        .returning();

    return updatedHydration!;
};

hydrationRouter.get("/logged-dates", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const { startDate, endDate } = loggedDatesQuerySchema.parse(req.query);
        const entries = await db
            .select({ entryDate: waterHydration.entryDate })
            .from(waterHydration)
            .where(and(
                eq(waterHydration.userId, userId),
                gte(waterHydration.entryDate, startDate),
                lte(waterHydration.entryDate, endDate),
                gt(waterHydration.intakeMl, 0)
            ))
            .orderBy(asc(waterHydration.entryDate));

        return res.status(200).json({
            success: true,
            message: "Fetched logged hydration dates",
            startDate,
            endDate,
            dates: Array.from(new Set(entries.map((entry) => entry.entryDate))),
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({
                success: false,
                message: "Invalid date range",
            });
        }

        console.error("Failed to fetch hydration logged dates:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch hydration logged dates",
        });
    }
});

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
        const clientMutationId = readClientMutationId(req.body);

        const hydration = await db.transaction(async (tx) => {
            const executor = tx as unknown as typeof db;
            const isNew = await claimMutation(executor, userId, clientMutationId);

            // Already applied (replayed offline write): return the current state
            // without mutating it again.
            return isNew
                ? updateWaterIntake(userId, payload.action, entryDate, executor)
                : getTodayHydration(userId, entryDate, executor);
        });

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
        const clientMutationId = readClientMutationId(req.body);

        const hydration = await db.transaction(async (tx) => {
            const executor = tx as unknown as typeof db;
            const isNew = await claimMutation(executor, userId, clientMutationId);

            // Setting a goal is idempotent by value, but guarding it keeps the
            // processed-mutation ledger complete and avoids a redundant write.
            return isNew
                ? setWaterGoal(userId, payload.goalMl, entryDate, executor)
                : getTodayHydration(userId, entryDate, executor);
        });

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
