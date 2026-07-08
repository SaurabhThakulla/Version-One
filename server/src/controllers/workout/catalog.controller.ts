import express from "express";
import type { Request, Response } from "express";
import { eq, inArray } from "drizzle-orm";
import { ZodError } from "zod";

import { db } from "../../db/index.js";
import { exerciseCatalog, exerciseMuscleTargets, muscleGroups } from "../../db/workout.schema.js";
import { requireAdmin } from "../../middleware/role.middleware.js";
import {
    exerciseCatalogSchema,
    exerciseCatalogUpdateSchema,
    exerciseMuscleTargetsSchema,
} from "../../utils/workout.zod.js";
import { parseUuidParam } from "../../utils/params.zod.js";
import {
    getCatalogExercise,
    getCatalogExercisesWithTargets,
    getUserId,
    isUniqueViolation,
} from "./workout.service.js";

export const workoutCatalogRouter = express.Router();

type ExerciseParams = {
    exerciseId: string;
};

workoutCatalogRouter.get("/exercises/catalog", async (req: Request, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const exercises = await getCatalogExercisesWithTargets();

        return res.status(200).json({
            success: true,
            message: "Fetched catalog exercises",
            exercises,
        });
    } catch (error) {
        console.error("Failed to fetch catalog exercises:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch catalog exercises" });
    }
});

workoutCatalogRouter.get("/exercises/catalog/:exerciseId", async (
    req: Request<ExerciseParams>,
    res: Response
) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const exerciseId = parseUuidParam(req.params.exerciseId);
        if (!exerciseId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const [exercise] = await getCatalogExercisesWithTargets(exerciseId);
        if (!exercise) {
            return res.status(404).json({ success: false, message: "Catalog exercise not found" });
        }

        return res.status(200).json({
            success: true,
            message: "Fetched catalog exercise",
            exercise,
        });
    } catch (error) {
        console.error("Failed to fetch catalog exercise:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch catalog exercise" });
    }
});

workoutCatalogRouter.post("/exercises/catalog", requireAdmin, async (req: Request, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const payload = exerciseCatalogSchema.parse(req.body);
        const [duplicate] = await db
            .select({ id: exerciseCatalog.id })
            .from(exerciseCatalog)
            .where(eq(exerciseCatalog.slug, payload.slug))
            .limit(1);

        if (duplicate) {
            return res.status(409).json({ success: false, message: "Catalog exercise slug already exists" });
        }

        const [exercise] = await db
            .insert(exerciseCatalog)
            .values({
                name: payload.name,
                slug: payload.slug,
                equipment: payload.equipment,
                trackingType: payload.trackingType,
                description: payload.description,
                instructions: payload.instructions,
                createdBy: userId,
            })
            .returning();

        return res.status(201).json({
            success: true,
            message: "Catalog exercise created",
            exercise: {
                ...exercise,
                targets: [],
            },
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }
        if (isUniqueViolation(error)) {
            return res.status(409).json({ success: false, message: "Catalog exercise slug already exists" });
        }

        console.error("Failed to create catalog exercise:", error);
        return res.status(500).json({ success: false, message: "Failed to create catalog exercise" });
    }
});

workoutCatalogRouter.put("/exercises/catalog/:exerciseId", requireAdmin, async (
    req: Request<ExerciseParams>,
    res: Response
) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const exerciseId = parseUuidParam(req.params.exerciseId);
        if (!exerciseId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const payload = exerciseCatalogUpdateSchema.parse(req.body);
        const exercise = await getCatalogExercise(exerciseId);
        if (!exercise) {
            return res.status(404).json({ success: false, message: "Catalog exercise not found" });
        }

        if (payload.slug && payload.slug !== exercise.slug) {
            const [duplicate] = await db
                .select({ id: exerciseCatalog.id })
                .from(exerciseCatalog)
                .where(eq(exerciseCatalog.slug, payload.slug))
                .limit(1);

            if (duplicate) {
                return res.status(409).json({ success: false, message: "Catalog exercise slug already exists" });
            }
        }

        const [updatedExercise] = await db
            .update(exerciseCatalog)
            .set({
                name: payload.name ?? exercise.name,
                slug: payload.slug ?? exercise.slug,
                equipment: payload.equipment ?? exercise.equipment,
                trackingType: payload.trackingType ?? exercise.trackingType,
                description: payload.description ?? exercise.description,
                instructions: payload.instructions ?? exercise.instructions,
                updatedAt: new Date(),
            })
            .where(eq(exerciseCatalog.id, exerciseId))
            .returning();

        const [exerciseWithTargets] = await getCatalogExercisesWithTargets(updatedExercise!.id);

        return res.status(200).json({
            success: true,
            message: "Catalog exercise updated",
            exercise: exerciseWithTargets,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }
        if (isUniqueViolation(error)) {
            return res.status(409).json({ success: false, message: "Catalog exercise slug already exists" });
        }

        console.error("Failed to update catalog exercise:", error);
        return res.status(500).json({ success: false, message: "Failed to update catalog exercise" });
    }
});

workoutCatalogRouter.delete("/exercises/catalog/:exerciseId", requireAdmin, async (
    req: Request<ExerciseParams>,
    res: Response
) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const exerciseId = parseUuidParam(req.params.exerciseId);
        if (!exerciseId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const exercise = await getCatalogExercise(exerciseId);
        if (!exercise) {
            return res.status(404).json({ success: false, message: "Catalog exercise not found" });
        }

        await db.delete(exerciseCatalog).where(eq(exerciseCatalog.id, exerciseId));

        return res.status(200).json({ success: true, message: "Catalog exercise deleted" });
    } catch (error) {
        console.error("Failed to delete catalog exercise:", error);
        return res.status(500).json({ success: false, message: "Failed to delete catalog exercise" });
    }
});

workoutCatalogRouter.post("/exercises/catalog/:exerciseId/muscle-targets", requireAdmin, async (
    req: Request<ExerciseParams>,
    res: Response
) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const exerciseId = parseUuidParam(req.params.exerciseId);
        if (!exerciseId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const payload = exerciseMuscleTargetsSchema.parse(req.body);
        const exercise = await getCatalogExercise(exerciseId);
        if (!exercise) {
            return res.status(404).json({ success: false, message: "Catalog exercise not found" });
        }

        const targetMuscleIds = payload.targets.map((target) => target.muscleGroupId);
        const muscles = await db
            .select({ id: muscleGroups.id })
            .from(muscleGroups)
            .where(inArray(muscleGroups.id, targetMuscleIds));

        if (muscles.length !== targetMuscleIds.length) {
            return res.status(404).json({ success: false, message: "One or more muscle groups were not found" });
        }

        await db.transaction(async (tx) => {
            await tx
                .delete(exerciseMuscleTargets)
                .where(eq(exerciseMuscleTargets.exerciseId, exerciseId));

            await tx.insert(exerciseMuscleTargets).values(
                payload.targets.map((target) => ({
                    exerciseId,
                    muscleGroupId: target.muscleGroupId,
                    percentage: target.percentage,
                }))
            );
        });

        const [exerciseWithTargets] = await getCatalogExercisesWithTargets(exerciseId);

        return res.status(200).json({
            success: true,
            message: "Exercise muscle targets saved",
            exercise: exerciseWithTargets,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to save exercise muscle targets:", error);
        return res.status(500).json({ success: false, message: "Failed to save exercise muscle targets" });
    }
});
