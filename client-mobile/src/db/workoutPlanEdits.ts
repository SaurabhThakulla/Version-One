import type {
    WorkoutExercise,
    WorkoutSplit,
    WorkoutTrackingType,
} from "../api/workout";
import { TEMPORARY_WORKOUT_DESCRIPTION } from "../api/workout";
import { createLocalId, getSQLiteDb, nowIso } from "./sqlite";
import { getWorkoutSplitLocal } from "./workoutSplitsLocal";

/** What SQLite will accept as a bound parameter. */
type BindValue = string | number | null;

/**
 * Editing a workout plan, on the device.
 *
 * Building a plan used to be the one part of workouts that still required a
 * connection: every "add exercise" and every typed rep count was an API call
 * the screen waited on, with a spinner over the button and an error line
 * underneath when it failed. Doing a workout worked in a basement gym; writing
 * one down did not.
 *
 * Now the plan tables are written first and this queue records what the server
 * has yet to be told. The screens read the plan back immediately, so an edit
 * lands the moment it is made whether or not there is signal, and the upload is
 * something that happens behind them.
 *
 * The hard part is ids. A split created here has a device id, and the exercises
 * and sets added to it point at that id -- so when the server finally issues a
 * real one, every reference has to move with it: the rows in the plan tables,
 * and the edits still queued behind it. `applyServerId` is that rewrite, and it
 * is why edits are replayed strictly in the order they were made.
 */

export type WorkoutPlanEditKind =
    | "create_split"
    | "update_split"
    | "delete_split"
    | "create_exercise"
    | "update_exercise"
    | "delete_exercise"
    | "create_set"
    | "update_set"
    | "delete_set";

export type WorkoutPlanEditRow = {
    seq: number;
    userId: string;
    kind: WorkoutPlanEditKind;
    localId: string | null;
    targetId: string | null;
    parentId: string | null;
    payloadJson: string;
    attemptCount: number;
    nextAttemptAt: string | null;
    lastError: string | null;
    createdAt: string;
    updatedAt: string;
};

/**
 * Ids issued here rather than by the server.
 *
 * Prefixed so any reader -- the pusher, a screen, a log line -- can tell at a
 * glance that the server has never heard of this row, the same way the
 * completion queue marks a session id it made up itself.
 */
const LOCAL_ID_PREFIX = "localplan_";

export const createLocalPlanId = () => createLocalId("localplan");

export const isLocalPlanId = (id: string | null | undefined) =>
    Boolean(id && id.startsWith(LOCAL_ID_PREFIX));

/* -------------------- queue -------------------- */

type EnqueueInput = {
    userId: string;
    kind: WorkoutPlanEditKind;
    localId?: string | null;
    targetId?: string | null;
    parentId?: string | null;
    payload: Record<string, unknown>;
};

async function enqueue(input: EnqueueInput) {
    const db = await getSQLiteDb();
    const createdAt = nowIso();

    await db.runAsync(
        `INSERT INTO workout_plan_edits_local (
            userId, kind, localId, targetId, parentId,
            payloadJson, attemptCount, nextAttemptAt, lastError,
            createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, 0, NULL, NULL, ?, ?)`,
        [
            input.userId,
            input.kind,
            input.localId ?? null,
            input.targetId ?? null,
            input.parentId ?? null,
            JSON.stringify(input.payload),
            createdAt,
            createdAt,
        ]
    );
}

/**
 * Folds an edit into one already queued for the same row, where that is the
 * same thing as making both.
 *
 * Typing into a set field produces an edit per commit, and a plan built and
 * rearranged offline can produce a great many. Two consecutive updates to one
 * set are indistinguishable from a single update carrying both values, so they
 * are merged rather than replayed one after the other.
 *
 * Only against the *last* edit in the queue, and only when nothing else has
 * touched that row since: merging past an intervening delete or create would
 * reorder history.
 */
