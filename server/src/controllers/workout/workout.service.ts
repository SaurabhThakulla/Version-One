import type { Request, Response } from "express";
import { and, asc, desc, eq, gt, gte, inArray, lt, ne, notExists, sql } from "drizzle-orm";

import { db } from "../../db/index.js";
import {
    exerciseCatalog,
    exerciseMuscleTargets,
    muscleGroups,
    workoutDailySummaries,
    workoutExercises,
    workoutMuscleImpacts,
    workoutSessionExercises,
    workoutSessions,
    workoutSessionSets,
    workoutSets,
    workoutSplits,
} from "../../db/workout.schema.js";
import { workoutSessionFinishSchema } from "../../utils/workout.zod.js";
import { getStaleSessionCutoff } from "../../utils/offline-workout.js";

export type WorkoutTrackingType = "strength" | "cardio";
export const TEMPORARY_WORKOUT_DESCRIPTION = "__temporary_workout__";

export type WorkoutSplitDetail = {
    id: string;
    title: string;
    description: string;
    createdAt: string;
    updatedAt: string;
    exercises: Array<{
        id: string;
        exerciseCatalogId: string | null;
        trackingType: WorkoutTrackingType;
        title: string;
        targetMuscle: string;
        orderIndex: number;
        sets: Array<{
            id: string;
            setNumber: number;
            reps: number;
            weight: number;
            distanceKm: number;
            durationMinutes: number;
            createdAt: Date;
        }>;
        createdAt: Date;
    }>;
};

export type NormalizedFinishSet = {
    sourceSetId: string | null;
    setNumber: number;
    reps: number;
    weight: number;
    distanceKm: number;
    durationMinutes: number;
    isCompleted: boolean;
};

export type NormalizedFinishExercise = {
    workoutExerciseId: string | null;
    exerciseCatalogId: string | null;
    trackingType: WorkoutTrackingType;
    nameSnapshot: string;
    targetMuscle: string;
    orderIndex: number;
    sets: NormalizedFinishSet[];
};

export type SnapshotExercise = {
    id: string;
    exerciseCatalogId: string | null;
    trackingType: WorkoutTrackingType;
    title: string;
    targetMuscle: string;
    orderIndex: number;
    sets: Array<{
        id: string;
        setNumber: number;
        reps: number;
        weight: number;
        distanceKm: number;
        durationMinutes: number;
        completed: boolean;
    }>;
};

export type WorkoutSnapshot = {
    splitId: string | null;
    title: string;
    category: string;
    exercises: SnapshotExercise[];
    totalSets: number;
    totalReps: number;
    totalVolume: number;
    totalDistanceKm: number;
    totalCardioMinutes: number;
    muscleGroups: Array<{
        name: string;
        sets: number;
        volume: number;
    }>;
};

export type WorkoutTotals = {
    totalSets: number;
    totalReps: number;
    totalVolume: number;
    totalDistanceKm: number;
    totalCardioMinutes: number;
};

export type DailySummaryTotals = {
    sessions: number;
    durationMinutes: number;
    caloriesBurned: number;
    sets: number;
    reps: number;
    volume: number;
};

export const toNumber = (value: string | number | null | undefined) => Number(value ?? 0);
export const toDecimalString = (value: number) => round2(value).toString();
export const round2 = (value: number) => Math.round(value * 100) / 100;
export const toDateKey = (date: Date) => date.toISOString().slice(0, 10);

export const getUserId = (req: Request, res: Response) => {
    const userId = req.userId?.id;

    if (!userId) {
        res.status(401).json({ success: false, message: "Unauthenticated" });
        return null;
    }

    return userId;
};

export const isUniqueViolation = (error: unknown) =>
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "23505";

const DEFAULT_MUSCLE_LABEL = "Unassigned";
const getMuscleLabel = (targetMuscle: string | null | undefined) =>
    targetMuscle?.trim() || DEFAULT_MUSCLE_LABEL;
