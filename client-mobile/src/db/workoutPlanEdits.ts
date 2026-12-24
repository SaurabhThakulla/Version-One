import type {
    WorkoutExercise,
    WorkoutSplit,
    WorkoutTrackingType,
} from "../api/workout";
import { TEMPORARY_WORKOUT_DESCRIPTION } from "../api/workout";
import { isAttemptDue } from "../services/workout/syncBackoff";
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
 * real one, every reference has to move with it. `recordServerId` notes the
 * pair, uploads resolve ids through it, and `applyServerIds` rewrites the rows
 * on the device once no running workout is keyed by the old ids.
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

/**
 * The id a plan row goes by on this device now.
 *
 * A screen opened before the server's id was applied still holds the old one,
 * so everything that reads or writes the plan tables passes its ids through here.
 */
async function currentPlanId(userId: string, id: string) {
    if (!isLocalPlanId(id)) {
        return id;
    }

    const db = await getSQLiteDb();
    const row = await db.getFirstAsync<{ serverId: string }>(
        `SELECT serverId FROM workout_plan_ids_local
         WHERE userId = ? AND localId = ? AND applied = 1`,
        [userId, id]
    );
    return row?.serverId ?? id;
}

/** `getWorkoutSplitLocal`, for a caller whose id may since have been replaced. */
export async function getCurrentWorkoutSplitLocal(userId: string, splitId: string) {
    return getWorkoutSplitLocal(userId, await currentPlanId(userId, splitId));
}

/** The id to send the server: its own, or a device id if it never issued one. */
export async function toServerPlanId(userId: string, id: string) {
    if (!isLocalPlanId(id)) {
        return id;
    }

    const db = await getSQLiteDb();
    const row = await db.getFirstAsync<{ serverId: string }>(
        "SELECT serverId FROM workout_plan_ids_local WHERE userId = ? AND localId = ?",
        [userId, id]
    );
    return row?.serverId ?? id;
}

/* -------------------- queue -------------------- */

let planRevision = 0;

/**
 * Changes on every plan edit. A download that sees a different value after its
 * request than before is older than what is on the device.
 */
export const getPlanRevision = () => planRevision;

type EnqueueInput = {
    userId: string;
    kind: WorkoutPlanEditKind;
    localId?: string | null;
    targetId?: string | null;
    parentId?: string | null;
    payload: Record<string, unknown>;
};

async function enqueue(input: EnqueueInput) {
    planRevision += 1;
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
 * Rewrites a queued edit, unless its upload has started. Reports whether it did.
 * The check is in the UPDATE itself so an upload cannot claim it in between.
 */
async function replaceUnsentPayload(seq: number, payload: Record<string, unknown>) {
    planRevision += 1;
    const db = await getSQLiteDb();
    const result = await db.runAsync(
        `UPDATE workout_plan_edits_local
         SET payloadJson = ?, updatedAt = ? WHERE seq = ? AND attemptCount = 0`,
        [JSON.stringify(payload), nowIso(), seq]
    );
    return result.changes > 0;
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
 * reorder history. Never into one whose upload has started either -- the request
 * has already left with the old values.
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
        if (await replaceUnsentPayload(last.seq, merged)) {
            return;
        }
    }

    await enqueue(input);
}

/**
 * Removes queued edits for a row the user has just deleted, and reports whether
 * its create was still waiting, never sent. One that was sent may exist on the
 * server whatever became of the answer, so that still needs a delete.
 *
 * A split created and deleted before the phone next had signal never needs to
 * reach the server at all -- creating it only to delete it would be two
 * requests to arrive back where we started, and would briefly put a plan in the
 * user's account that they had already thrown away.
 */
async function dropQueuedEditsFor(
    userId: string,
    deletedId: string,
    childIds: string[] = []
): Promise<{ hadUnsentCreate: boolean }> {
    const db = await getSQLiteDb();
    const ids = [deletedId, ...childIds];
    const placeholders = ids.map(() => "?").join(", ");
    // The deleted row's own create only: a routine the server has can still hold
    // an exercise it has not, and deleting it must reach the server.
    const create = await db.getFirstAsync<{ seq: number }>(
        `SELECT seq FROM workout_plan_edits_local
         WHERE userId = ? AND kind IN ('create_split', 'create_exercise', 'create_set')
           AND attemptCount = 0 AND localId = ?`,
        [userId, deletedId]
    );

    await db.runAsync(
        `DELETE FROM workout_plan_edits_local
         WHERE userId = ?
           AND (targetId IN (${placeholders}) OR parentId IN (${placeholders}) OR localId IN (${placeholders}))`,
        [userId, ...ids, ...ids, ...ids]
    );

    return { hadUnsentCreate: Boolean(create) };
}