async function enqueueUpdate(input: EnqueueInput & { targetId: string }) {
    const db = await getSQLiteDb();
    const last = await db.getFirstAsync<WorkoutPlanEditRow>(
        `SELECT * FROM workout_plan_edits_local
         WHERE userId = ? ORDER BY seq DESC LIMIT 1`,
        [input.userId]
    );

    const isMergeable =
        last &&
        last.kind === input.kind &&
        last.targetId === input.targetId &&
        last.attemptCount === 0;

    if (isMergeable) {
        const merged = {
            ...(JSON.parse(last.payloadJson) as Record<string, unknown>),
            ...input.payload,
        };
        await db.runAsync(
            `UPDATE workout_plan_edits_local
             SET payloadJson = ?, updatedAt = ? WHERE seq = ?`,
            [JSON.stringify(merged), nowIso(), last.seq]
        );
        return;
    }

    await enqueue(input);
}

/**
 * Removes queued edits for a row the user has just deleted, and reports whether
 * the row ever existed on the server.
 *
 * A split created and deleted before the phone next had signal never needs to
 * reach the server at all -- creating it only to delete it would be two
 * requests to arrive back where we started, and would briefly put a plan in the
 * user's account that they had already thrown away.
 */
async function dropQueuedEditsFor(
    userId: string,
    ids: string[]
): Promise<{ hadPendingCreate: boolean }> {
    if (ids.length === 0) {
        return { hadPendingCreate: false };
    }

    const db = await getSQLiteDb();
    const placeholders = ids.map(() => "?").join(", ");
    const creates = await db.getAllAsync<{ seq: number }>(
        `SELECT seq FROM workout_plan_edits_local
         WHERE userId = ? AND kind IN ('create_split', 'create_exercise', 'create_set')
           AND localId IN (${placeholders})`,
        [userId, ...ids]
    );

    await db.runAsync(
        `DELETE FROM workout_plan_edits_local
         WHERE userId = ?
           AND (targetId IN (${placeholders}) OR parentId IN (${placeholders}) OR localId IN (${placeholders}))`,
        [userId, ...ids, ...ids, ...ids]
    );

    return { hadPendingCreate: creates.length > 0 };
}

export async function getDuePlanEdits(userId: string): Promise<WorkoutPlanEditRow[]> {
    const db = await getSQLiteDb();
    return db.getAllAsync<WorkoutPlanEditRow>(
        `SELECT * FROM workout_plan_edits_local
         WHERE userId = ? AND (nextAttemptAt IS NULL OR nextAttemptAt <= ?)
         ORDER BY seq ASC`,
        [userId, nowIso()]
    );
}

export async function countPendingPlanEdits(userId: string): Promise<number> {
    const db = await getSQLiteDb();
    const row = await db.getFirstAsync<{ total: number }>(
        "SELECT COUNT(*) AS total FROM workout_plan_edits_local WHERE userId = ?",
        [userId]
    );
    return row?.total ?? 0;
}

/**
 * Whether a split made on the device is still waiting for its create to reach
 * the server. A workout finished on it has to wait too: uploading it now would
 * land it in a throwaway "Workout" split instead of the plan it was done on.
 */
export async function hasPendingSplitCreate(userId: string, splitId: string) {
    const db = await getSQLiteDb();
    const row = await db.getFirstAsync<{ seq: number }>(
        `SELECT seq FROM workout_plan_edits_local
         WHERE userId = ? AND kind = 'create_split' AND localId = ? LIMIT 1`,
        [userId, splitId]
    );
    return Boolean(row);
}

export async function deletePlanEdit(seq: number) {
    const db = await getSQLiteDb();
    await db.runAsync("DELETE FROM workout_plan_edits_local WHERE seq = ?", [seq]);
}

export async function recordPlanEditAttempt(
    seq: number,
    nextAttemptAt: string,
    error: unknown
) {
    const db = await getSQLiteDb();
    const message = String(
        (error as { message?: string })?.message ?? error ?? "Unknown error"
    ).slice(0, 500);

    await db.runAsync(
        `UPDATE workout_plan_edits_local
         SET attemptCount = attemptCount + 1, nextAttemptAt = ?,
             lastError = ?, updatedAt = ?
         WHERE seq = ?`,
        [nextAttemptAt, message, nowIso(), seq]
    );
}

export async function clearPlanEdits(userId: string) {
    const db = await getSQLiteDb();
    await db.runAsync("DELETE FROM workout_plan_edits_local WHERE userId = ?", [userId]);
}

