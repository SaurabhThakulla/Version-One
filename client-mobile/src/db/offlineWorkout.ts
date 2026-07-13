import AsyncStorage from "@react-native-async-storage/async-storage";

import type {
    WorkoutCatalogExercise,
    WorkoutSet,
    WorkoutSplit,
} from "../api/workout";
import {
    createClientMutationId,
    createLocalId,
    getSQLiteDb,
    nowIso,
} from "./sqlite";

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
    durationMinutes: number;
    localDate: string;
    completedSetIds: string[];
    setUpdates: OfflineWorkoutSetUpdate[];
};

export type OfflineWorkoutCompletionRow = {
    clientMutationId: string;
    userId: string;
    splitId: string;
    serverSessionId: string | null;
    payloadJson: string;
    synced: number;
    createdAt: string;
    updatedAt: string;
};

const splitsKey = (userId: string) => `${SPLITS_CACHE_PREFIX}:${userId}`;
const catalogKey = (userId: string) => `${CATALOG_CACHE_PREFIX}:${userId}`;

export async function saveWorkoutSplitsCache(userId: string, splits: WorkoutSplit[]) {
    await AsyncStorage.setItem(splitsKey(userId), JSON.stringify(splits));
}

export async function getWorkoutSplitsCache(userId: string) {
    const raw = await AsyncStorage.getItem(splitsKey(userId));
    return raw ? JSON.parse(raw) as WorkoutSplit[] : [];
}

export async function getWorkoutSplitCache(userId: string, splitId: string) {
    const splits = await getWorkoutSplitsCache(userId);
    return splits.find((split) => split.id === splitId) ?? null;
}

export async function saveWorkoutCatalogCache(
    userId: string,
    exercises: WorkoutCatalogExercise[]
) {
    await AsyncStorage.setItem(catalogKey(userId), JSON.stringify(exercises));
}

export async function getWorkoutCatalogCache(userId: string) {
    const raw = await AsyncStorage.getItem(catalogKey(userId));
    return raw ? JSON.parse(raw) as WorkoutCatalogExercise[] : [];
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

export async function getUnsyncedWorkoutCompletions(userId: string) {
    const db = await getSQLiteDb();
    return db.getAllAsync<OfflineWorkoutCompletionRow>(
        `SELECT * FROM workout_completions_local
         WHERE userId = ? AND synced = 0
         ORDER BY createdAt ASC`,
        [userId]
    );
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

export async function markWorkoutCompletionSynced(clientMutationId: string) {
    const db = await getSQLiteDb();
    const updatedAt = nowIso();
    await db.withTransactionAsync(async () => {
        await db.runAsync(
            `UPDATE workout_completions_local
             SET synced = 1, updatedAt = ?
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

export function requestOfflineWorkoutSync() {
    syncListeners.forEach((listener) => listener());
}

export function subscribeOfflineWorkoutSync(listener: () => void) {
    syncListeners.add(listener);
    return () => {
        syncListeners.delete(listener);
    };
}
