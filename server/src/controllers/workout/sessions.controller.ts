import express from "express";
import type { Request, Response } from "express";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { ZodError } from "zod";

import { db } from "../../db/index.js";
import { processedMutations } from "../../db/mutations.schema.js";
import { syncUserDailyStreakInTransaction } from "../../services/user-streak.service.js";
import {
    exerciseMuscleTargets,
    muscleGroups,
    workoutDailySummaries,
    workoutMuscleImpacts,
    workoutSessionExercises,
    workoutSessions,
    workoutSessionSets,
    workoutSplits,
} from "../../db/workout.schema.js";
import {
    workoutSessionFinishSchema,
    workoutSessionStartSchema,
    workoutSessionUpdateSchema,
} from "../../utils/workout.zod.js";
import { parseUuidParam } from "../../utils/params.zod.js";
import {
    buildFinishExercises,
    buildWorkoutSnapshot,
    calculateWorkoutTotals,
    cancelStaleWorkoutSessions,
    deleteAbandonedTemporarySplits,
    estimateCaloriesBurned,
    getOwnedSession,
    getOwnedSplit,
    getSessionDetails,
    getUserId,
    serializeSession,
    toDateKey,
    toDecimalString,
    toNumber,
    TEMPORARY_WORKOUT_DESCRIPTION,
} from "./workout.service.js";
import type { SnapshotExercise } from "./workout.service.js";
import { claimMutation } from "../../utils/idempotency.js";
import { resolveOfflineStartedAt } from "../../utils/offline-workout.js";
import { getTodayKey } from "../../utils/date.js";
import { getRequestDateKey, getTimezoneOffsetMinutes, getTrustedTaskDateKey } from "../../utils/task-security.js";

export const workoutSessionsRouter = express.Router();

type SessionParams = {
    sessionId: string;
};

workoutSessionsRouter.get("/sessions", async (req: Request, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        await cancelStaleWorkoutSessions(userId);
        await deleteAbandonedTemporarySplits(userId);

        const sessions = await db
            .select()
            .from(workoutSessions)
            .where(eq(workoutSessions.userId, userId))
            .orderBy(desc(workoutSessions.startedAt));

        return res.status(200).json({
            success: true,
            message: "Fetched workout sessions",
            sessions: sessions.map(serializeSession),
        });
    } catch (error) {
        console.error("Failed to fetch workout sessions:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch workout sessions" });
    }
});

workoutSessionsRouter.get("/sessions/history", async (req: Request, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        await cancelStaleWorkoutSessions(userId);

        const sessions = await db
            .select()
            .from(workoutSessions)
            .where(and(eq(workoutSessions.userId, userId), eq(workoutSessions.status, "completed")))
            .orderBy(desc(workoutSessions.finishedAt), desc(workoutSessions.startedAt));

        return res.status(200).json({
            success: true,
            message: "Fetched completed workout history",
            sessions: await getSessionDetails(userId, sessions),
        });
    } catch (error) {
        console.error("Failed to fetch completed workout history:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch completed workout history" });
    }
});

workoutSessionsRouter.get("/sessions/:sessionId", async (req: Request<SessionParams>, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const sessionId = parseUuidParam(req.params.sessionId);
        if (!sessionId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const session = await getOwnedSession(userId, sessionId);
        if (!session) {
            return res.status(404).json({ success: false, message: "Workout session not found" });
        }

        const [sessionDetail] = await getSessionDetails(userId, [session]);

        return res.status(200).json({
            success: true,
            message: "Fetched workout session",
            session: sessionDetail ?? serializeSession(session),
        });
    } catch (error) {
        console.error("Failed to fetch workout session:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch workout session" });
    }
});