/**
 * Replaces a device id with the one the server issued.
 *
 * Every table that can hold the id and every edit still queued behind it, in
 * one transaction: a half-applied rename would leave sets pointing at an
 * exercise that no longer exists under that name, which is not a state any
 * later pass could repair.
 */
export async function applyServerId(
    userId: string,
    localId: string,
    serverId: string
) {
    if (localId === serverId) {
        return;
    }

    const db = await getSQLiteDb();
    const updatedAt = nowIso();

    await db.withTransactionAsync(async () => {
        await db.runAsync(
            "UPDATE workout_splits_local SET id = ?, updatedAt = ? WHERE userId = ? AND id = ?",
            [serverId, updatedAt, userId, localId]
        );
        await db.runAsync(
            "UPDATE workout_split_exercises_local SET id = ? WHERE userId = ? AND id = ?",
            [serverId, userId, localId]
        );
        await db.runAsync(
            "UPDATE workout_split_exercises_local SET splitId = ? WHERE userId = ? AND splitId = ?",
            [serverId, userId, localId]
        );
        await db.runAsync(
            "UPDATE workout_split_sets_local SET id = ? WHERE userId = ? AND id = ?",
            [serverId, userId, localId]
        );
        await db.runAsync(
            "UPDATE workout_split_sets_local SET splitId = ? WHERE userId = ? AND splitId = ?",
            [serverId, userId, localId]
        );
        await db.runAsync(
            "UPDATE workout_split_sets_local SET exerciseId = ? WHERE userId = ? AND exerciseId = ?",
            [serverId, userId, localId]
        );
        // A workout finished on a split that was itself created offline is
        // queued against the device id. Without this the completion uploads
        // against an id the server cannot resolve and lands in a throwaway
        // "Workout" split instead of the plan it was actually done on.
        await db.runAsync(
            `UPDATE workout_completions_local SET splitId = ?, updatedAt = ?
             WHERE userId = ? AND splitId = ?`,
            [serverId, updatedAt, userId, localId]
        );
        await db.runAsync(
            `UPDATE workout_plan_edits_local SET targetId = ?, updatedAt = ?
             WHERE userId = ? AND targetId = ?`,
            [serverId, updatedAt, userId, localId]
        );
        await db.runAsync(
            `UPDATE workout_plan_edits_local SET parentId = ?, updatedAt = ?
             WHERE userId = ? AND parentId = ?`,
            [serverId, updatedAt, userId, localId]
        );
    });
}

/* -------------------- local writes -------------------- */

/**
 * Creates a split on the device and queues it for the server.
 *
 * Returns the split as the screens will read it back, so the caller can put it
 * on screen without a round trip -- which is the whole point.
 */
/**
 * Saved routines on the device, the count the routine limit is checked against.
 * An empty workout's scratch split is not a routine and is left out.
 */
export async function countSavedSplitsLocal(userId: string): Promise<number> {
    const db = await getSQLiteDb();
    const row = await db.getFirstAsync<{ total: number }>(
        "SELECT COUNT(*) AS total FROM workout_splits_local WHERE userId = ? AND description != ?",
        [userId, TEMPORARY_WORKOUT_DESCRIPTION]
    );
    return Number(row?.total ?? 0);
}

export async function createSplitLocal(input: {
    userId: string;
    title: string;
    description?: string;
}): Promise<WorkoutSplit> {
    const db = await getSQLiteDb();
    const id = createLocalPlanId();
    const description = input.description ?? "";
    const updatedAt = nowIso();

    const lastOrder = await db.getFirstAsync<{ maxOrder: number | null }>(
        "SELECT MAX(orderIndex) AS maxOrder FROM workout_splits_local WHERE userId = ?",
        [input.userId]
    );

    await db.runAsync(
        `INSERT INTO workout_splits_local (
            id, userId, title, description, orderIndex, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?)`,
        [
            id,
            input.userId,
            input.title,
            description,
            (lastOrder?.maxOrder ?? -1) + 1,
            updatedAt,
        ]
    );

    await enqueue({
        userId: input.userId,
        kind: "create_split",
        localId: id,
        targetId: id,
        payload: { title: input.title, description },
    });

    return { id, title: input.title, description, exercises: [] };
}

