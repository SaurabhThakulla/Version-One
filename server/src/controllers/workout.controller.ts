import express from "express";
import type { Request, Response } from "express";
import { and, asc, desc, eq } from "drizzle-orm";

import { db } from "../db/index.js";
import {
    workoutExercises,
    workoutSessions,
    workoutSets,
    workoutSplits,
} from "../db/workout.schema.js";
import {
    workoutExerciseSchema,
    workoutExerciseUpdateSchema,
    workoutSetSchema,
    workoutSetUpdateSchema,
    workoutSessionFinishSchema,
    workoutSessionStartSchema,
    workoutSessionUpdateSchema,
    workoutSplitSchema,
    workoutSplitUpdateSchema,
} from "../utils/workout.zod.js";
import { ZodError } from "zod";
import { parseUuidParam } from "../utils/params.zod.js";

export const workoutRouter = express.Router();

type SplitParams = {
    splitId: string;
};

type ExerciseParams = {
    exerciseId: string;
};

type SessionParams = {
    sessionId: string;
};

type SetParams = {
    setId: string;
};

type WorkoutSplitDetail = {
    id: string;
    title: string;
    description: string;
    createdAt: string;
    updatedAt: string;
    exercises: Array<{
        id: string;
        title: string;
        targetMuscle: string;
        orderIndex: number;
        sets: Array<{
            id: string;
            setNumber: number;
            reps: number;
            weight: number;
            completed: boolean;
        }>;
    }>;
};

type WorkoutSnapshot = {
    splitId: string;
    title: string;
    category: string;
    exercises: WorkoutSplitDetail["exercises"];
    totalSets: number;
    totalReps: number;
    totalVolume: number;
    muscleGroups: Array<{
        name: string;
        sets: number;
        volume: number;
    }>;
};

const fallbackMuscleForExercise = (title: string) => {
    const normalized = title.toLowerCase();

    if (normalized.includes("press") || normalized.includes("push")) return "Chest";
    if (normalized.includes("squat") || normalized.includes("lunge")) return "Legs";
    if (normalized.includes("pull") || normalized.includes("row")) return "Back";
    if (normalized.includes("curl")) return "Arms";
    if (normalized.includes("shoulder")) return "Shoulders";
    return "Full Body";
};

const makeWorkoutSnapshot = (
    split: WorkoutSplitDetail,
    completedSetIds?: string[]
): WorkoutSnapshot => {
    const completedIds = completedSetIds ? new Set(completedSetIds) : null;
    const exercises = split.exercises
        .map((exercise) => ({
            ...exercise,
            targetMuscle: exercise.targetMuscle.trim() || fallbackMuscleForExercise(exercise.title),
            sets: completedIds
                ? exercise.sets.filter((set) => completedIds.has(set.id))
                : exercise.sets.filter((set) => set.reps > 0),
        }))
        .filter((exercise) => exercise.sets.length > 0);
    const muscleTotals = new Map<string, { sets: number; volume: number }>();
    let totalSets = 0;
    let totalReps = 0;
    let totalVolume = 0;

    exercises.forEach((exercise) => {
        const volume = exercise.sets.reduce((sum, set) => sum + set.reps * set.weight, 0);
        const reps = exercise.sets.reduce((sum, set) => sum + set.reps, 0);
        const current = muscleTotals.get(exercise.targetMuscle) ?? { sets: 0, volume: 0 };

        totalSets += exercise.sets.length;
        totalReps += reps;
        totalVolume += volume;
        muscleTotals.set(exercise.targetMuscle, {
            sets: current.sets + exercise.sets.length,
            volume: current.volume + volume,
        });
    });

    return {
        splitId: split.id,
        title: split.title,
        category: split.description.trim() || "Workout Split",
        exercises,
        totalSets,
        totalReps,
        totalVolume,
        muscleGroups: Array.from(muscleTotals, ([name, values]) => ({ name, ...values })),
    };
};