/**
 * Takes the next edit to upload, or null when there is none ready.
 *
 * Only ever the oldest: while it is cooling off after a failure, everything
 * behind it waits too, since those edits may depend on it. Counting the attempt
 * before the request is what stops a new edit from merging into this one.
 */
export async function claimNextPlanEdit(userId: string): Promise<WorkoutPlanEditRow | null> {
    const db = await getSQLiteDb();
    const next = await db.getFirstAsync<{ seq: number; nextAttemptAt: string | null }>(
        `SELECT seq, nextAttemptAt FROM workout_plan_edits_local
         WHERE userId = ? ORDER BY seq ASC LIMIT 1`,
        [userId]
    );
    if (!next || !isAttemptDue(next.nextAttemptAt, new Date())) {
        return null;
    }

    await db.runAsync(
        "UPDATE workout_plan_edits_local SET attemptCount = attemptCount + 1 WHERE seq = ?",
        [next.seq]
    );
    const claimed = await db.getFirstAsync<WorkoutPlanEditRow>(
        "SELECT * FROM workout_plan_edits_local WHERE seq = ?",
        [next.seq]
    );
    // Gone if the user deleted the row it was for in the meantime.
    return claimed ?? claimNextPlanEdit(userId);
}

/**
 * How much of the plan on this device the server's copy does not match yet:
 * edits still queued, plus created rows still going by their device id.
 */
