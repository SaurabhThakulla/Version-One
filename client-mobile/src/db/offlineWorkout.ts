import AsyncStorage from "@react-native-async-storage/async-storage";

import type {
    CompletedWorkoutSession,
    WorkoutSet,
    WorkoutSplit,
} from "../api/workout";
import { getNextAttemptAt } from "../services/workout/syncBackoff";
import { getAllExercises } from "./exerciseCatalogLocal";
import {
    createClientMutationId,
    createLocalId,
    getSQLiteDb,
    nowIso,
} from "./sqlite";
import {
    getWorkoutSplitLocal,
    getWorkoutSplitsLocal,
    saveWorkoutSplitsLocal,
    upsertWorkoutSplitLocal,
} from "./workoutSplitsLocal";

/** Legacy AsyncStorage documents, cleared once on upgrade. */
const SPLITS_CACHE_PREFIX = "@aura/workout-splits/v1";
const CATALOG_CACHE_PREFIX = "@aura/workout-catalog/v1";
const syncListeners = new Set<() => void>();

export type OfflineWorkoutSetUpdate = Pick<
    WorkoutSet,
    "id" | "reps" | "weight" | "distanceKm" | "durationMinutes"
>;

export type OfflineWorkoutCompletionPayload = {
    sessionId: string | null;
    startedAt: string;
    /** When the user tapped finish, as opposed to when the upload ran. */
    finishedAt?: string;
    durationMinutes: number;
    localDate: string;
    completedSetIds: string[];
    setUpdates: OfflineWorkoutSetUpdate[];
    /**
     * The workout as performed, exercise by exercise and set by set.
     *
     * Recorded at finish time rather than reconstructed at upload time. A
     * queued workout can sit on the device for days, and in that window the
     * split it came from may be edited, reordered or deleted -- at which point
     * the ids in `completedSetIds` no longer describe anything, and the reps
     * the user actually did exist nowhere else.
     */
    exercises?: OfflineWorkoutPerformedExercise[];
};

export type OfflineWorkoutPerformedSet = {
    setNumber: number;
    reps: number;
    weight: number;
    distanceKm: number;
    durationMinutes: number;
    isCompleted: boolean;
};

export type OfflineWorkoutPerformedExercise = {
    workoutExerciseId: string | null;
    exerciseCatalogId: string | null;
    nameSnapshot: string;
    orderIndex: number;
    sets: OfflineWorkoutPerformedSet[];
};

export type OfflineWorkoutCompletionRow = {
    clientMutationId: string;
    userId: string;
    splitId: string;
    serverSessionId: string | null;
    payloadJson: string;
    synced: number;
    attemptCount: number;
    lastAttemptAt: string | null;
    /** When this item may next be retried. Null means "as soon as possible". */
    nextAttemptAt: string | null;
    lastError: string | null;
    createdAt: string;
    updatedAt: string;
};


/**
 * A workout is finished on the device and uploaded afterwards, so it needs an
 * id of its own until the server issues the real one. Naming it after the
 * upload is what lets a reader tell the two apart — and match a session on
 * screen back to the queue entry that is still holding it.
 */
const PENDING_SESSION_ID_PREFIX = "offline_";

export function getPendingSessionId(clientMutationId: string) {
    return `${PENDING_SESSION_ID_PREFIX}${clientMutationId}`;
}

export function isPendingSessionId(sessionId: string) {
    return sessionId.startsWith(PENDING_SESSION_ID_PREFIX);
}

/** Finished workouts as last seen — the server's, plus any still queued. */
export function getCompletedWorkoutsCacheKey(userId: string) {
    return `aura_completed_workouts_${userId}`;
}

export async function getCachedCompletedWorkouts(userId: string) {
    const raw = await AsyncStorage.getItem(getCompletedWorkoutsCacheKey(userId));
    return raw ? JSON.parse(raw) as CompletedWorkoutSession[] : [];
}

/**
 * The offline copies of the splits and the catalog.
 *
 * These used to be two AsyncStorage documents -- the whole catalog as one JSON
 * string, all the splits as another -- so looking up a single exercise meant
 * parsing every exercise, on every navigation. They are tables now
 * (`exerciseCatalogLocal`, `workoutSplitsLocal`); the names here are kept so
 * that the query hooks calling them did not all have to change at once, and so
 * there stays exactly one place that decides where offline workout data lives.
 *
 * Writing to the catalog goes through `syncExerciseCatalog` rather than through
 * here: it is version-checked and incremental, and a second write path would
 * be one that skipped those.
 */