const estimateCaloriesBurned = (durationMinutes: number, snapshot: WorkoutSnapshot) => {
    if (durationMinutes === 0 && snapshot.totalVolume === 0) {
        return 0;
    }

    return Math.round(
        durationMinutes * 6 +
        Math.min(snapshot.totalVolume / 120, 180) +
        snapshot.totalSets * 2
    );
};

const getWorkoutSplitDetails = async (userId: string): Promise<WorkoutSplitDetail[]> => {
    const splits = await db
        .select()
        .from(workoutSplits)
        .where(eq(workoutSplits.userId, userId))
        .orderBy(asc(workoutSplits.createdAt));

    const exercises = await db
        .select()
        .from(workoutExercises)
        .where(eq(workoutExercises.userId, userId))
        .orderBy(asc(workoutExercises.orderIndex));

    const sets = await db
        .select()
        .from(workoutSets)
        .where(eq(workoutSets.userId, userId))
        .orderBy(asc(workoutSets.setNumber));

    return splits.map((split) => ({
        id: split.id,
        title: split.title,
        description: split.description,
        createdAt: split.createdAt.toISOString(),
        updatedAt: split.updatedAt.toISOString(),
        exercises: exercises
            .filter((exercise) => exercise.splitId === split.id)
            .map((exercise) => ({
                id: exercise.id,
                title: exercise.title,
                targetMuscle: exercise.targetMuscle,
                orderIndex: exercise.orderIndex,
                sets: sets
                    .filter((set) => set.exerciseId === exercise.id)
                    .map((set) => ({
                        id: set.id,
                        setNumber: set.setNumber,
                        reps: set.reps,
                        weight: set.weight,
                        completed: set.completed,
                    })),
            })),
    }));
};

const getOwnedSplit = async (userId: string, splitId: string) => {
    const splits = await db
        .select()
        .from(workoutSplits)
        .where(and(eq(workoutSplits.id, splitId), eq(workoutSplits.userId, userId)));

    return splits[0] ?? null;
};

const getOwnedExercise = async (userId: string, exerciseId: string) => {
    const exercises = await db
        .select()
        .from(workoutExercises)
        .where(and(eq(workoutExercises.id, exerciseId), eq(workoutExercises.userId, userId)));

    return exercises[0] ?? null;
};

const getOwnedSet = async (userId: string, setId: string) => {
    const sets = await db
        .select()
        .from(workoutSets)
        .where(and(eq(workoutSets.id, setId), eq(workoutSets.userId, userId)));

    return sets[0] ?? null;
};

const getOwnedSession = async (userId: string, sessionId: string) => {
    const sessions = await db
        .select()
        .from(workoutSessions)
        .where(and(eq(workoutSessions.id, sessionId), eq(workoutSessions.userId, userId)));

    return sessions[0] ?? null;
};

workoutRouter.get("/splits", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const splits = await getWorkoutSplitDetails(userId);

        return res.status(200).json({
            success: true,
            message: "Fetched workout splits",
            splits,
        });
    } catch (error) {
        console.error("Failed to fetch workout splits:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch workout splits",
        });
    }
});

workoutRouter.get("/splits/:splitId", async (req: Request<SplitParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
        const splitId = parseUuidParam(req.params.splitId);
        if (!splitId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const split = await getOwnedSplit(userId, splitId);

        if (!split) {
            return res.status(404).json({ success: false, message: "Workout split not found" });
        }

        const details = await getWorkoutSplitDetails(userId);
        const selectedSplit = details.find((item) => item.id === split.id);

        return res.status(200).json({
            success: true,
            message: "Fetched workout split",
            split: selectedSplit ?? split,
        });
    } catch (error) {
        console.error("Failed to fetch workout split:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch workout split" });
    }
});

workoutRouter.post("/splits", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const payload = workoutSplitSchema.parse(req.body);

        const [split] = await db
            .insert(workoutSplits)
            .values({
                userId,
                title: payload.title,
                description: payload.description ?? "",
            })
            .returning();

        if (!split) {
            return res.status(500).json({ success: false, message: "Failed to create workout split" });
        }

        return res.status(201).json({
            success: true,
            message: "Workout split created",
            split,
            splitId: split.id,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to create workout split:", error);
        return res.status(500).json({ success: false, message: "Failed to create workout split" });
    }
});