export async function countPendingPlanEdits(userId: string): Promise<number> {
    const db = await getSQLiteDb();
    const row = await db.getFirstAsync<{ total: number }>(
        `SELECT (SELECT COUNT(*) FROM workout_plan_edits_local WHERE userId = ?)
              + (SELECT COUNT(*) FROM workout_plan_ids_local WHERE userId = ? AND applied = 0)
              AS total`,
        [userId, userId]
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
         SET nextAttemptAt = ?, lastError = ?, updatedAt = ?
         WHERE seq = ?`,
        [nextAttemptAt, message, nowIso(), seq]
    );
}

export async function clearPlanEdits(userId: string) {
    const db = await getSQLiteDb();
    await db.runAsync("DELETE FROM workout_plan_edits_local WHERE userId = ?", [userId]);
}

/** Notes the server's id for a row created on the device. */
export async function recordServerId(userId: string, localId: string, serverId: string) {
    const db = await getSQLiteDb();
    await db.runAsync(
        `INSERT OR IGNORE INTO workout_plan_ids_local (localId, userId, serverId)
         VALUES (?, ?, ?)`,
        [localId, userId, serverId]
    );
}

/**
 * Queues the removal of the blank first set the server adds to every new
 * exercise. The sets made on the device are the plan; leaving this one would
 * give each exercise an extra set nobody added.
 */
export async function enqueueServerSetRemoval(userId: string, setId: string) {
    await enqueue({ userId, kind: "delete_set", targetId: setId, payload: {} });
}

/**
 * Replaces device ids with the ones the server issued, and reports whether any
 * plan row changed its id.
 *
 * Finished workouts are always rewritten, so they upload against the plan they
 * were done on. The plan tables wait until no workout is running: its draft and
 * the open screen are keyed by the device ids, and renaming the plan under them
 * would drop the sets already ticked.
 *
 * One transaction per id: a half-applied rename would leave sets pointing at an
 * exercise that no longer exists under that name.
 */
export async function applyServerIds(userId: string, isWorkoutRunning: () => boolean) {
    const db = await getSQLiteDb();
    const pairs = await db.getAllAsync<{ localId: string; serverId: string }>(
        "SELECT localId, serverId FROM workout_plan_ids_local WHERE userId = ? AND applied = 0",
        [userId]
    );
    let changed = false;

    for (const { localId, serverId } of pairs) {
        await db.withTransactionAsync(async () => {
            const updatedAt = nowIso();
            // The payload names the sets and exercises by id as well.
            await db.runAsync(
                `UPDATE workout_completions_local
                 SET splitId = REPLACE(splitId, ?, ?),
                     payloadJson = REPLACE(payloadJson, ?, ?), updatedAt = ?
                 WHERE userId = ? AND synced = 0`,
                [localId, serverId, localId, serverId, updatedAt, userId]
            );

            if (isWorkoutRunning()) {
                return;
            }

            for (const [table, column] of ID_COLUMNS) {
                await db.runAsync(
                    `UPDATE ${table} SET ${column} = ? WHERE userId = ? AND ${column} = ?`,
                    [serverId, userId, localId]
                );
            }
            await db.runAsync(
                "UPDATE workout_plan_ids_local SET applied = 1 WHERE localId = ?",
                [localId]
            );
            changed = true;
        });
    }

    return changed;
}

/** Every column that can hold a plan row's id. */
const ID_COLUMNS = [
    ["workout_splits_local", "id"],
    ["workout_split_exercises_local", "id"],
    ["workout_split_exercises_local", "splitId"],
    ["workout_split_sets_local", "id"],
    ["workout_split_sets_local", "splitId"],
    ["workout_split_sets_local", "exerciseId"],
    ["workout_plan_edits_local", "targetId"],
    ["workout_plan_edits_local", "parentId"],
] as const;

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
 * While the split's own create is still queued and unsent, the rename is folded
 * into it, so the server is only ever told about the split once, already
 * carrying its current name.
 */
export async function updateSplitLocal(input: {
    userId: string;
    splitId: string;
    title?: string;
    description?: string;
}): Promise<WorkoutSplit | null> {
    const db = await getSQLiteDb();
    const splitId = await currentPlanId(input.userId, input.splitId);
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
        return getWorkoutSplitLocal(input.userId, splitId);
    }

    await db.runAsync(
        `UPDATE workout_splits_local SET ${assignments.join(", ")}, updatedAt = ?
         WHERE userId = ? AND id = ?`,
        [...values, nowIso(), input.userId, splitId]
    );

    const pending = await db.getFirstAsync<WorkoutPlanEditRow>(
        `SELECT * FROM workout_plan_edits_local
         WHERE userId = ? AND kind = 'create_split' AND localId = ?`,
        [input.userId, splitId]
    );
    // Merged into the existing payload rather than replacing it: it also carries
    // the description, which a rename must not blank.
    const folded = pending && (await replaceUnsentPayload(pending.seq, {
        ...(JSON.parse(pending.payloadJson) as Record<string, unknown>),
        ...payload,
    }));

    if (!folded) {
        await enqueueUpdate({
            userId: input.userId,
            kind: "update_split",
            targetId: splitId,
            payload,
        });
    }

    return getWorkoutSplitLocal(input.userId, splitId);
}

export async function deleteSplitLocal(userId: string, id: string) {
    const db = await getSQLiteDb();
    const splitId = await currentPlanId(userId, id);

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

    const { hadUnsentCreate } = await dropQueuedEditsFor(userId, splitId, [
        ...exercises.map((row) => row.id),
        ...sets.map((row) => row.id),
    ]);

    // Nothing to delete on a server that was never told it existed.
    if (hadUnsentCreate) {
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
    const splitId = await currentPlanId(input.userId, input.splitId);

    const lastOrder = await db.getFirstAsync<{ maxOrder: number | null }>(
        `SELECT MAX(orderIndex) AS maxOrder FROM workout_split_exercises_local
         WHERE userId = ? AND splitId = ?`,
        [input.userId, splitId]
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
            splitId,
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
        parentId: splitId,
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
    const exerciseId = await currentPlanId(input.userId, input.exerciseId);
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
        return readExerciseLocal(input.userId, exerciseId);
    }

    await db.runAsync(
        `UPDATE workout_split_exercises_local SET ${assignments.join(", ")}
         WHERE userId = ? AND id = ?`,
        [...values, input.userId, exerciseId]
    );

    await enqueueUpdate({
        userId: input.userId,
        kind: "update_exercise",
        targetId: exerciseId,
        payload,
    });

    return readExerciseLocal(input.userId, exerciseId);
}

export async function deleteExerciseLocal(userId: string, id: string) {
    const db = await getSQLiteDb();
    const exerciseId = await currentPlanId(userId, id);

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

    const { hadUnsentCreate } = await dropQueuedEditsFor(
        userId,
        exerciseId,
        sets.map((row) => row.id)
    );

    if (hadUnsentCreate) {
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
    const splitId = await currentPlanId(input.userId, input.splitId);
    const exerciseId = await currentPlanId(input.userId, input.exerciseId);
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
            splitId,
            exerciseId,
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
        parentId: exerciseId,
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
    const setId = await currentPlanId(input.userId, input.setId);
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
        [...values, input.userId, setId]
    );

    await enqueueUpdate({
        userId: input.userId,
        kind: "update_set",
        targetId: setId,
        payload,
    });
}

export async function deleteSetLocal(userId: string, id: string) {
    const db = await getSQLiteDb();
    const setId = await currentPlanId(userId, id);

    await db.runAsync(
        "DELETE FROM workout_split_sets_local WHERE userId = ? AND id = ?",
        [userId, setId]
    );

    const { hadUnsentCreate } = await dropQueuedEditsFor(userId, setId);

    if (hadUnsentCreate) {
        return;
    }

    await enqueue({
        userId,
        kind: "delete_set",
        targetId: setId,
        payload: {},
    });
}
