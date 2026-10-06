import type {
    WorkoutExercise,
    WorkoutSet,
    WorkoutSplit,
    WorkoutTrackingType,
} from "../api/workout";
import { getSQLiteDb, nowIso } from "./sqlite";

/**
 * A user's workout plans, on the device.
 *
 * This is what makes an assigned workout startable with no connection: the
 * split, its exercises and its planned sets are read from here, and the splits
 * request exists only to keep them current. Unlike the exercise catalog these
 * rows belong to one account, so everything is keyed by user -- a shared phone
 * must not show one person's plan to another.
 *
 * Kept in tables rather than a JSON blob for the same reason as the catalog:
 * opening one split had to parse every split the user owns.
 */

type SplitRow = {
    id: string;
    userId: string;
    title: string;
    description: string;
    orderIndex: number;
    updatedAt: string;
};

type SplitExerciseRow = {
    id: string;
    userId: string;
    splitId: string;
    exerciseCatalogId: string | null;
    trackingType: string;
    title: string;
    targetMuscle: string;
    orderIndex: number;
};

type SplitSetRow = {
    id: string;
    userId: string;
    splitId: string;
    exerciseId: string;
    setNumber: number;
    reps: number;
    weight: number;
    distanceKm: number;
    durationMinutes: number;
};

function toSet(row: SplitSetRow): WorkoutSet {
    return {
        id: row.id,
        setNumber: row.setNumber,
        reps: row.reps,
        weight: row.weight,
        distanceKm: row.distanceKm,
        durationMinutes: row.durationMinutes,
    };
}

function assembleSplits(
    splitRows: SplitRow[],
    exerciseRows: SplitExerciseRow[],
    setRows: SplitSetRow[]
): WorkoutSplit[] {
    const setsByExerciseId = new Map<string, WorkoutSet[]>();
    for (const row of setRows) {
        const current = setsByExerciseId.get(row.exerciseId) ?? [];
        current.push(toSet(row));
        setsByExerciseId.set(row.exerciseId, current);
    }

    const exercisesBySplitId = new Map<string, WorkoutExercise[]>();
    for (const row of exerciseRows) {
        const current = exercisesBySplitId.get(row.splitId) ?? [];
        current.push({
            id: row.id,
            exerciseCatalogId: row.exerciseCatalogId,
            trackingType: row.trackingType as WorkoutTrackingType,
            title: row.title,
            targetMuscle: row.targetMuscle,
            orderIndex: row.orderIndex,
            sets: setsByExerciseId.get(row.id) ?? [],
        });
        exercisesBySplitId.set(row.splitId, current);
    }

    return splitRows.map((row) => ({
        id: row.id,
        title: row.title,
        description: row.description,
        exercises: exercisesBySplitId.get(row.id) ?? [],
    }));
}

/**
 * Replaces the user's cached plans with what the server just returned.
 *
 * A whole-list replace rather than a merge, because the server's answer is the
 * complete set: a split deleted on another device has to disappear here, and
 * merging would keep it forever. Scoped to one user and done in a transaction
 * so a failure part-way cannot leave a split with no exercises.
 */
export async function saveWorkoutSplitsLocal(userId: string, splits: WorkoutSplit[]) {
    const db = await getSQLiteDb();
    const updatedAt = nowIso();

    await db.withTransactionAsync(async () => {
        await db.runAsync("DELETE FROM workout_split_sets_local WHERE userId = ?", [userId]);
        await db.runAsync("DELETE FROM workout_split_exercises_local WHERE userId = ?", [userId]);
        await db.runAsync("DELETE FROM workout_splits_local WHERE userId = ?", [userId]);

        for (const [splitIndex, split] of splits.entries()) {
            await db.runAsync(
                `INSERT OR REPLACE INTO workout_splits_local (
                    id, userId, title, description, orderIndex, updatedAt
                ) VALUES (?, ?, ?, ?, ?, ?)`,
                [split.id, userId, split.title, split.description ?? "", splitIndex, updatedAt]
            );

            for (const exercise of split.exercises ?? []) {
                await db.runAsync(
                    `INSERT OR REPLACE INTO workout_split_exercises_local (
                        id, userId, splitId, exerciseCatalogId, trackingType,
                        title, targetMuscle, orderIndex
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        exercise.id,
                        userId,
                        split.id,
                        exercise.exerciseCatalogId ?? null,
                        exercise.trackingType ?? "strength",
                        exercise.title,
                        exercise.targetMuscle ?? "",
                        exercise.orderIndex ?? 0,
                    ]
                );

                for (const set of exercise.sets ?? []) {
                    await db.runAsync(
                        `INSERT OR REPLACE INTO workout_split_sets_local (
                            id, userId, splitId, exerciseId, setNumber,
                            reps, weight, distanceKm, durationMinutes
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [
                            set.id,
                            userId,
                            split.id,
                            exercise.id,
                            set.setNumber,
                            set.reps ?? 0,
                            set.weight ?? 0,
                            set.distanceKm ?? 0,
                            set.durationMinutes ?? 0,
                        ]
                    );
                }
            }
        }
    });
}

/**
 * Upserts a single split into local cache without wiping other splits.
 * Essential for single-split server fallback responses and background refreshes.
 */