workoutRouter.put("/splits/:splitId", async (req: Request<SplitParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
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

        return res.status(200).json({
            success: true,
            message: "Workout split updated",
            split: updatedSplit,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to update workout split:", error);
        return res.status(500).json({ success: false, message: "Failed to update workout split" });
    }
});

workoutRouter.delete("/splits/:splitId", async (req: Request<SplitParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
        const splitId = parseUuidParam(req.params.splitId);
        if (!splitId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const exercises = await db
            .select({ id: workoutExercises.id })
            .from(workoutExercises)
            .where(and(eq(workoutExercises.splitId, splitId), eq(workoutExercises.userId, userId)));

        for (const exercise of exercises) {
            await db.delete(workoutSets).where(and(eq(workoutSets.exerciseId, exercise.id), eq(workoutSets.userId, userId)));
        }

        await db.delete(workoutExercises).where(and(eq(workoutExercises.splitId, splitId), eq(workoutExercises.userId, userId)));
        await db.delete(workoutSplits).where(and(eq(workoutSplits.id, splitId), eq(workoutSplits.userId, userId)));

        return res.status(200).json({
            success: true,
            message: "Workout split deleted",
        });
    } catch (error) {
        console.error("Failed to delete workout split:", error);
        return res.status(500).json({ success: false, message: "Failed to delete workout split" });
    }
});

workoutRouter.post("/splits/:splitId/exercises", async (req: Request<SplitParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
        const splitId = parseUuidParam(req.params.splitId);
        if (!splitId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const payload = workoutExerciseSchema.parse(req.body);

        const split = await getOwnedSplit(userId, splitId);
        if (!split) {
            return res.status(404).json({ success: false, message: "Workout split not found" });
        }

        const [exercise] = await db
            .insert(workoutExercises)
            .values({
                splitId,
                userId,
                title: payload.title,
                targetMuscle: payload.targetMuscle ?? "",
                orderIndex: payload.orderIndex ?? 0,
            })
            .returning();

        return res.status(201).json({
            success: true,
            message: "Workout exercise created",
            exercise,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to create workout exercise:", error);
        return res.status(500).json({ success: false, message: "Failed to create workout exercise" });
    }
});

workoutRouter.get("/exercises/:exerciseId", async (req: Request<ExerciseParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
        const exerciseId = parseUuidParam(req.params.exerciseId);
        if (!exerciseId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const exercise = await getOwnedExercise(userId, exerciseId);

        if (!exercise) {
            return res.status(404).json({ success: false, message: "Workout exercise not found" });
        }

        return res.status(200).json({ success: true, message: "Fetched workout exercise", exercise });
    } catch (error) {
        console.error("Failed to fetch workout exercise:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch workout exercise" });
    }
});

workoutRouter.put("/exercises/:exerciseId", async (req: Request<ExerciseParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
        const exerciseId = parseUuidParam(req.params.exerciseId);
        if (!exerciseId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const payload = workoutExerciseUpdateSchema.parse(req.body);
        const exercise = await getOwnedExercise(userId, exerciseId);

        if (!exercise) {
            return res.status(404).json({ success: false, message: "Workout exercise not found" });
        }

        const [updatedExercise] = await db
            .update(workoutExercises)
            .set({
                title: payload.title ?? exercise.title,
                targetMuscle: payload.targetMuscle ?? exercise.targetMuscle,
                orderIndex: payload.orderIndex ?? exercise.orderIndex,
            })
            .where(and(eq(workoutExercises.id, exercise.id), eq(workoutExercises.userId, userId)))
            .returning();

        return res.status(200).json({ success: true, message: "Workout exercise updated", exercise: updatedExercise });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to update workout exercise:", error);
        return res.status(500).json({ success: false, message: "Failed to update workout exercise" });
    }
});

workoutRouter.delete("/exercises/:exerciseId", async (req: Request<ExerciseParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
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

workoutRouter.post("/exercises/:exerciseId/sets", async (req: Request<ExerciseParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
        const exerciseId = parseUuidParam(req.params.exerciseId);
        if (!exerciseId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const payload = workoutSetSchema.parse(req.body);

        const exercise = await getOwnedExercise(userId, exerciseId);
        if (!exercise) {
            return res.status(404).json({ success: false, message: "Workout exercise not found" });
        }

        const [set] = await db
            .insert(workoutSets)
            .values({
                exerciseId,
                userId,
                setNumber: payload.setNumber,
                reps: payload.reps,
                weight: payload.weight ?? 0,
                completed: payload.completed ?? false,
            })
            .returning();

        return res.status(201).json({
            success: true,
            message: "Workout set created",
            set,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to create workout set:", error);
        return res.status(500).json({ success: false, message: "Failed to create workout set" });
    }
});

workoutRouter.get("/sets/:setId", async (req: Request<SetParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
        const setId = parseUuidParam(req.params.setId);
        if (!setId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const set = await getOwnedSet(userId, setId);

        if (!set) {
            return res.status(404).json({ success: false, message: "Workout set not found" });
        }

        return res.status(200).json({ success: true, message: "Fetched workout set", set });
    } catch (error) {
        console.error("Failed to fetch workout set:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch workout set" });
    }
});

workoutRouter.put("/sets/:setId", async (req: Request<SetParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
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
                weight: payload.weight ?? set.weight,
                completed: payload.completed ?? set.completed,
            })
            .where(and(eq(workoutSets.id, set.id), eq(workoutSets.userId, userId)))
            .returning();

        return res.status(200).json({ success: true, message: "Workout set updated", set: updatedSet });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to update workout set:", error);
        return res.status(500).json({ success: false, message: "Failed to update workout set" });
    }
});

workoutRouter.delete("/sets/:setId", async (req: Request<SetParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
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

workoutRouter.get("/sessions", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const sessions = await db
            .select()
            .from(workoutSessions)
            .where(eq(workoutSessions.userId, userId))
            .orderBy(asc(workoutSessions.startedAt));

        return res.status(200).json({
            success: true,
            message: "Fetched workout sessions",
            sessions,
        });
    } catch (error) {
        console.error("Failed to fetch workout sessions:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch workout sessions" });
    }
});

workoutRouter.get("/sessions/history", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const sessions = await db
            .select()
            .from(workoutSessions)
            .where(and(eq(workoutSessions.userId, userId), eq(workoutSessions.status, "completed")))
            .orderBy(desc(workoutSessions.finishedAt), desc(workoutSessions.startedAt));
        const splits = await getWorkoutSplitDetails(userId);
        const splitById = new Map(splits.map((split) => [split.id, split]));

        const history = sessions.map((session) => {
            const currentSplit = session.splitId ? splitById.get(session.splitId) : undefined;
            const snapshot = (session.snapshot as WorkoutSnapshot | null) ??
                (currentSplit ? makeWorkoutSnapshot(currentSplit) : null);

            return {
                ...session,
                snapshot,
                caloriesBurned: session.caloriesBurned ||
                    (snapshot ? estimateCaloriesBurned(session.durationMinutes, snapshot) : 0),
                totalVolume: snapshot?.totalVolume ?? 0,
            };
        });

        return res.status(200).json({
            success: true,
            message: "Fetched completed workout history",
            sessions: history,
        });
    } catch (error) {
        console.error("Failed to fetch completed workout history:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch completed workout history" });
    }
});