workoutSessionsRouter.post("/sessions/start", async (req: Request, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const payload = workoutSessionStartSchema.parse(req.body);

        // Before the ownership check, so a stuck session on a temporary split
        // is closed -- and that split reclaimed -- even when the start that
        // follows is about to fail for an unrelated reason.
        await cancelStaleWorkoutSessions(userId);

        const split = await getOwnedSplit(userId, payload.splitId);
        if (!split) {
            return res.status(404).json({ success: false, message: "Workout split not found" });
        }

        const startedAt = resolveOfflineStartedAt(payload.startedAt, new Date());

        // Claimed inside the same transaction as the insert, so a start that
        // fails leaves no reservation behind and can be retried cleanly.
        const startResult = await db.transaction(async (tx) => {
            const isNewMutation = await claimMutation(
                tx as unknown as typeof db,
                userId,
                payload.clientMutationId ? `start:${payload.clientMutationId}` : undefined
            );

            if (!isNewMutation) {
                // This upload already started a session. Hand back the one it
                // opened rather than a second one -- two sessions for one
                // workout is exactly what the id exists to prevent.
                //
                // Still-active sessions come first: the case this recovers from
                // is a start that landed and a finish that never ran, which
                // leaves the session it opened active. A completed one is only
                // reached if the finish did run, and returning it lets the
                // finish endpoint answer with its own replay.
                //
                // Cancelled ones are excluded rather than ranked last. A
                // cancelled session here is one the stale-session reaper closed
                // because its finish never arrived -- handing it back would mean
                // finishing a session that is no longer active, which answers
                // 409 forever and strands the upload that is still holding the
                // user's sets. Falling through opens a fresh session for it.
                const [existing] = await tx
                    .select()
                    .from(workoutSessions)
                    .where(and(
                        eq(workoutSessions.userId, userId),
                        eq(workoutSessions.splitId, payload.splitId),
                        inArray(workoutSessions.status, ["active", "completed"])
                    ))
                    .orderBy(
                        sql`CASE WHEN ${workoutSessions.status} = 'active' THEN 0 ELSE 1 END`,
                        desc(workoutSessions.startedAt)
                    )
                    .limit(1);

                if (existing) {
                    return { session: existing, replayed: true };
                }
            }

            const [session] = await tx
                .insert(workoutSessions)
                .values({
                    splitId: payload.splitId,
                    userId,
                    notes: payload.notes,
                    status: "active",
                    startedAt,
                })
                .returning();

            return { session: session!, replayed: false };
        });

        return res.status(startResult.replayed ? 200 : 201).json({
            success: true,
            message: startResult.replayed
                ? "Workout session already started"
                : "Workout session started",
            session: serializeSession(startResult.session),
            replayed: startResult.replayed,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to start workout session:", error);
        return res.status(500).json({ success: false, message: "Failed to start workout session" });
    }
});

workoutSessionsRouter.put("/sessions/:sessionId/cancel", async (
    req: Request<SessionParams>,
    res: Response
) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const sessionId = parseUuidParam(req.params.sessionId);
        if (!sessionId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const session = await getOwnedSession(userId, sessionId);
        if (!session) {
            return res.status(404).json({ success: false, message: "Workout session not found" });
        }

        if (session.status !== "active") {
            return res.status(409).json({ success: false, message: "Only active sessions can be cancelled" });
        }

        const [updatedSession] = await db
            .update(workoutSessions)
            .set({
                status: "cancelled",
                finishedAt: new Date(),
            })
            .where(and(eq(workoutSessions.id, session.id), eq(workoutSessions.userId, userId)))
            .returning();

        return res.status(200).json({
            success: true,
            message: "Workout session cancelled",
            session: serializeSession(updatedSession!),
        });
    } catch (error) {
        console.error("Failed to cancel workout session:", error);
        return res.status(500).json({ success: false, message: "Failed to cancel workout session" });
    }
});

workoutSessionsRouter.put("/sessions/:sessionId", async (req: Request<SessionParams>, res: Response) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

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
                finishedAt: payload.status === "completed" || payload.status === "cancelled"
                    ? new Date()
                    : session.finishedAt,
            })
            .where(and(eq(workoutSessions.id, session.id), eq(workoutSessions.userId, userId)))
            .returning();

        return res.status(200).json({
            success: true,
            message: "Workout session updated",
            session: serializeSession(updatedSession!),
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        console.error("Failed to update workout session:", error);
        return res.status(500).json({ success: false, message: "Failed to update workout session" });
    }
});

