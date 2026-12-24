import express from "express";
import type { Request, Response } from "express";
import { and, asc, count, eq, ne } from "drizzle-orm";
import { ZodError } from "zod";

import { db } from "../../db/index.js";
import { workoutExercises, workoutSets, workoutSplits } from "../../db/workout.schema.js";
import {
    workoutExerciseSchema,
    workoutExerciseUpdateSchema,
    workoutSetSchema,
    workoutSetUpdateSchema,
    workoutSplitSchema,
    workoutSplitUpdateSchema,
} from "../../utils/workout.zod.js";
import { claimCreate } from "../../utils/idempotency.js";
import { parseUuidParam } from "../../utils/params.zod.js";
import {
    getCatalogExercise,
    getOwnedExercise,
    getOwnedSet,
    getOwnedSplit,
    getUserId,
    getWorkoutSplitDetails,
    serializePlannedSet,
    TEMPORARY_WORKOUT_DESCRIPTION,
} from "./workout.service.js";
import { getRoutineLimitForRole, RoutineLimitReachedError } from "./routine-limits.js";

export const workoutSplitsRouter = express.Router();

type SplitParams = {
    splitId: string;
};

type ExerciseParams = {
    exerciseId: string;
};

type SetParams = {
    setId: string;
};

workoutSplitsRouter.get("/splits", async (req: Request, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const splits = await getWorkoutSplitDetails(userId);

        return res.status(200).json({
            success: true,
            message: "Fetched workout splits",
            splits,
        });
    } catch (error) {
        console.error("Failed to fetch workout splits:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch workout splits" });
    }
});

workoutSplitsRouter.get("/splits/:splitId", async (req: Request<SplitParams>, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const splitId = parseUuidParam(req.params.splitId);
        if (!splitId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const split = await getOwnedSplit(userId, splitId);
        if (!split) {
            return res.status(404).json({ success: false, message: "Workout split not found" });
        }

        const [selectedSplit] = await getWorkoutSplitDetails(userId, { splitId: split.id });

        return res.status(200).json({
            success: true,
            message: "Fetched workout split",
            split: selectedSplit ?? null,
        });
    } catch (error) {
        console.error("Failed to fetch workout split:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch workout split" });
    }
});

workoutSplitsRouter.post("/splits", async (req: Request, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const payload = workoutSplitSchema.parse(req.body);

        const result = await db.transaction(async (tx) => {
            const claim = await claimCreate(
                tx as unknown as typeof db,
                userId,
                payload.clientMutationId
            );
            if (!claim.isNew) {
                const [split] = await tx
                    .select()
                    .from(workoutSplits)
                    .where(and(eq(workoutSplits.id, claim.id), eq(workoutSplits.userId, userId)));
                return { split, replayed: true };
            }

            // After the replay check: retrying the create that used the last
            // free slot must not be refused by the routine it made.
            // Thrown so that the claim is rolled back with it.
            const limit = getRoutineLimitForRole(req.userId?.role);
            if (limit !== null && payload.description !== TEMPORARY_WORKOUT_DESCRIPTION) {
                const [saved] = await tx
                    .select({ total: count() })
                    .from(workoutSplits)
                    .where(and(
                        eq(workoutSplits.userId, userId),
                        ne(workoutSplits.description, TEMPORARY_WORKOUT_DESCRIPTION)
                    ));
                if ((saved?.total ?? 0) >= limit) {
                    throw new RoutineLimitReachedError(limit);
                }
            }

            const [split] = await tx
                .insert(workoutSplits)
                .values({
                    id: claim.id,
                    userId,
                    title: payload.title,
                    description: payload.description,
                })
                .returning();
            return { split, replayed: false };
        });

        // Made by an earlier attempt and deleted since.
        if (!result.split) {
            return res.status(404).json({ success: false, message: "Workout split not found" });
        }

        return res.status(result.replayed ? 200 : 201).json({
            success: true,
            message: result.replayed ? "Workout split already created" : "Workout split created",
            split: {
                ...result.split,
                exercises: [],
            },
            splitId: result.split.id,
            replayed: result.replayed,
        });
    } catch (error) {
        // 5 saved routines free, 20 on Premium. 422 rather than 403: the app's
        // sync treats 403 as a lapsed subscription and stops every upload.
        if (error instanceof RoutineLimitReachedError) {
            return res.status(422).json({
                success: false,
                code: "ROUTINE_LIMIT_REACHED",
                message: `You can keep up to ${error.limit} routines.`,
                limit: error.limit,
            });
        }
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to create workout split:", error);
        return res.status(500).json({ success: false, message: "Failed to create workout split" });
    }
});

