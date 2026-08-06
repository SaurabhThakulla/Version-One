import { createClientMutationId, createLocalId, getSQLiteDb, nowIso, SyncQueueType } from "./sqlite";

export type SyncQueueRow = {
    id: string;
    type: SyncQueueType;
    payloadJson: string;
    clientMutationId: string;
    synced: number;
    createdAt: string;
    updatedAt: string;
};

export async function enqueueSyncQueue(
    type: SyncQueueType,
    payload: unknown,
    clientMutationId: string
) {
    const db = await getSQLiteDb();
    const createdAt = nowIso();

    await db.runAsync(
        `INSERT OR IGNORE INTO sync_queue (
            id,
            type,
            payloadJson,
            clientMutationId,
            synced,
            createdAt,
            updatedAt
        ) VALUES (?, ?, ?, ?, 0, ?, ?)`,
        [
            createLocalId("queue"),
            type,
            JSON.stringify(payload),
            clientMutationId,
            createdAt,
            createdAt,
        ]
    );
}

export async function markSyncQueueSynced(clientMutationId: string) {
    const db = await getSQLiteDb();
    const updatedAt = nowIso();

    await db.runAsync(
        "UPDATE sync_queue SET synced = 1, updatedAt = ? WHERE clientMutationId = ?",
        [updatedAt, clientMutationId]
    );
}

export async function getPendingSyncQueue() {
    const db = await getSQLiteDb();

    return db.getAllAsync<SyncQueueRow>(
        "SELECT * FROM sync_queue WHERE synced = 0 ORDER BY createdAt ASC"
    );
}
