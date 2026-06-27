import express from "express";
import type { Request, Response } from "express";
import { asc, eq } from "drizzle-orm";
import { ZodError } from "zod";

import { db } from "../../db/index.js";
import { muscleGroups } from "../../db/workout.schema.js";
import { requireAdmin } from "../../middleware/role.middleware.js";
import { muscleGroupSchema } from "../../utils/workout.zod.js";
import { getUserId, isUniqueViolation } from "./workout.service.js";

export const workoutMusclesRouter = express.Router();

const parentOrder = new Map([
    ["chest", 0],
    ["back", 1],
    ["legs", 2],
    ["shoulders", 3],
    ["arms", 4],
    ["core", 5],
]);

const getMuscleSortRank = (muscle: typeof muscleGroups.$inferSelect) => {
    const parentSlug = muscle.parentSlug ?? muscle.slug;
    return parentOrder.get(parentSlug) ?? 99;
};

workoutMusclesRouter.get("/muscles", async (req: Request, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const rawRows = await db
            .select()
            .from(muscleGroups)
            .orderBy(asc(muscleGroups.level), asc(muscleGroups.name));
        const rows = [...rawRows].sort((left, right) => {
            if (!left.parentSlug && right.parentSlug) {
                return -1;
            }

            if (left.parentSlug && !right.parentSlug) {
                return 1;
            }

            const rankDiff = getMuscleSortRank(left) - getMuscleSortRank(right);
            if (rankDiff !== 0) {
                return rankDiff;
            }

            return left.name.localeCompare(right.name);
        });

        const childrenByParentSlug = new Map<string, typeof rows>();
        rows.forEach((row) => {
            if (!row.parentSlug) {
                return;
            }

            const current = childrenByParentSlug.get(row.parentSlug) ?? [];
            current.push(row);
            childrenByParentSlug.set(row.parentSlug, current);
        });

        const muscles = rows
            .filter((row) => !row.parentSlug)
            .map((row) => ({
                ...row,
                children: childrenByParentSlug.get(row.slug) ?? [],
            }));

        return res.status(200).json({
            success: true,
            message: "Fetched muscle groups",
            muscleGroups: rows,
            muscles,
        });
    } catch (error) {
        console.error("Failed to fetch muscle groups:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch muscle groups" });
    }
});

workoutMusclesRouter.post("/muscles", requireAdmin, async (req: Request, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const payload = muscleGroupSchema.parse(req.body);
        const [duplicate] = await db
            .select({ id: muscleGroups.id })
            .from(muscleGroups)
            .where(eq(muscleGroups.slug, payload.slug))
            .limit(1);

        if (duplicate) {
            return res.status(409).json({ success: false, message: "Muscle group slug already exists" });
        }

        if (payload.parentSlug) {
            const [parent] = await db
                .select({ id: muscleGroups.id })
                .from(muscleGroups)
                .where(eq(muscleGroups.slug, payload.parentSlug))
                .limit(1);

            if (!parent) {
                return res.status(404).json({ success: false, message: "Parent muscle group not found" });
            }
        }

        const [muscleGroup] = await db
            .insert(muscleGroups)
            .values({
                name: payload.name,
                slug: payload.slug,
                parentSlug: payload.parentSlug ?? null,
                level: payload.level,
            })
            .returning();

        return res.status(201).json({
            success: true,
            message: "Muscle group created",
            muscleGroup,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }
        if (isUniqueViolation(error)) {
            return res.status(409).json({ success: false, message: "Muscle group slug already exists" });
        }

        console.error("Failed to create muscle group:", error);
        return res.status(500).json({ success: false, message: "Failed to create muscle group" });
    }
});