workoutSessionsRouter.post("/sessions/:sessionId/finish", async (
    req: Request<SessionParams>,
    res: Response
) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const sessionId = parseUuidParam(req.params.sessionId);
        if (!sessionId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const payload = workoutSessionFinishSchema.parse(req.body);
        const existingSession = await getOwnedSession(userId, sessionId);
        if (!existingSession) {
            return res.status(404).json({ success: false, message: "Workout session not found" });
        }

        if (existingSession.status !== "active") {
            if (payload.clientMutationId && existingSession.status === "completed") {
                const [processed] = await db
                    .select({ id: processedMutations.id })
                    .from(processedMutations)
                    .where(and(
                        eq(processedMutations.userId, userId),
                        eq(processedMutations.clientMutationId, payload.clientMutationId)
                    ))
                    .limit(1);
                if (processed) {
                    const [sessionDetail] = await getSessionDetails(userId, [existingSession]);
                    return res.status(200).json({
                        success: true,
                        message: "Workout session was already finished",
                        session: sessionDetail ?? serializeSession(existingSession),
                        replayed: true,
                    });
                }
            }
            return res.status(409).json({ success: false, message: "Workout session is not active" });
        }

        const normalizedResult = await buildFinishExercises(userId, existingSession, payload);
        if (normalizedResult.error) {
            // The only remaining way to fail: a finish that sent no exercises of
            // its own and whose split has since gone, leaving nothing to record.
            // A finish that carries its own results no longer fails on a missing
            // plan or a retired catalog entry -- those unlink instead, so that a
            // workout uploaded days later is never rejected for a change made to
            // the plan in the meantime.
            return res.status(409).json({ success: false, message: normalizedResult.error });
        }

        const normalizedExercises = normalizedResult.exercises;
        const totals = calculateWorkoutTotals(normalizedExercises);
        const finishedAt = new Date();
        // A queued/offline finish may arrive later, but its activity date must
        // come from the server-recorded session start rather than a client
        // supplied date that could backfill rewards or streaks arbitrarily.
        const timezoneOffset = getTimezoneOffsetMinutes(req.headers["x-timezone-offset"]);
        const workoutDate = getTrustedTaskDateKey(existingSession.startedAt, timezoneOffset);
        const rewardDate = getRequestDateKey(req.headers["x-timezone-offset"], finishedAt);
        const split = existingSession.splitId
            ? await getOwnedSplit(userId, existingSession.splitId)
            : null;
        const caloriesBurned = payload.caloriesBurned ??
            estimateCaloriesBurned(payload.durationMinutes, totals);

        const finishResult = await db.transaction(async (tx) => {
            const [lockedSession] = await tx
                .select()
                .from(workoutSessions)
                .where(and(eq(workoutSessions.id, sessionId), eq(workoutSessions.userId, userId)))
                .for("update");

            if (!lockedSession) {
                throw new Error("Workout session is not active");
            }

            const isNewMutation = await claimMutation(
                tx as unknown as typeof db,
                userId,
                payload.clientMutationId
            );
            if (!isNewMutation && lockedSession.status === "completed") {
                return {
                    session: lockedSession,
                    replayed: true,
                };
            }
            if (!isNewMutation) {
                throw new Error("Workout mutation was already used");
            }
            if (lockedSession.status !== "active") {
                throw new Error("Workout session is not active");
            }

            await tx
                .delete(workoutSessionSets)
                .where(and(eq(workoutSessionSets.sessionId, sessionId), eq(workoutSessionSets.userId, userId)));
            await tx
                .delete(workoutSessionExercises)
                .where(and(eq(workoutSessionExercises.sessionId, sessionId), eq(workoutSessionExercises.userId, userId)));
            await tx
                .delete(workoutMuscleImpacts)
                .where(and(eq(workoutMuscleImpacts.sessionId, sessionId), eq(workoutMuscleImpacts.userId, userId)));

            const catalogIds = Array.from(new Set(
                normalizedExercises
                    .map((exercise) => exercise.exerciseCatalogId)
                    .filter((id): id is string => Boolean(id))
            ));
            const targetRows = catalogIds.length > 0
                ? await tx
                    .select({
                        exerciseId: exerciseMuscleTargets.exerciseId,
                        muscleGroupId: exerciseMuscleTargets.muscleGroupId,
                        percentage: exerciseMuscleTargets.percentage,
                        muscleName: muscleGroups.name,
                    })
                    .from(exerciseMuscleTargets)
                    .innerJoin(muscleGroups, eq(exerciseMuscleTargets.muscleGroupId, muscleGroups.id))
                    .where(inArray(exerciseMuscleTargets.exerciseId, catalogIds))
                : [];
            const targetsByExerciseId = new Map<string, typeof targetRows>();
            targetRows.forEach((target) => {
                const current = targetsByExerciseId.get(target.exerciseId) ?? [];
                current.push(target);
                targetsByExerciseId.set(target.exerciseId, current);
            });
            const impacts = new Map<string, {
                muscleGroupId: string;
                muscleNameSnapshot: string;
                sets: number;
                reps: number;
                volume: number;
            }>();
            const snapshotExercises: SnapshotExercise[] = [];

            for (const exercise of normalizedExercises) {
                const [createdExercise] = await tx
                    .insert(workoutSessionExercises)
                    .values({
                        sessionId,
                        userId,
                        exerciseCatalogId: exercise.exerciseCatalogId,
                        workoutExerciseId: exercise.workoutExerciseId,
                        nameSnapshot: exercise.nameSnapshot,
                        orderIndex: exercise.orderIndex,
                    })
                    .returning();

                const snapshotSets: SnapshotExercise["sets"] = [];
                for (const set of exercise.sets) {
                    const [createdSet] = await tx
                        .insert(workoutSessionSets)
                        .values({
                            sessionExerciseId: createdExercise!.id,
                            sessionId,
                            userId,
                            setNumber: set.setNumber,
                            reps: set.reps,
                            weight: set.weight.toString(),
                            distanceKm: set.distanceKm.toString(),
                            durationMinutes: set.durationMinutes,
                            isCompleted: set.isCompleted,
                        })
                        .returning();

                    snapshotSets.push({
                        id: set.sourceSetId ?? createdSet!.id,
                        setNumber: set.setNumber,
                        reps: set.reps,
                        weight: set.weight,
                        distanceKm: set.distanceKm,
                        durationMinutes: set.durationMinutes,
                        completed: set.isCompleted,
                    });

                    if (!set.isCompleted || !exercise.exerciseCatalogId) {
                        continue;
                    }

                    const targets = targetsByExerciseId.get(exercise.exerciseCatalogId) ?? [];
                    targets.forEach((target) => {
                        const percentage = target.percentage / 100;
                        const current = impacts.get(target.muscleGroupId) ?? {
                            muscleGroupId: target.muscleGroupId,
                            muscleNameSnapshot: target.muscleName,
                            sets: 0,
                            reps: 0,
                            volume: 0,
                        };

                        current.sets += percentage;
                        current.reps += set.reps * percentage;
                        current.volume += set.reps * set.weight * percentage;
                        impacts.set(target.muscleGroupId, current);
                    });
                }

                snapshotExercises.push({
                    id: exercise.workoutExerciseId ?? createdExercise!.id,
                    exerciseCatalogId: exercise.exerciseCatalogId,
                    trackingType: exercise.trackingType,
                    title: exercise.nameSnapshot,
                    targetMuscle: exercise.targetMuscle,
                    orderIndex: exercise.orderIndex,
                    sets: snapshotSets,
                });
            }

            if (impacts.size > 0) {
                await tx.insert(workoutMuscleImpacts).values(
                    Array.from(impacts.values()).map((impact) => ({
                        sessionId,
                        userId,
                        muscleGroupId: impact.muscleGroupId,
                        muscleNameSnapshot: impact.muscleNameSnapshot,
                        sets: toDecimalString(impact.sets),
                        reps: toDecimalString(impact.reps),
                        volume: toDecimalString(impact.volume),
                    }))
                );
            }

            const snapshot = buildWorkoutSnapshot(
                existingSession,
                split,
                snapshotExercises,
                totals
            );

            await tx
                .insert(workoutDailySummaries)
                .values({
                    userId,
                    summaryDate: workoutDate,
                    totalSessions: 1,
                    totalDurationMinutes: payload.durationMinutes,
                    totalCaloriesBurned: caloriesBurned.toString(),
                    totalSets: totals.totalSets,
                    totalReps: totals.totalReps,
                    totalVolume: toDecimalString(totals.totalVolume),
                })
                .onConflictDoUpdate({
                    target: [workoutDailySummaries.userId, workoutDailySummaries.summaryDate],
                    set: {
                        totalSessions: sql`${workoutDailySummaries.totalSessions} + 1`,
                        totalDurationMinutes: sql`${workoutDailySummaries.totalDurationMinutes} + ${payload.durationMinutes}`,
                        totalCaloriesBurned: sql`${workoutDailySummaries.totalCaloriesBurned} + ${caloriesBurned.toString()}`,
                        totalSets: sql`${workoutDailySummaries.totalSets} + ${totals.totalSets}`,
                        totalReps: sql`${workoutDailySummaries.totalReps} + ${totals.totalReps}`,
                        totalVolume: sql`${workoutDailySummaries.totalVolume} + ${toDecimalString(totals.totalVolume)}`,
                        updatedAt: new Date(),
                    },
                });

            const [session] = await tx
                .update(workoutSessions)
                .set({
                    status: "completed",
                    durationMinutes: payload.durationMinutes,
                    notes: payload.notes,
                    caloriesBurned: caloriesBurned.toString(),
                    snapshot,
                    finishedAt,
                    activityDate: workoutDate,
                })
                .where(and(
                    eq(workoutSessions.id, sessionId),
                    eq(workoutSessions.userId, userId),
                    eq(workoutSessions.status, "active")
                ))
                .returning();

            if (!session) {
                throw new Error("Workout session is not active");
            }

            await syncUserDailyStreakInTransaction(
                tx as unknown as typeof db,
                userId,
                workoutDate
            );

            // Empty workouts use a real split while logging so all existing
            // exercise/set validation remains intact. Remove that one-time
            // plan after its completed snapshot has been safely stored.
            if (split?.description === TEMPORARY_WORKOUT_DESCRIPTION) {
                await tx
                    .delete(workoutSplits)
                    .where(and(eq(workoutSplits.id, split.id), eq(workoutSplits.userId, userId)));
            }

            return { session, replayed: false };
        });

        const [sessionDetail] = await getSessionDetails(userId, [finishResult.session]);

        // Finishing makes the workout_session challenge claimable. The Aura is
        // collected by the user, or swept once the day closes.
        return res.status(200).json({
            success: true,
            message: "Workout session finished",
            session: sessionDetail ?? serializeSession(finishResult.session),
            replayed: finishResult.replayed,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid input" });
        }

        if (error instanceof Error && error.message === "Workout session is not active") {
            return res.status(409).json({ success: false, message: "Workout session is not active" });
        }
        if (error instanceof Error && error.message === "Workout mutation was already used") {
            return res.status(409).json({ success: false, message: "Workout mutation was already used" });
        }

        console.error("Failed to finish workout session:", error);
        return res.status(500).json({ success: false, message: "Failed to finish workout session" });
    }
});