/**
 * Renames a split, or edits its description, on the device.
 *
 * Built like `updateExerciseLocal`: the assignment list is assembled from the
 * fields actually passed, so editing a title cannot blank a description.
 *
 * A split the server has never been told about is the awkward case. Its
 * `create_split` is still queued carrying the old title, and an `update_split`
 * aimed at a device id would be dropped by the sync worker's unresolved-reference
 * check -- taking the rename with it. So for a local id the rename is folded
 * into that pending create instead, and the server is only ever told about the
 * split once, already carrying its current name.
 */
export async function updateSplitLocal(input: {
    userId: string;
    splitId: string;
    title?: string;
    description?: string;
}): Promise<WorkoutSplit | null> {
    const db = await getSQLiteDb();
    const assignments: string[] = [];
    const values: BindValue[] = [];
    const payload: Record<string, unknown> = {};

    if (input.title !== undefined) {
        assignments.push("title = ?");
        values.push(input.title);
        payload.title = input.title;
    }
    if (input.description !== undefined) {
        assignments.push("description = ?");
        values.push(input.description);
        payload.description = input.description;
    }

    if (assignments.length === 0) {
        return getWorkoutSplitLocal(input.userId, input.splitId);
    }

    await db.runAsync(
        `UPDATE workout_splits_local SET ${assignments.join(", ")}, updatedAt = ?
         WHERE userId = ? AND id = ?`,
        [...values, nowIso(), input.userId, input.splitId]
    );

    if (isLocalPlanId(input.splitId)) {
        // Fold into the queued create rather than queueing an update that would
        // be discarded. The existing payload is read first and merged into: it
        // also carries the description, and overwriting it with only the fields
        // this rename touched would send a blank description to the server.
        const pending = await db.getFirstAsync<WorkoutPlanEditRow>(
            `SELECT * FROM workout_plan_edits_local
             WHERE userId = ? AND kind = 'create_split' AND localId = ?`,
            [input.userId, input.splitId]
        );

        if (pending) {
            let existing: Record<string, unknown> = {};
            try {
                const parsed = JSON.parse(pending.payloadJson) as Record<string, unknown>;
                if (parsed && typeof parsed === "object") {
                    existing = parsed;
                }
            } catch {
                // A payload that will not parse is replaced rather than merged;
                // the create still carries the fields this edit supplies.
            }

            await db.runAsync(
                `UPDATE workout_plan_edits_local
                 SET payloadJson = ?, updatedAt = ? WHERE seq = ?`,
                [
                    JSON.stringify({ ...existing, ...payload }),
                    nowIso(),
                    pending.seq,
                ]
            );
        }
    } else {
        await enqueueUpdate({
            userId: input.userId,
            kind: "update_split",
            targetId: input.splitId,
            payload,
        });
    }

    return getWorkoutSplitLocal(input.userId, input.splitId);
}

export async function deleteSplitLocal(userId: string, splitId: string) {
    const db = await getSQLiteDb();

    const exercises = await db.getAllAsync<{ id: string }>(
        "SELECT id FROM workout_split_exercises_local WHERE userId = ? AND splitId = ?",
        [userId, splitId]
    );
    const sets = await db.getAllAsync<{ id: string }>(
        "SELECT id FROM workout_split_sets_local WHERE userId = ? AND splitId = ?",
        [userId, splitId]
    );

    await db.withTransactionAsync(async () => {
        await db.runAsync(
            "DELETE FROM workout_split_sets_local WHERE userId = ? AND splitId = ?",
            [userId, splitId]
        );
        await db.runAsync(
            "DELETE FROM workout_split_exercises_local WHERE userId = ? AND splitId = ?",
            [userId, splitId]
        );
        await db.runAsync(
            "DELETE FROM workout_splits_local WHERE userId = ? AND id = ?",
            [userId, splitId]
        );
    });

    const { hadPendingCreate } = await dropQueuedEditsFor(userId, [
        splitId,
        ...exercises.map((row) => row.id),
        ...sets.map((row) => row.id),
    ]);

    // Nothing to delete on a server that was never told it existed.
    if (hadPendingCreate && isLocalPlanId(splitId)) {
        return;
    }

    await enqueue({
        userId,
        kind: "delete_split",
        targetId: splitId,
        payload: {},
    });
}