export async function saveWorkoutSplitsCache(userId: string, splits: WorkoutSplit[]) {
    await saveWorkoutSplitsLocal(userId, splits);
}

export async function saveWorkoutSplitCache(userId: string, split: WorkoutSplit) {
    await upsertWorkoutSplitLocal(userId, split);
}

export async function getWorkoutSplitsCache(userId: string) {
    return getWorkoutSplitsLocal(userId);
}

export async function getWorkoutSplitCache(userId: string, splitId: string) {
    return getWorkoutSplitLocal(userId, splitId);
}

export async function getWorkoutCatalogCache(_userId: string) {
    return getAllExercises();
}

export async function enqueueWorkoutCompletion(input: {
    userId: string;
    splitId: string;
    payload: OfflineWorkoutCompletionPayload;
}) {
    const db = await getSQLiteDb();
    const createdAt = nowIso();
    const clientMutationId = createClientMutationId("workout");
    const serverSessionId = input.payload.sessionId;

    await db.withTransactionAsync(async () => {
        await db.runAsync(
            `INSERT INTO workout_completions_local (
                clientMutationId, userId, splitId, serverSessionId,
                payloadJson, synced, createdAt, updatedAt
            ) VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
            [
                clientMutationId,
                input.userId,
                input.splitId,
                serverSessionId,
                JSON.stringify(input.payload),
                createdAt,
                createdAt,
            ]
        );
        await db.runAsync(
            `INSERT OR IGNORE INTO sync_queue (
                id, type, payloadJson, clientMutationId, synced, createdAt, updatedAt
            ) VALUES (?, 'workout_completion', ?, ?, 0, ?, ?)`,
            [
                createLocalId("queue"),
                JSON.stringify(input.payload),
                clientMutationId,
                createdAt,
                createdAt,
            ]
        );
    });

    return clientMutationId;
}

/**
 * Everything still waiting to upload, including items inside their backoff.
 *
 * This is the list the user is shown: a workout that failed twenty seconds ago
 * is still waiting, and hiding it until its next attempt is due would read as
 * the app having lost it.
 */
export async function getUnsyncedWorkoutCompletions(userId: string) {
    const db = await getSQLiteDb();
    return db.getAllAsync<OfflineWorkoutCompletionRow>(
        `SELECT * FROM workout_completions_local
         WHERE userId = ? AND synced = 0
         ORDER BY createdAt ASC`,
        [userId]
    );
}

/**
 * The subset the uploader may attempt right now.
 *
 * Every trigger -- reconnect, resume, app start, the manual button -- used to
 * retry every failed item immediately, so a server returning 500 was asked
 * again on each of them. An item that has just failed sits out until its
 * `nextAttemptAt`, and one that has never been tried has none and goes first.
 */
export async function getDueWorkoutCompletions(userId: string) {
    const db = await getSQLiteDb();
    return db.getAllAsync<OfflineWorkoutCompletionRow>(
        `SELECT * FROM workout_completions_local
         WHERE userId = ? AND synced = 0
           AND (nextAttemptAt IS NULL OR nextAttemptAt <= ?)
         ORDER BY createdAt ASC`,
        [userId, nowIso()]
    );
}

/** Records a failed attempt and schedules when the next one may run. */
export async function recordWorkoutCompletionAttempt(
    clientMutationId: string,
    error: unknown
) {
    const db = await getSQLiteDb();
    const row = await db.getFirstAsync<{ attemptCount: number }>(
        "SELECT attemptCount FROM workout_completions_local WHERE clientMutationId = ?",
        [clientMutationId]
    );

    const attemptCount = (row?.attemptCount ?? 0) + 1;
    const now = new Date();
    const nextAttemptAt = getNextAttemptAt(attemptCount, now).toISOString();
    const message = String(
        (error as { message?: string })?.message ?? error ?? "Unknown error"
    ).slice(0, 500);

    await db.runAsync(
        `UPDATE workout_completions_local
         SET attemptCount = ?, lastAttemptAt = ?, nextAttemptAt = ?,
             lastError = ?, updatedAt = ?
         WHERE clientMutationId = ?`,
        [
            attemptCount,
            now.toISOString(),
            nextAttemptAt,
            message,
            now.toISOString(),
            clientMutationId,
        ]
    );

    return { attemptCount, nextAttemptAt };
}

export async function saveWorkoutCompletionSessionId(
    clientMutationId: string,
    serverSessionId: string
) {
    const db = await getSQLiteDb();
    await db.runAsync(
        `UPDATE workout_completions_local
         SET serverSessionId = ?, updatedAt = ?
         WHERE clientMutationId = ?`,
        [serverSessionId, nowIso(), clientMutationId]
    );
}

/**
 * Forgets the server session this completion was aiming at.
 *
 * Called when the server says that session can no longer be finished -- it was
 * closed by the stale-session reaper while the upload was still failing. The
 * workout itself is untouched and stays queued; dropping the id is what lets
 * the next attempt open a fresh session to put it in.
 */
export async function clearWorkoutCompletionSessionId(clientMutationId: string) {
    const db = await getSQLiteDb();
    await db.runAsync(
        `UPDATE workout_completions_local
         SET serverSessionId = NULL, updatedAt = ?
         WHERE clientMutationId = ?`,
        [nowIso(), clientMutationId]
    );
}

export async function markWorkoutCompletionSynced(clientMutationId: string) {
    const db = await getSQLiteDb();
    const updatedAt = nowIso();
    await db.withTransactionAsync(async () => {
        await db.runAsync(
            `UPDATE workout_completions_local
             SET synced = 1, nextAttemptAt = NULL, lastError = NULL, updatedAt = ?
             WHERE clientMutationId = ?`,
            [updatedAt, clientMutationId]
        );
        await db.runAsync(
            `UPDATE sync_queue SET synced = 1, updatedAt = ?
             WHERE clientMutationId = ?`,
            [updatedAt, clientMutationId]
        );
    });
}

/**
 * Ask whoever runs the uploads to run them now.
 *
 * Reports whether anyone was there to hear it. The worker is mounted with the
 * app shell rather than by the screens that queue work, so it can be absent —
 * and a "Sync now" that hands its request to nobody must not look like one that
 * ran and found nothing.
 */
export function requestOfflineWorkoutSync() {
    syncListeners.forEach((listener) => listener());
    return syncListeners.size > 0;
}

export function subscribeOfflineWorkoutSync(listener: () => void) {
    syncListeners.add(listener);
    return () => {
        syncListeners.delete(listener);
    };
}

/**
 * Whether an upload run is in progress, shared rather than owned by the worker.
 *
 * The run is started from one place and watched from another: asking for a sync
 * is fire-and-forget, so a screen with a "Sync now" button has no return value
 * to wait on and nothing to show for the tap. This is what it watches instead.
 */
let offlineSyncRunning = false;
const syncRunListeners = new Set<(isRunning: boolean) => void>();

export function isOfflineSyncRunning() {
    return offlineSyncRunning;
}

export function setOfflineSyncRunning(isRunning: boolean) {
    if (offlineSyncRunning === isRunning) {
        return;
    }

    offlineSyncRunning = isRunning;
    syncRunListeners.forEach((listener) => listener(isRunning));
}

export function subscribeOfflineSyncRunning(listener: (isRunning: boolean) => void) {
    syncRunListeners.add(listener);
    return () => {
        syncRunListeners.delete(listener);
    };
}

/**
 * Removes the AsyncStorage documents the catalog and splits used to live in.
 *
 * They are dead weight after the move to SQLite -- the catalog blob alone was
 * hundreds of kilobytes of JSON that nothing reads any more. Run once per
 * launch, and deliberately failure-tolerant: leaving stale keys behind is
 * untidy, not broken, and is no reason to fail a startup.
 */
export async function clearLegacyWorkoutBlobCaches(userId: string) {
    try {
        await AsyncStorage.multiRemove([
            `${SPLITS_CACHE_PREFIX}:${userId}`,
            `${CATALOG_CACHE_PREFIX}:${userId}`,
        ]);
    } catch {
        // Best effort.
    }
}