workoutRouter.get("/sessions/:sessionId", async (req: Request<SessionParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
        const sessionId = parseUuidParam(req.params.sessionId);
        if (!sessionId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const session = await getOwnedSession(userId, sessionId);

        if (!session) {
            return res.status(404).json({ success: false, message: "Workout session not found" });
        }

        return res.status(200).json({ success: true, message: "Fetched workout session", session });
    } catch (error) {
        console.error("Failed to fetch workout session:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch workout session" });
    }
});

workoutRouter.post("/sessions/start", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const payload = workoutSessionStartSchema.parse(req.body);

        const split = await getOwnedSplit(userId, payload.splitId);
        if (!split) {
            return res.status(404).json({ success: false, message: "Workout split not found" });
        }

        const [session] = await db
            .insert(workoutSessions)
            .values({
                splitId: payload.splitId,
                userId,
                notes: payload.notes ?? "",
                status: "active",
            })
            .returning();

        return res.status(201).json({
            success: true,
            message: "Workout session started",
            session,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to start workout session:", error);
        return res.status(500).json({ success: false, message: "Failed to start workout session" });
    }
});

workoutRouter.put("/sessions/:sessionId", async (req: Request<SessionParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
        const sessionId = parseUuidParam(req.params.sessionId);
        if (!sessionId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const payload = workoutSessionUpdateSchema.parse(req.body);
        const session = await getOwnedSession(userId, sessionId);

        if (!session) {
            return res.status(404).json({ success: false, message: "Workout session not found" });
        }

        const [updatedSession] = await db
            .update(workoutSessions)
            .set({
                status: payload.status ?? session.status,
                notes: payload.notes ?? session.notes,
                durationMinutes: payload.durationMinutes ?? session.durationMinutes,
                finishedAt: payload.status === "completed" ? new Date() : session.finishedAt,
            })
            .where(and(eq(workoutSessions.id, session.id), eq(workoutSessions.userId, userId)))
            .returning();

        return res.status(200).json({ success: true, message: "Workout session updated", session: updatedSession });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to update workout session:", error);
        return res.status(500).json({ success: false, message: "Failed to update workout session" });
    }
});