export async function createExerciseLocal(input: {
    userId: string;
    splitId: string;
    exerciseCatalogId?: string | null;
    title: string;
    targetMuscle?: string;
    trackingType?: WorkoutTrackingType;
    orderIndex?: number;
}) {
    const db = await getSQLiteDb();
    const id = createLocalPlanId();

    const lastOrder = await db.getFirstAsync<{ maxOrder: number | null }>(
        `SELECT MAX(orderIndex) AS maxOrder FROM workout_split_exercises_local
         WHERE userId = ? AND splitId = ?`,
        [input.userId, input.splitId]
    );
    const orderIndex = input.orderIndex ?? (lastOrder?.maxOrder ?? -1) + 1;
    const targetMuscle = input.targetMuscle ?? "";

    await db.runAsync(
        `INSERT INTO workout_split_exercises_local (
            id, userId, splitId, exerciseCatalogId, trackingType,
            title, targetMuscle, orderIndex
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            id,
            input.userId,
            input.splitId,
            input.exerciseCatalogId ?? null,
            input.trackingType ?? "strength",
            input.title,
            targetMuscle,
            orderIndex,
        ]
    );

    await enqueue({
        userId: input.userId,
        kind: "create_exercise",
        localId: id,
        targetId: id,
        parentId: input.splitId,
        payload: {
            exerciseCatalogId: input.exerciseCatalogId ?? null,
            title: input.title,
            targetMuscle,
            orderIndex,
        },
    });

    return { id, orderIndex };
}

/**
 * One exercise as it now stands on the device, sets and all.
 *
 * Returned by the update path because the screens splice the answer straight
 * into what they are showing -- replacing an exercise reads the new one back
 * rather than refetching the whole split.
 */
export async function readExerciseLocal(
    userId: string,
    exerciseId: string
): Promise<WorkoutExercise | null> {
    const db = await getSQLiteDb();
    const row = await db.getFirstAsync<{
        id: string;
        exerciseCatalogId: string | null;
        trackingType: string;
        title: string;
        targetMuscle: string;
        orderIndex: number;
    }>(
        "SELECT * FROM workout_split_exercises_local WHERE userId = ? AND id = ?",
        [userId, exerciseId]
    );

    if (!row) {
        return null;
    }

    const sets = await db.getAllAsync<{
        id: string;
        setNumber: number;
        reps: number;
        weight: number;
        distanceKm: number;
        durationMinutes: number;
    }>(
        `SELECT * FROM workout_split_sets_local
         WHERE userId = ? AND exerciseId = ? ORDER BY setNumber ASC`,
        [userId, exerciseId]
    );

    return {
        id: row.id,
        exerciseCatalogId: row.exerciseCatalogId,
        trackingType: row.trackingType as WorkoutTrackingType,
        title: row.title,
        targetMuscle: row.targetMuscle,
        orderIndex: row.orderIndex,
        sets: sets.map((set) => ({
            id: set.id,
            setNumber: set.setNumber,
            reps: set.reps,
            weight: set.weight,
            distanceKm: set.distanceKm,
            durationMinutes: set.durationMinutes,
        })),
    };
}

export async function updateExerciseLocal(input: {
    userId: string;
    exerciseId: string;
    title?: string;
    targetMuscle?: string;
    orderIndex?: number;
    exerciseCatalogId?: string | null;
}) {
    const db = await getSQLiteDb();
    const assignments: string[] = [];
    const values: BindValue[] = [];
    const payload: Record<string, unknown> = {};

    if (input.title !== undefined) {
        assignments.push("title = ?");
        values.push(input.title);
        payload.title = input.title;
    }
    if (input.targetMuscle !== undefined) {
        assignments.push("targetMuscle = ?");
        values.push(input.targetMuscle);
        payload.targetMuscle = input.targetMuscle;
    }
    if (input.orderIndex !== undefined) {
        assignments.push("orderIndex = ?");
        values.push(input.orderIndex);
        payload.orderIndex = input.orderIndex;
    }
    if (input.exerciseCatalogId !== undefined) {
        assignments.push("exerciseCatalogId = ?");
        values.push(input.exerciseCatalogId ?? null);
        payload.exerciseCatalogId = input.exerciseCatalogId;
    }

    if (assignments.length === 0) {
        return readExerciseLocal(input.userId, input.exerciseId);
    }

    await db.runAsync(
        `UPDATE workout_split_exercises_local SET ${assignments.join(", ")}
         WHERE userId = ? AND id = ?`,
        [...values, input.userId, input.exerciseId]
    );

    await enqueueUpdate({
        userId: input.userId,
        kind: "update_exercise",
        targetId: input.exerciseId,
        payload,
    });

    return readExerciseLocal(input.userId, input.exerciseId);
}

export async function deleteExerciseLocal(userId: string, exerciseId: string) {
    const db = await getSQLiteDb();

    const sets = await db.getAllAsync<{ id: string }>(
        "SELECT id FROM workout_split_sets_local WHERE userId = ? AND exerciseId = ?",
        [userId, exerciseId]
    );

    await db.withTransactionAsync(async () => {
        await db.runAsync(
            "DELETE FROM workout_split_sets_local WHERE userId = ? AND exerciseId = ?",
            [userId, exerciseId]
        );
        await db.runAsync(
            "DELETE FROM workout_split_exercises_local WHERE userId = ? AND id = ?",
            [userId, exerciseId]
        );
    });

    const { hadPendingCreate } = await dropQueuedEditsFor(userId, [
        exerciseId,
        ...sets.map((row) => row.id),
    ]);

    if (hadPendingCreate && isLocalPlanId(exerciseId)) {
        return;
    }

    await enqueue({
        userId,
        kind: "delete_exercise",
        targetId: exerciseId,
        payload: {},
    });
}

export async function createSetLocal(input: {
    userId: string;
    splitId: string;
    exerciseId: string;
    setNumber: number;
    reps?: number;
    weight?: number;
    distanceKm?: number;
    durationMinutes?: number;
}) {
    const db = await getSQLiteDb();
    const id = createLocalPlanId();
    const values = {
        setNumber: input.setNumber,
        reps: input.reps ?? 0,
        weight: input.weight ?? 0,
        distanceKm: input.distanceKm ?? 0,
        durationMinutes: input.durationMinutes ?? 0,
    };

    await db.runAsync(
        `INSERT INTO workout_split_sets_local (
            id, userId, splitId, exerciseId, setNumber,
            reps, weight, distanceKm, durationMinutes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            id,
            input.userId,
            input.splitId,
            input.exerciseId,
            values.setNumber,
            values.reps,
            values.weight,
            values.distanceKm,
            values.durationMinutes,
        ]
    );

    await enqueue({
        userId: input.userId,
        kind: "create_set",
        localId: id,
        targetId: id,
        parentId: input.exerciseId,
        payload: values,
    });

    return { id, ...values };
}