workoutSplitsRouter.put("/splits/:splitId", async (req: Request<SplitParams>, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const splitId = parseUuidParam(req.params.splitId);
        if (!splitId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const payload = workoutSplitUpdateSchema.parse(req.body);
        const split = await getOwnedSplit(userId, splitId);
        if (!split) {
            return res.status(404).json({ success: false, message: "Workout split not found" });
        }

        const [updatedSplit] = await db
            .update(workoutSplits)
            .set({
                title: payload.title ?? split.title,
                description: payload.description ?? split.description,
                updatedAt: new Date(),
            })
            .where(and(eq(workoutSplits.id, split.id), eq(workoutSplits.userId, userId)))
            .returning();
        const [details] = await getWorkoutSplitDetails(userId, { splitId: updatedSplit!.id });

        return res.status(200).json({
            success: true,
            message: "Workout split updated",
            split: details ?? updatedSplit,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to update workout split:", error);
        return res.status(500).json({ success: false, message: "Failed to update workout split" });
    }
});

workoutSplitsRouter.delete("/splits/:splitId", async (req: Request<SplitParams>, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const splitId = parseUuidParam(req.params.splitId);
        if (!splitId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const split = await getOwnedSplit(userId, splitId);
        if (!split) {
            return res.status(404).json({ success: false, message: "Workout split not found" });
        }

        await db
            .delete(workoutSplits)
            .where(and(eq(workoutSplits.id, splitId), eq(workoutSplits.userId, userId)));

        return res.status(200).json({ success: true, message: "Workout split deleted" });
    } catch (error) {
        console.error("Failed to delete workout split:", error);
        return res.status(500).json({ success: false, message: "Failed to delete workout split" });
    }
});

workoutSplitsRouter.post("/splits/:splitId/exercises", async (
    req: Request<SplitParams>,
    res: Response
) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const splitId = parseUuidParam(req.params.splitId);
        if (!splitId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const payload = workoutExerciseSchema.parse(req.body);
        const split = await getOwnedSplit(userId, splitId);
        if (!split) {
            return res.status(404).json({ success: false, message: "Workout split not found" });
        }

        const catalogExercise = payload.exerciseCatalogId
            ? await getCatalogExercise(payload.exerciseCatalogId)
            : null;
        if (payload.exerciseCatalogId && !catalogExercise) {
            return res.status(404).json({ success: false, message: "Catalog exercise not found" });
        }

        // Every new exercise starts with one empty set so the user can log
        // reps/weight right away without first tapping "Add Set". The set's
        // logged values and completion are only persisted to a session when
        // the workout is finished (see buildFinishExercises), so this default
        // set never reaches workout history unless the user actually checks it.
        const { exercise, sets, replayed } = await db.transaction(async (tx) => {
            const claim = await claimCreate(
                tx as unknown as typeof db,
                userId,
                payload.clientMutationId
            );
            if (!claim.isNew) {
                const [existing] = await tx
                    .select()
                    .from(workoutExercises)
                    .where(and(eq(workoutExercises.id, claim.id), eq(workoutExercises.userId, userId)));
                const existingSets = await tx
                    .select()
                    .from(workoutSets)
                    .where(and(eq(workoutSets.exerciseId, claim.id), eq(workoutSets.userId, userId)))
                    .orderBy(asc(workoutSets.setNumber));
                return { exercise: existing, sets: existingSets, replayed: true };
            }

            const [createdExercise] = await tx
                .insert(workoutExercises)
                .values({
                    id: claim.id,
                    splitId,
                    userId,
                    exerciseCatalogId: payload.exerciseCatalogId ?? null,
                    title: payload.title,
                    targetMuscle: payload.targetMuscle,
                    orderIndex: payload.orderIndex,
                })
                .returning();

            const [createdSet] = await tx
                .insert(workoutSets)
                .values({
                    exerciseId: createdExercise!.id,
                    userId,
                    setNumber: 1,
                    reps: 0,
                    weight: "0",
                    distanceKm: "0",
                    durationMinutes: 0,
                })
                .returning();

            return { exercise: createdExercise, sets: [createdSet!], replayed: false };
        });

        // Made by an earlier attempt and deleted since.
        if (!exercise) {
            return res.status(404).json({ success: false, message: "Workout exercise not found" });
        }

        return res.status(replayed ? 200 : 201).json({
            success: true,
            message: replayed ? "Workout exercise already created" : "Workout exercise created",
            exercise: {
                ...exercise,
                trackingType: catalogExercise?.trackingType === "cardio" ? "cardio" : "strength",
                sets: sets.map(serializePlannedSet),
            },
            exerciseId: exercise.id,
            replayed,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to create workout exercise:", error);
        return res.status(500).json({ success: false, message: "Failed to create workout exercise" });
    }
});

workoutSplitsRouter.get("/exercises/:exerciseId", async (req: Request<ExerciseParams>, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const exerciseId = parseUuidParam(req.params.exerciseId);
        if (!exerciseId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const exercise = await getOwnedExercise(userId, exerciseId);
        if (!exercise) {
            return res.status(404).json({ success: false, message: "Workout exercise not found" });
        }

        const sets = await db
            .select()
            .from(workoutSets)
            .where(and(eq(workoutSets.exerciseId, exercise.id), eq(workoutSets.userId, userId)))
            .orderBy(asc(workoutSets.setNumber));
        const catalogExercise = exercise.exerciseCatalogId
            ? await getCatalogExercise(exercise.exerciseCatalogId)
            : null;

        return res.status(200).json({
            success: true,
            message: "Fetched workout exercise",
            exercise: {
                ...exercise,
                trackingType: catalogExercise?.trackingType === "cardio" ? "cardio" : "strength",
                sets: sets.map(serializePlannedSet),
            },
        });
    } catch (error) {
        console.error("Failed to fetch workout exercise:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch workout exercise" });
    }
});

workoutSplitsRouter.put("/exercises/:exerciseId", async (req: Request<ExerciseParams>, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const exerciseId = parseUuidParam(req.params.exerciseId);
        if (!exerciseId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const payload = workoutExerciseUpdateSchema.parse(req.body);
        const exercise = await getOwnedExercise(userId, exerciseId);
        if (!exercise) {
            return res.status(404).json({ success: false, message: "Workout exercise not found" });
        }

        const nextCatalogId = payload.exerciseCatalogId === undefined
            ? exercise.exerciseCatalogId
            : payload.exerciseCatalogId;
        const catalogExercise = nextCatalogId
            ? await getCatalogExercise(nextCatalogId)
            : null;
        if (nextCatalogId && !catalogExercise) {
            return res.status(404).json({ success: false, message: "Catalog exercise not found" });
        }

        const [updatedExercise] = await db
            .update(workoutExercises)
            .set({
                exerciseCatalogId: nextCatalogId,
                title: payload.title ?? exercise.title,
                targetMuscle: payload.targetMuscle ?? exercise.targetMuscle,
                orderIndex: payload.orderIndex ?? exercise.orderIndex,
            })
            .where(and(eq(workoutExercises.id, exercise.id), eq(workoutExercises.userId, userId)))
            .returning();

        const sets = await db
            .select()
            .from(workoutSets)
            .where(and(eq(workoutSets.exerciseId, exercise.id), eq(workoutSets.userId, userId)))
            .orderBy(asc(workoutSets.setNumber));

        return res.status(200).json({
            success: true,
            message: "Workout exercise updated",
            exercise: {
                ...updatedExercise,
                trackingType: catalogExercise?.trackingType === "cardio" ? "cardio" : "strength",
                sets: sets.map(serializePlannedSet),
            },
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to update workout exercise:", error);
        return res.status(500).json({ success: false, message: "Failed to update workout exercise" });
    }
});

workoutSplitsRouter.delete("/exercises/:exerciseId", async (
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

        const exercise = await getOwnedExercise(userId, exerciseId);
        if (!exercise) {
            return res.status(404).json({ success: false, message: "Workout exercise not found" });
        }

        await db
            .delete(workoutExercises)
            .where(and(eq(workoutExercises.id, exercise.id), eq(workoutExercises.userId, userId)));

        return res.status(200).json({ success: true, message: "Workout exercise deleted" });
    } catch (error) {
        console.error("Failed to delete workout exercise:", error);
        return res.status(500).json({ success: false, message: "Failed to delete workout exercise" });
    }
});

workoutSplitsRouter.post("/exercises/:exerciseId/sets", async (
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

        const payload = workoutSetSchema.parse(req.body);
        const exercise = await getOwnedExercise(userId, exerciseId);
        if (!exercise) {
            return res.status(404).json({ success: false, message: "Workout exercise not found" });
        }

        const { set, replayed } = await db.transaction(async (tx) => {
            const claim = await claimCreate(
                tx as unknown as typeof db,
                userId,
                payload.clientMutationId
            );
            if (!claim.isNew) {
                const [existing] = await tx
                    .select()
                    .from(workoutSets)
                    .where(and(eq(workoutSets.id, claim.id), eq(workoutSets.userId, userId)));
                return { set: existing, replayed: true };
            }

            const [created] = await tx
                .insert(workoutSets)
                .values({
                    id: claim.id,
                    exerciseId,
                    userId,
                    setNumber: payload.setNumber,
                    reps: payload.reps,
                    weight: payload.weight.toString(),
                    distanceKm: payload.distanceKm.toString(),
                    durationMinutes: payload.durationMinutes,
                })
                .returning();
            return { set: created, replayed: false };
        });

        // Made by an earlier attempt and deleted since.
        if (!set) {
            return res.status(404).json({ success: false, message: "Workout set not found" });
        }

        return res.status(replayed ? 200 : 201).json({
            success: true,
            message: replayed ? "Workout set already created" : "Workout set created",
            set: serializePlannedSet(set),
            replayed,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to create workout set:", error);
        return res.status(500).json({ success: false, message: "Failed to create workout set" });
    }
});

workoutSplitsRouter.get("/sets/:setId", async (req: Request<SetParams>, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const setId = parseUuidParam(req.params.setId);
        if (!setId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const set = await getOwnedSet(userId, setId);
        if (!set) {
            return res.status(404).json({ success: false, message: "Workout set not found" });
        }

        return res.status(200).json({
            success: true,
            message: "Fetched workout set",
            set: serializePlannedSet(set),
        });
    } catch (error) {
        console.error("Failed to fetch workout set:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch workout set" });
    }
});

workoutSplitsRouter.put("/sets/:setId", async (req: Request<SetParams>, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const setId = parseUuidParam(req.params.setId);
        if (!setId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const payload = workoutSetUpdateSchema.parse(req.body);
        const set = await getOwnedSet(userId, setId);
        if (!set) {
            return res.status(404).json({ success: false, message: "Workout set not found" });
        }

        const [updatedSet] = await db
            .update(workoutSets)
            .set({
                setNumber: payload.setNumber ?? set.setNumber,
                reps: payload.reps ?? set.reps,
                weight: payload.weight === undefined ? set.weight : payload.weight.toString(),
                distanceKm: payload.distanceKm === undefined ? set.distanceKm : payload.distanceKm.toString(),
                durationMinutes: payload.durationMinutes ?? set.durationMinutes,
            })
            .where(and(eq(workoutSets.id, set.id), eq(workoutSets.userId, userId)))
            .returning();

        return res.status(200).json({
            success: true,
            message: "Workout set updated",
            set: serializePlannedSet(updatedSet!),
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to update workout set:", error);
        return res.status(500).json({ success: false, message: "Failed to update workout set" });
    }
});

workoutSplitsRouter.delete("/sets/:setId", async (req: Request<SetParams>, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const setId = parseUuidParam(req.params.setId);
        if (!setId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const set = await getOwnedSet(userId, setId);
        if (!set) {
            return res.status(404).json({ success: false, message: "Workout set not found" });
        }

        await db
            .delete(workoutSets)
            .where(and(eq(workoutSets.id, set.id), eq(workoutSets.userId, userId)));

        return res.status(200).json({ success: true, message: "Workout set deleted" });
    } catch (error) {
        console.error("Failed to delete workout set:", error);
        return res.status(500).json({ success: false, message: "Failed to delete workout set" });
    }
});