workoutSessionsRouter.delete("/sessions/:sessionId", async (
    req: Request<SessionParams>,
    res: Response
) => {
    try {
        const userId = getUserId(req, res);
        if (!userId) return;

        const sessionId = parseUuidParam(req.params.sessionId);
        if (!sessionId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const session = await getOwnedSession(userId, sessionId);
        if (!session) {
            return res.status(404).json({ success: false, message: "Workout session not found" });
        }

        const sessionSets = await db
            .select()
            .from(workoutSessionSets)
            .where(and(eq(workoutSessionSets.sessionId, sessionId), eq(workoutSessionSets.userId, userId)));
        const completedSets = sessionSets.filter((set) => set.isCompleted);
        const deletedTotals = {
            totalSets: completedSets.length,
            totalReps: completedSets.reduce((sum, set) => sum + set.reps, 0),
            totalVolume: completedSets.reduce((sum, set) => sum + set.reps * toNumber(set.weight), 0),
        };
        const summaryDate = session.activityDate
            ?? (session.finishedAt ? toDateKey(session.finishedAt) : null);

        await db.transaction(async (tx) => {
            if (session.status === "completed" && summaryDate) {
                await tx
                    .update(workoutDailySummaries)
                    .set({
                        totalSessions: sql`GREATEST(${workoutDailySummaries.totalSessions} - 1, 0)`,
                        totalDurationMinutes: sql`GREATEST(${workoutDailySummaries.totalDurationMinutes} - ${session.durationMinutes}, 0)`,
                        totalCaloriesBurned: sql`GREATEST(${workoutDailySummaries.totalCaloriesBurned} - ${toDecimalString(toNumber(session.caloriesBurned))}, 0)`,
                        totalSets: sql`GREATEST(${workoutDailySummaries.totalSets} - ${deletedTotals.totalSets}, 0)`,
                        totalReps: sql`GREATEST(${workoutDailySummaries.totalReps} - ${deletedTotals.totalReps}, 0)`,
                        totalVolume: sql`GREATEST(${workoutDailySummaries.totalVolume} - ${toDecimalString(deletedTotals.totalVolume)}, 0)`,
                        updatedAt: new Date(),
                    })
                    .where(and(
                        eq(workoutDailySummaries.userId, userId),
                        eq(workoutDailySummaries.summaryDate, summaryDate)
                    ));
            }

            await tx
                .delete(workoutSessions)
                .where(and(eq(workoutSessions.id, session.id), eq(workoutSessions.userId, userId)));

            if (summaryDate) {
                await syncUserDailyStreakInTransaction(
                    tx as unknown as typeof db,
                    userId,
                    summaryDate
                );
            }
        });

        return res.status(200).json({ success: true, message: "Workout session deleted" });
    } catch (error) {
        console.error("Failed to delete workout session:", error);
        return res.status(500).json({ success: false, message: "Failed to delete workout session" });
    }
});