export async function updateSetLocal(input: {
    userId: string;
    setId: string;
    setNumber?: number;
    reps?: number;
    weight?: number;
    distanceKm?: number;
    durationMinutes?: number;
}) {
    const db = await getSQLiteDb();
    const columns = [
        "setNumber",
        "reps",
        "weight",
        "distanceKm",
        "durationMinutes",
    ] as const;

    const assignments: string[] = [];
    const values: BindValue[] = [];
    const payload: Record<string, unknown> = {};

    for (const column of columns) {
        const value = input[column];
        if (value !== undefined) {
            assignments.push(`${column} = ?`);
            values.push(value);
            payload[column] = value;
        }
    }

    if (assignments.length === 0) {
        return;
    }

    await db.runAsync(
        `UPDATE workout_split_sets_local SET ${assignments.join(", ")}
         WHERE userId = ? AND id = ?`,
        [...values, input.userId, input.setId]
    );

    await enqueueUpdate({
        userId: input.userId,
        kind: "update_set",
        targetId: input.setId,
        payload,
    });
}

export async function deleteSetLocal(userId: string, setId: string) {
    const db = await getSQLiteDb();

    await db.runAsync(
        "DELETE FROM workout_split_sets_local WHERE userId = ? AND id = ?",
        [userId, setId]
    );

    const { hadPendingCreate } = await dropQueuedEditsFor(userId, [setId]);

    if (hadPendingCreate && isLocalPlanId(setId)) {
        return;
    }

    await enqueue({
        userId,
        kind: "delete_set",
        targetId: setId,
        payload: {},
    });
}