export async function upsertWorkoutSplitLocal(userId: string, split: WorkoutSplit) {
    const db = await getSQLiteDb();
    const updatedAt = nowIso();

    await db.withTransactionAsync(async () => {
        await db.runAsync(
            "DELETE FROM workout_split_sets_local WHERE userId = ? AND splitId = ?",
            [userId, split.id]
        );
        await db.runAsync(
            "DELETE FROM workout_split_exercises_local WHERE userId = ? AND splitId = ?",
            [userId, split.id]
        );
        await db.runAsync(
            `INSERT OR REPLACE INTO workout_splits_local (
                id, userId, title, description, orderIndex, updatedAt
            ) VALUES (
                ?, ?, ?, ?,
                COALESCE((SELECT orderIndex FROM workout_splits_local WHERE userId = ? AND id = ?), 0),
                ?
            )`,
            [split.id, userId, split.title, split.description ?? "", userId, split.id, updatedAt]
        );

        for (const exercise of split.exercises ?? []) {
            await db.runAsync(
                `INSERT OR REPLACE INTO workout_split_exercises_local (
                    id, userId, splitId, exerciseCatalogId, trackingType,
                    title, targetMuscle, orderIndex
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    exercise.id,
                    userId,
                    split.id,
                    exercise.exerciseCatalogId ?? null,
                    exercise.trackingType ?? "strength",
                    exercise.title,
                    exercise.targetMuscle ?? "",
                    exercise.orderIndex ?? 0,
                ]
            );

            for (const set of exercise.sets ?? []) {
                await db.runAsync(
                    `INSERT OR REPLACE INTO workout_split_sets_local (
                        id, userId, splitId, exerciseId, setNumber,
                        reps, weight, distanceKm, durationMinutes
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        set.id,
                        userId,
                        split.id,
                        exercise.id,
                        set.setNumber,
                        set.reps ?? 0,
                        set.weight ?? 0,
                        set.distanceKm ?? 0,
                        set.durationMinutes ?? 0,
                    ]
                );
            }
        }
    });
}

export async function getWorkoutSplitsLocal(userId: string): Promise<WorkoutSplit[]> {
    const db = await getSQLiteDb();

    const [splitRows, exerciseRows, setRows] = await Promise.all([
        db.getAllAsync<SplitRow>(
            "SELECT * FROM workout_splits_local WHERE userId = ? ORDER BY orderIndex ASC",
            [userId]
        ),
        db.getAllAsync<SplitExerciseRow>(
            `SELECT * FROM workout_split_exercises_local WHERE userId = ?
             ORDER BY splitId ASC, orderIndex ASC`,
            [userId]
        ),
        db.getAllAsync<SplitSetRow>(
            `SELECT * FROM workout_split_sets_local WHERE userId = ?
             ORDER BY exerciseId ASC, setNumber ASC`,
            [userId]
        ),
    ]);

    return assembleSplits(splitRows, exerciseRows, setRows);
}

export async function getWorkoutSplitLocal(
    userId: string,
    splitId: string
): Promise<WorkoutSplit | null> {
    const db = await getSQLiteDb();

    const splitRow = await db.getFirstAsync<SplitRow>(
        "SELECT * FROM workout_splits_local WHERE userId = ? AND id = ?",
        [userId, splitId]
    );
    if (!splitRow) {
        return null;
    }

    const [exerciseRows, setRows] = await Promise.all([
        db.getAllAsync<SplitExerciseRow>(
            `SELECT * FROM workout_split_exercises_local
             WHERE userId = ? AND splitId = ? ORDER BY orderIndex ASC`,
            [userId, splitId]
        ),
        db.getAllAsync<SplitSetRow>(
            `SELECT * FROM workout_split_sets_local
             WHERE userId = ? AND splitId = ? ORDER BY exerciseId ASC, setNumber ASC`,
            [userId, splitId]
        ),
    ]);

    const [split] = assembleSplits([splitRow], exerciseRows, setRows);
    return split ?? null;
}

/**
 * Catalog ids referenced by the user's plans.
 *
 * The media cache uses this to decide what to download first: the exercises in
 * a user's own splits are the ones they will actually open when the connection
 * is gone, and are worth the bytes ahead of the rest of the catalog.
 */
export async function getSplitCatalogExerciseIds(userId: string): Promise<string[]> {
    const db = await getSQLiteDb();
    const rows = await db.getAllAsync<{ exerciseCatalogId: string }>(
        `SELECT DISTINCT exerciseCatalogId FROM workout_split_exercises_local
         WHERE userId = ? AND exerciseCatalogId IS NOT NULL`,
        [userId]
    );
    return rows.map((row) => row.exerciseCatalogId);
}

export async function clearWorkoutSplitsLocal(userId: string) {
    const db = await getSQLiteDb();
    await db.withTransactionAsync(async () => {
        await db.runAsync("DELETE FROM workout_split_sets_local WHERE userId = ?", [userId]);
        await db.runAsync("DELETE FROM workout_split_exercises_local WHERE userId = ?", [userId]);
        await db.runAsync("DELETE FROM workout_splits_local WHERE userId = ?", [userId]);
    });
}