const normalizeTrackingType = (trackingType: string | null | undefined): WorkoutTrackingType =>
    trackingType === "cardio" ? "cardio" : "strength";

export const getRangeStartDate = (range: "week" | "month" | "year") => {
    const date = new Date();
    date.setUTCHours(0, 0, 0, 0);

    if (range === "week") date.setUTCDate(date.getUTCDate() - 6);
    if (range === "month") date.setUTCDate(date.getUTCDate() - 29);
    if (range === "year") date.setUTCDate(date.getUTCDate() - 364);

    return date;
};

export const getCalendarWeekStartKey = () => {
    const date = new Date();
    date.setUTCHours(0, 0, 0, 0);
    const diff = (date.getUTCDay() + 6) % 7;
    date.setUTCDate(date.getUTCDate() - diff);
    return toDateKey(date);
};

export const getCalendarMonthStartKey = () => {
    const date = new Date();
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-01`;
};

export const serializePlannedSet = (set: typeof workoutSets.$inferSelect) => ({
    id: set.id,
    setNumber: set.setNumber,
    reps: set.reps,
    weight: toNumber(set.weight),
    distanceKm: toNumber(set.distanceKm),
    durationMinutes: set.durationMinutes,
    createdAt: set.createdAt,
});

export const serializeSession = (session: typeof workoutSessions.$inferSelect) => ({
    ...session,
    caloriesBurned: toNumber(session.caloriesBurned),
    snapshot: session.snapshot ?? null,
});

export const calculateWorkoutTotals = (exercises: NormalizedFinishExercise[]): WorkoutTotals => {
    return exercises.reduce(
        (totals, exercise) => {
            exercise.sets.forEach((set) => {
                if (!set.isCompleted) {
                    return;
                }

                totals.totalSets += 1;
                totals.totalReps += set.reps;
                totals.totalVolume += set.reps * set.weight;
                totals.totalDistanceKm += set.distanceKm;
                totals.totalCardioMinutes += set.durationMinutes;
            });

            return totals;
        },
        { totalSets: 0, totalReps: 0, totalVolume: 0, totalDistanceKm: 0, totalCardioMinutes: 0 }
    );
};

export const estimateCaloriesBurned = (durationMinutes: number, totals: WorkoutTotals) => {
    if (
        durationMinutes === 0 &&
        totals.totalVolume === 0 &&
        totals.totalDistanceKm === 0 &&
        totals.totalCardioMinutes === 0
    ) {
        return 0;
    }

    return Math.round(
        durationMinutes * 6 +
        totals.totalCardioMinutes * 4 +
        totals.totalDistanceKm * 45 +
        Math.min(totals.totalVolume / 120, 180) +
        totals.totalSets * 2
    );
};

export const buildWorkoutSnapshot = (
    session: typeof workoutSessions.$inferSelect,
    split: Pick<typeof workoutSplits.$inferSelect, "title" | "description"> | null,
    exercises: SnapshotExercise[],
    totals: WorkoutTotals
): WorkoutSnapshot => {
    const muscleTotals = new Map<string, { sets: number; volume: number }>();

    exercises.forEach((exercise) => {
        const completedSets = exercise.sets.filter((set) => set.completed);
        const volume = completedSets.reduce((sum, set) => sum + set.reps * set.weight, 0);
        const muscleLabel = getMuscleLabel(exercise.targetMuscle);
        const current = muscleTotals.get(muscleLabel) ?? { sets: 0, volume: 0 };

        muscleTotals.set(muscleLabel, {
            sets: current.sets + completedSets.length,
            volume: current.volume + volume,
        });
    });

    // An empty workout's description is the marker that keeps its split out of
    // the saved list, not a category, so it must not become the caption the
    // breakdown prints over the session.
    const description = split?.description?.trim();
    const category = description === TEMPORARY_WORKOUT_DESCRIPTION
        ? "Workout"
        : description || "Workout Split";

    return {
        splitId: session.splitId,
        title: split?.title ?? "Workout Session",
        category,
        exercises,
        totalSets: totals.totalSets,
        totalReps: totals.totalReps,
        totalVolume: round2(totals.totalVolume),
        totalDistanceKm: round2(totals.totalDistanceKm),
        totalCardioMinutes: totals.totalCardioMinutes,
        muscleGroups: Array.from(muscleTotals, ([name, values]) => ({
            name,
            sets: round2(values.sets),
            volume: round2(values.volume),
        })),
    };
};

/**
 * Split details for a user, or for one split of theirs.
 *
 * The temporary split behind "Start empty workout" is hidden from the *list* —
 * it is a scratch container, not a routine the user saved. Asking for one by id
 * is the opposite case: the caller already knows which split it wants, and the
 * only caller that passes an id is the endpoint the empty-workout screen loads
 * itself from. Applying the list's exclusion there returned `split: null` for a
 * split the request had just found, so an empty workout opened onto an error.
 */
export const getWorkoutSplitDetails = async (
    userId: string,
    options: { splitId?: string } = {}
): Promise<WorkoutSplitDetail[]> => {
    const { splitId } = options;
    const splits = await db
        .select()
        .from(workoutSplits)
        .where(splitId
            ? and(eq(workoutSplits.userId, userId), eq(workoutSplits.id, splitId))
            : and(
                eq(workoutSplits.userId, userId),
                ne(workoutSplits.description, TEMPORARY_WORKOUT_DESCRIPTION)
            ))
        .orderBy(asc(workoutSplits.createdAt));

    const exercises = await db
        .select()
        .from(workoutExercises)
        .where(splitId
            ? and(eq(workoutExercises.userId, userId), eq(workoutExercises.splitId, splitId))
            : eq(workoutExercises.userId, userId))
        .orderBy(asc(workoutExercises.orderIndex), asc(workoutExercises.createdAt));

    const sets = await db
        .select()
        .from(workoutSets)
        .where(eq(workoutSets.userId, userId))
        .orderBy(asc(workoutSets.setNumber), asc(workoutSets.createdAt));

    const catalogIds = Array.from(new Set(
        exercises
            .map((exercise) => exercise.exerciseCatalogId)
            .filter((id): id is string => Boolean(id))
    ));
    const catalogRows = catalogIds.length > 0
        ? await db
            .select({
                id: exerciseCatalog.id,
                trackingType: exerciseCatalog.trackingType,
            })
            .from(exerciseCatalog)
            .where(inArray(exerciseCatalog.id, catalogIds))
        : [];
    const trackingTypeByCatalogId = new Map(
        catalogRows.map((exercise) => [exercise.id, normalizeTrackingType(exercise.trackingType)])
    );

    const setsByExerciseId = new Map<string, typeof sets>();
    sets.forEach((set) => {
        const current = setsByExerciseId.get(set.exerciseId) ?? [];
        current.push(set);
        setsByExerciseId.set(set.exerciseId, current);
    });

    const exercisesBySplitId = new Map<string, typeof exercises>();
    exercises.forEach((exercise) => {
        const current = exercisesBySplitId.get(exercise.splitId) ?? [];
        current.push(exercise);
        exercisesBySplitId.set(exercise.splitId, current);
    });

    return splits.map((split) => ({
        id: split.id,
        title: split.title,
        description: split.description,
        createdAt: split.createdAt.toISOString(),
        updatedAt: split.updatedAt.toISOString(),
        exercises: (exercisesBySplitId.get(split.id) ?? []).map((exercise) => ({
            id: exercise.id,
            exerciseCatalogId: exercise.exerciseCatalogId,
            trackingType: exercise.exerciseCatalogId
                ? trackingTypeByCatalogId.get(exercise.exerciseCatalogId) ?? "strength"
                : "strength",
            title: exercise.title,
            targetMuscle: exercise.targetMuscle,
            orderIndex: exercise.orderIndex,
            sets: (setsByExerciseId.get(exercise.id) ?? []).map(serializePlannedSet),
            createdAt: exercise.createdAt,
        })),
    }));
};

export const getOwnedSplit = async (userId: string, splitId: string) => {
    const [split] = await db
        .select()
        .from(workoutSplits)
        .where(and(eq(workoutSplits.id, splitId), eq(workoutSplits.userId, userId)))
        .limit(1);

    return split ?? null;
};

export const getOwnedExercise = async (userId: string, exerciseId: string) => {
    const [exercise] = await db
        .select()
        .from(workoutExercises)
        .where(and(eq(workoutExercises.id, exerciseId), eq(workoutExercises.userId, userId)))
        .limit(1);

    return exercise ?? null;
};

export const getOwnedSet = async (userId: string, setId: string) => {
    const [set] = await db
        .select()
        .from(workoutSets)
        .where(and(eq(workoutSets.id, setId), eq(workoutSets.userId, userId)))
        .limit(1);

    return set ?? null;
};

export const getOwnedSession = async (userId: string, sessionId: string) => {
    const [session] = await db
        .select()
        .from(workoutSessions)
        .where(and(eq(workoutSessions.id, sessionId), eq(workoutSessions.userId, userId)))
        .limit(1);

    return session ?? null;
};

export const getCatalogExercise = async (exerciseId: string) => {
    const [exercise] = await db
        .select()
        .from(exerciseCatalog)
        .where(eq(exerciseCatalog.id, exerciseId))
        .limit(1);

    return exercise ?? null;
};

export const getCatalogTrackingTypeMap = async (exerciseIds: string[]) => {
    const uniqueIds = Array.from(new Set(exerciseIds));
    if (uniqueIds.length === 0) {
        return new Map<string, WorkoutTrackingType>();
    }

    const rows = await db
        .select({
            id: exerciseCatalog.id,
            trackingType: exerciseCatalog.trackingType,
        })
        .from(exerciseCatalog)
        .where(inArray(exerciseCatalog.id, uniqueIds));

    return new Map(rows.map((exercise) => [
        exercise.id,
        normalizeTrackingType(exercise.trackingType),
    ]));
};

/**
 * Catalog exercises with their muscle targets attached.
 *
 * `since` narrows the result to rows edited after that moment, which is what
 * lets the mobile app refresh its local copy without re-downloading the whole
 * catalog. It cannot express a deletion -- a removed row has no timestamp to
 * be newer than -- so the caller pairs it with the row count and falls back to
 * a full fetch when the two disagree.
 */
export const getCatalogExercisesWithTargets = async (
    exerciseId?: string,
    since?: Date
) => {
    const filters = [
        ...(exerciseId ? [eq(exerciseCatalog.id, exerciseId)] : []),
        ...(since ? [gt(exerciseCatalog.updatedAt, since)] : []),
    ];

    const exercises = filters.length > 0
        ? await db
            .select()
            .from(exerciseCatalog)
            .where(filters.length === 1 ? filters[0] : and(...filters))
            .orderBy(asc(exerciseCatalog.name))
        : await db
            .select()
            .from(exerciseCatalog)
            .orderBy(asc(exerciseCatalog.name));

    if (exercises.length === 0) {
        return [];
    }

    const targets = await db
        .select({
            id: exerciseMuscleTargets.id,
            exerciseId: exerciseMuscleTargets.exerciseId,
            muscleGroupId: exerciseMuscleTargets.muscleGroupId,
            percentage: exerciseMuscleTargets.percentage,
            muscleName: muscleGroups.name,
            muscleSlug: muscleGroups.slug,
            muscleParentSlug: muscleGroups.parentSlug,
            muscleLevel: muscleGroups.level,
        })
        .from(exerciseMuscleTargets)
        .innerJoin(muscleGroups, eq(exerciseMuscleTargets.muscleGroupId, muscleGroups.id))
        .where(inArray(exerciseMuscleTargets.exerciseId, exercises.map((exercise) => exercise.id)))
        .orderBy(asc(exerciseMuscleTargets.percentage));

    const targetsByExerciseId = new Map<string, typeof targets>();
    targets.forEach((target) => {
        const current = targetsByExerciseId.get(target.exerciseId) ?? [];
        current.push(target);
        targetsByExerciseId.set(target.exerciseId, current);
    });

    return exercises.map((exercise) => ({
        ...exercise,
        targets: (targetsByExerciseId.get(exercise.id) ?? []).map((target) => ({
            id: target.id,
            exerciseId: target.exerciseId,
            muscleGroupId: target.muscleGroupId,
            percentage: target.percentage,
            muscleGroup: {
                id: target.muscleGroupId,
                name: target.muscleName,
                slug: target.muscleSlug,
                parentSlug: target.muscleParentSlug,
                level: target.muscleLevel,
            },
        })),
    }));
};

export const getSessionDetails = async (userId: string, sessions: Array<typeof workoutSessions.$inferSelect>) => {
    if (sessions.length === 0) {
        return [];
    }

    const sessionIds = sessions.map((session) => session.id);

    const sessionExerciseRows = await db
        .select()
        .from(workoutSessionExercises)
        .where(and(
            eq(workoutSessionExercises.userId, userId),
            inArray(workoutSessionExercises.sessionId, sessionIds)
        ))
        .orderBy(asc(workoutSessionExercises.orderIndex), asc(workoutSessionExercises.createdAt));

    const sessionSetRows = await db
        .select()
        .from(workoutSessionSets)
        .where(and(
            eq(workoutSessionSets.userId, userId),
            inArray(workoutSessionSets.sessionId, sessionIds)
        ))
        .orderBy(asc(workoutSessionSets.setNumber), asc(workoutSessionSets.createdAt));

    const impactRows = await db
        .select({
            id: workoutMuscleImpacts.id,
            sessionId: workoutMuscleImpacts.sessionId,
            muscleGroupId: workoutMuscleImpacts.muscleGroupId,
            muscleNameSnapshot: workoutMuscleImpacts.muscleNameSnapshot,
            sets: workoutMuscleImpacts.sets,
            reps: workoutMuscleImpacts.reps,
            volume: workoutMuscleImpacts.volume,
            createdAt: workoutMuscleImpacts.createdAt,
            muscleName: muscleGroups.name,
            muscleSlug: muscleGroups.slug,
            parentSlug: muscleGroups.parentSlug,
            level: muscleGroups.level,
        })
        .from(workoutMuscleImpacts)
        .innerJoin(muscleGroups, eq(workoutMuscleImpacts.muscleGroupId, muscleGroups.id))
        .where(and(
            eq(workoutMuscleImpacts.userId, userId),
            inArray(workoutMuscleImpacts.sessionId, sessionIds)
        ))
        .orderBy(desc(workoutMuscleImpacts.volume));

    const sessionCatalogIds = Array.from(new Set(
        sessionExerciseRows
            .map((exercise) => exercise.exerciseCatalogId)
            .filter((id): id is string => Boolean(id))
    ));
    const sessionTrackingTypeByCatalogId = await getCatalogTrackingTypeMap(sessionCatalogIds);

    const setsBySessionExerciseId = new Map<string, typeof sessionSetRows>();
    sessionSetRows.forEach((set) => {
        const current = setsBySessionExerciseId.get(set.sessionExerciseId) ?? [];
        current.push(set);
        setsBySessionExerciseId.set(set.sessionExerciseId, current);
    });

    const exercisesBySessionId = new Map<string, typeof sessionExerciseRows>();
    sessionExerciseRows.forEach((exercise) => {
        const current = exercisesBySessionId.get(exercise.sessionId) ?? [];
        current.push(exercise);
        exercisesBySessionId.set(exercise.sessionId, current);
    });

    const impactsBySessionId = new Map<string, typeof impactRows>();
    impactRows.forEach((impact) => {
        const current = impactsBySessionId.get(impact.sessionId) ?? [];
        current.push(impact);
        impactsBySessionId.set(impact.sessionId, current);
    });

    return sessions.map((session) => {
        const exercises = (exercisesBySessionId.get(session.id) ?? []).map((exercise) => ({
            ...exercise,
            trackingType: exercise.exerciseCatalogId
                ? sessionTrackingTypeByCatalogId.get(exercise.exerciseCatalogId) ?? "strength"
                : "strength",
            sets: (setsBySessionExerciseId.get(exercise.id) ?? []).map((set) => ({
                ...set,
                weight: toNumber(set.weight),
                distanceKm: toNumber(set.distanceKm),
            })),
        }));
        const flatSets = exercises.flatMap((exercise) => exercise.sets);
        const completedSets = flatSets.filter((set) => set.isCompleted);
        const totalSets = completedSets.length;
        const totalReps = completedSets.reduce((sum, set) => sum + set.reps, 0);
        const totalVolume = completedSets.reduce((sum, set) => sum + set.reps * set.weight, 0);
        const totalDistanceKm = completedSets.reduce((sum, set) => sum + set.distanceKm, 0);
        const totalCardioMinutes = completedSets.reduce((sum, set) => sum + set.durationMinutes, 0);

        return {
            ...serializeSession(session),
            exercises,
            muscleImpacts: (impactsBySessionId.get(session.id) ?? []).map((impact) => ({
                id: impact.id,
                sessionId: impact.sessionId,
                muscleGroupId: impact.muscleGroupId,
                muscleNameSnapshot: impact.muscleNameSnapshot,
                sets: toNumber(impact.sets),
                reps: toNumber(impact.reps),
                volume: toNumber(impact.volume),
                createdAt: impact.createdAt,
                muscleGroup: {
                    id: impact.muscleGroupId,
                    name: impact.muscleName,
                    slug: impact.muscleSlug,
                    parentSlug: impact.parentSlug,
                    level: impact.level,
                },
            })),
            totalSets,
            totalReps,
            totalVolume: round2(totalVolume),
            totalDistanceKm: round2(totalDistanceKm),
            totalCardioMinutes,
        };
    });
};

export const getOwnedExercisesByIds = async (userId: string, exerciseIds: string[]) => {
    const uniqueIds = Array.from(new Set(exerciseIds));
    if (uniqueIds.length === 0) {
        return new Map<string, typeof workoutExercises.$inferSelect>();
    }

    const rows = await db
        .select()
        .from(workoutExercises)
        .where(and(eq(workoutExercises.userId, userId), inArray(workoutExercises.id, uniqueIds)));

    return new Map(rows.map((exercise) => [exercise.id, exercise]));
};

export const buildFinishExercises = async (
    userId: string,
    session: typeof workoutSessions.$inferSelect,
    payload: ReturnType<typeof workoutSessionFinishSchema.parse>
) => {
    if (payload.exercises !== undefined) {
        const workoutExerciseIds = payload.exercises
            .map((exercise) => exercise.workoutExerciseId)
            .filter((id): id is string => Boolean(id));
        const ownedExercisesById = await getOwnedExercisesByIds(userId, workoutExerciseIds);

        const normalized = payload.exercises.map((exercise): NormalizedFinishExercise => {
            const plannedExercise = exercise.workoutExerciseId
                ? ownedExercisesById.get(exercise.workoutExerciseId) ?? null
                : null;
            const exerciseCatalogId = exercise.exerciseCatalogId === undefined
                ? plannedExercise?.exerciseCatalogId ?? null
                : exercise.exerciseCatalogId;

            return {
                /**
                 * The link back to the plan, dropped when it no longer resolves.
                 *
                 * A workout finished with no connection can reach here days
                 * later, by which time the split it came from may have been
                 * edited or deleted -- and rejecting the upload for that would
                 * throw away sets the user really did, which exist nowhere
                 * else. The session stores its own name and set snapshots, so
                 * an unlinked exercise is a complete record; only the pointer
                 * to the plan is lost.
                 *
                 * An id belonging to somebody else fails the same lookup and is
                 * dropped the same way, so this cannot attach a session to
                 * another user's row.
                 */
                workoutExerciseId: plannedExercise ? exercise.workoutExerciseId! : null,
                exerciseCatalogId,
                trackingType: "strength",
                nameSnapshot: exercise.nameSnapshot,
                targetMuscle: getMuscleLabel(plannedExercise?.targetMuscle),
                orderIndex: exercise.orderIndex,
                sets: exercise.sets.map((set) => ({
                    sourceSetId: null,
                    setNumber: set.setNumber,
                    reps: set.reps,
                    weight: set.weight,
                    distanceKm: set.distanceKm,
                    durationMinutes: set.durationMinutes,
                    isCompleted: set.isCompleted,
                })),
            };
        });

        const catalogIds = normalized
            .map((exercise) => exercise.exerciseCatalogId)
            .filter((id): id is string => Boolean(id));

        // Which of the claimed catalog ids actually exist. A retired exercise
        // is unlinked rather than fatal, for the same reason as the plan link
        // above: the session carries its own name and set snapshots, so the
        // record stays complete, and refusing the upload would discard a
        // workout the user really did. The muscle breakdown is what is lost,
        // and only for that one exercise.
        const trackingTypeByCatalogId = await getCatalogTrackingTypeMap(catalogIds);

        return {
            error: null,
            exercises: normalized.map((exercise) => {
                const isKnownCatalogExercise = Boolean(
                    exercise.exerciseCatalogId &&
                    trackingTypeByCatalogId.has(exercise.exerciseCatalogId)
                );

                return {
                    ...exercise,
                    exerciseCatalogId: isKnownCatalogExercise
                        ? exercise.exerciseCatalogId
                        : null,
                    trackingType: isKnownCatalogExercise
                        ? trackingTypeByCatalogId.get(exercise.exerciseCatalogId!) ?? "strength"
                        : "strength",
                };
            }),
        };
    }

    if (!session.splitId) {
        return { error: "Workout split is no longer available" as const, exercises: [] };
    }

    // By id, not by searching the list: the list hides temporary splits, so
    // finishing an empty workout reported its own split as gone.
    const [split] = await getWorkoutSplitDetails(userId, { splitId: session.splitId });

    if (!split) {
        return { error: "Workout split is no longer available" as const, exercises: [] };
    }

    const completedIds = payload.completedSetIds ? new Set(payload.completedSetIds) : null;
    const normalized = split.exercises
        .map((exercise): NormalizedFinishExercise => ({
            workoutExerciseId: exercise.id,
            exerciseCatalogId: exercise.exerciseCatalogId,
            trackingType: exercise.trackingType,
            nameSnapshot: exercise.title,
            targetMuscle: getMuscleLabel(exercise.targetMuscle),
            orderIndex: exercise.orderIndex,
            sets: exercise.sets
                .filter((set) => completedIds
                    ? completedIds.has(set.id)
                    : set.reps > 0 || set.distanceKm > 0 || set.durationMinutes > 0)
                .map((set) => ({
                    sourceSetId: set.id,
                    setNumber: set.setNumber,
                    reps: set.reps,
                    weight: set.weight,
                    distanceKm: set.distanceKm,
                    durationMinutes: set.durationMinutes,
                    isCompleted: true,
                })),
        }))
        .filter((exercise) => exercise.sets.length > 0);

    return { error: null, exercises: normalized };
};

export const summarizeDailyRows = (rows: Array<typeof workoutDailySummaries.$inferSelect>): DailySummaryTotals => {
    return rows.reduce(
        (totals, row) => ({
            sessions: totals.sessions + row.totalSessions,
            durationMinutes: totals.durationMinutes + row.totalDurationMinutes,
            caloriesBurned: totals.caloriesBurned + toNumber(row.totalCaloriesBurned),
            sets: totals.sets + row.totalSets,
            reps: totals.reps + row.totalReps,
            volume: totals.volume + toNumber(row.totalVolume),
        }),
        { sessions: 0, durationMinutes: 0, caloriesBurned: 0, sets: 0, reps: 0, volume: 0 }
    );
};

export const getDailySummaryRows = async (userId: string, startDate?: string) => {
    const baseWhere = startDate
        ? and(eq(workoutDailySummaries.userId, userId), gte(workoutDailySummaries.summaryDate, startDate))
        : eq(workoutDailySummaries.userId, userId);

    return db
        .select()
        .from(workoutDailySummaries)
        .where(baseWhere)
        .orderBy(asc(workoutDailySummaries.summaryDate));
};

/**
 * Closes out workout sessions that have been `active` far too long.
 *
 * In the offline-first flow a session is only opened on the server when a
 * finished workout uploads, so an `active` session hours later is not a workout
 * in progress -- it is a finish that never landed. Left alone they accumulate
 * forever, and every one of them is a session the client will get a 409 on if
 * it ever retries.
 *
 * Cancelled rather than completed, deliberately. A session's exercises and sets
 * are written only inside the finish transaction, so one that never finished
 * has no work recorded against it at all. Marking it `completed` would put an
 * empty workout in the user's history and count it toward session totals,
 * streaks and XP -- inventing a workout to tidy up a bookkeeping problem. The
 * real sets, if there were any, are still on the device and still queued.
 *
 * Runs lazily off the session endpoints rather than on a timer: there is no
 * scheduler in this service, and the moment a user reads or starts a session is
 * exactly when their stale ones matter.
 */
export const cancelStaleWorkoutSessions = async (userId: string, now = new Date()) => {
    const cutoff = getStaleSessionCutoff(now);

    const cancelled = await db
        .update(workoutSessions)
        .set({ status: "cancelled", finishedAt: now })
        .where(and(
            eq(workoutSessions.userId, userId),
            eq(workoutSessions.status, "active"),
            lt(workoutSessions.startedAt, cutoff)
        ))
        .returning({
            id: workoutSessions.id,
            splitId: workoutSessions.splitId,
        });

    if (cancelled.length === 0) {
        return cancelled;
    }

    // An empty workout's split is a one-time plan that exists only to carry
    // that session. Once the session is closed the split is litter -- and
    // leaving it behind is why abandoned empty workouts pile up in
    // `workout_splits`.
    const splitIds = Array.from(new Set(
        cancelled
            .map((session) => session.splitId)
            .filter((id): id is string => Boolean(id))
    ));

    if (splitIds.length > 0) {
        await db
            .delete(workoutSplits)
            .where(and(
                eq(workoutSplits.userId, userId),
                inArray(workoutSplits.id, splitIds),
                eq(workoutSplits.description, TEMPORARY_WORKOUT_DESCRIPTION)
            ));
    }

    return cancelled;
};

/**
 * Deletes throwaway "Empty Workout" splits nothing is using any more.
 *
 * Tapping Empty Workout creates a split on the server before the user has done
 * anything with it, so backing out of the screen leaves one behind -- and
 * nothing ever collected them. They are invisible in the app, which is why they
 * accumulated unnoticed.
 *
 * Only splits past the same six-hour window, and only those with no session
 * still open on them, so a workout in progress is never pulled out from under
 * the person doing it. A device that finishes late and finds its split gone
 * falls back to creating a fresh one at upload time.
 */
export const deleteAbandonedTemporarySplits = async (userId: string, now = new Date()) => {
    const cutoff = getStaleSessionCutoff(now);

    return db
        .delete(workoutSplits)
        .where(and(
            eq(workoutSplits.userId, userId),
            eq(workoutSplits.description, TEMPORARY_WORKOUT_DESCRIPTION),
            lt(workoutSplits.createdAt, cutoff),
            notExists(
                db
                    .select({ present: sql`1` })
                    .from(workoutSessions)
                    .where(and(
                        eq(workoutSessions.splitId, workoutSplits.id),
                        eq(workoutSessions.status, "active")
                    ))
            )
        ))
        .returning({ id: workoutSplits.id });
};