workoutRouter.post("/sessions/:sessionId/finish", async (req: Request<SessionParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
        const sessionId = parseUuidParam(req.params.sessionId);
        if (!sessionId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const payload = workoutSessionFinishSchema.parse(req.body);

        const existingSession = await getOwnedSession(userId, sessionId);
        if (!existingSession) {
            return res.status(404).json({ success: false, message: "Workout session not found" });
        }

        const splits = await getWorkoutSplitDetails(userId);
        const split = splits.find((item) => item.id === existingSession.splitId);
        if (!split) {
            return res.status(409).json({ success: false, message: "Workout split is no longer available" });
        }

        const snapshot = makeWorkoutSnapshot(split, payload.completedSetIds);
        const durationMinutes = payload.durationMinutes ?? 0;

        const [updatedSession] = await db
            .update(workoutSessions)
            .set({
                status: "completed",
                durationMinutes,
                notes: payload.notes ?? "",
                caloriesBurned: estimateCaloriesBurned(durationMinutes, snapshot),
                snapshot,
                finishedAt: new Date(),
            })
            .where(and(eq(workoutSessions.id, sessionId), eq(workoutSessions.userId, userId)))
            .returning();

        return res.status(200).json({
            success: true,
            message: "Workout session finished",
            session: updatedSession,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to finish workout session:", error);
        return res.status(500).json({ success: false, message: "Failed to finish workout session" });
    }
});

workoutRouter.delete("/sessions/:sessionId", async (req: Request<SessionParams>, res: Response) => {
    try {
        const userId = req.userId!.id;
        const sessionId = parseUuidParam(req.params.sessionId);
        if (!sessionId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const session = await getOwnedSession(userId, sessionId);

        if (!session) {
            return res.status(404).json({ success: false, message: "Workout session not found" });
        }

        await db
            .delete(workoutSessions)
            .where(and(eq(workoutSessions.id, session.id), eq(workoutSessions.userId, userId)));

        return res.status(200).json({ success: true, message: "Workout session deleted" });
    } catch (error) {
        console.error("Failed to delete workout session:", error);
        return res.status(500).json({ success: false, message: "Failed to delete workout session" });
    }
});
