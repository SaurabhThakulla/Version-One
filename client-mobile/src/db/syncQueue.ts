import type { Hydration, HydrationAction } from "../api/hydration";
import { createClientMutationId, createLocalId, getSQLiteDb, nowIso, SyncQueueType } from "./sqlite";

export type LocalHydrationAction = HydrationAction | "goal" | "mirror";

export type SyncQueueRow = {
    id: string;
    type: SyncQueueType;
    payloadJson: string;
    clientMutationId: string;
    synced: number;
    createdAt: string;
    updatedAt: string;
};

export type HydrationLogRow = {
    localLogId: string;
    serverLogId: string | null;
    userId: string;
    entryDate: string;
    action: LocalHydrationAction;
    intakeMl: number | null;
    goalMl: number | null;
    synced: number;
    clientMutationId: string;
    createdAt: string;
    updatedAt: string;
};

type CreateHydrationLogInput = {
    userId: string;
    entryDate: string;
    action: Exclude<LocalHydrationAction, "mirror">;
    intakeMl?: number | null;
    goalMl?: number | null;
    clientMutationId?: string;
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

export async function createHydrationLog(input: CreateHydrationLogInput) {
    const db = await getSQLiteDb();
    const createdAt = nowIso();
    const localLogId = createLocalId("hydration");
    const clientMutationId = input.clientMutationId ?? createClientMutationId("hydration");
    const row: HydrationLogRow = {
        localLogId,
        serverLogId: null,
        userId: input.userId,
        entryDate: input.entryDate,
        action: input.action,
        intakeMl: input.intakeMl ?? null,
        goalMl: input.goalMl ?? null,
        synced: 0,
        clientMutationId,
        createdAt,
        updatedAt: createdAt,
    };

    await db.withTransactionAsync(async () => {
        await db.runAsync(
            `INSERT INTO hydration_logs_local (
                localLogId,
                serverLogId,
                userId,
                entryDate,
                action,
                intakeMl,
                goalMl,
                synced,
                clientMutationId,
                createdAt,
                updatedAt
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
            [
                row.localLogId,
                row.serverLogId,
                row.userId,
                row.entryDate,
                row.action,
                row.intakeMl,
                row.goalMl,
                row.clientMutationId,
                row.createdAt,
                row.updatedAt,
            ]
        );

        await db.runAsync(
            `INSERT OR IGNORE INTO sync_queue (
                id,
                type,
                payloadJson,
                clientMutationId,
                synced,
                createdAt,
                updatedAt
            ) VALUES (?, 'hydration', ?, ?, 0, ?, ?)`,
            [
                createLocalId("queue"),
                JSON.stringify(row),
                row.clientMutationId,
                row.createdAt,
                row.updatedAt,
            ]
        );
    });

    return row;
}

export async function saveHydrationMirror(userId: string, hydration: Hydration) {
    const db = await getSQLiteDb();
    const updatedAt = nowIso();
    const localLogId = `hydration_mirror_${userId}_${hydration.entryDate}`;
    const clientMutationId = `hydration_mirror_${userId}_${hydration.entryDate}`;

    await db.runAsync(
        `INSERT INTO hydration_logs_local (
            localLogId,
            serverLogId,
            userId,
            entryDate,
            action,
            intakeMl,
            goalMl,
            synced,
            clientMutationId,
            createdAt,
            updatedAt
        ) VALUES (?, ?, ?, ?, 'mirror', ?, ?, 1, ?, ?, ?)
        ON CONFLICT(localLogId) DO UPDATE SET
            serverLogId = excluded.serverLogId,
            intakeMl = excluded.intakeMl,
            goalMl = excluded.goalMl,
            synced = 1,
            updatedAt = excluded.updatedAt`,
        [
            localLogId,
            hydration.id,
            userId,
            hydration.entryDate,
            hydration.intakeMl,
            hydration.goalMl,
            clientMutationId,
            hydration.createdAt ?? updatedAt,
            updatedAt,
        ]
    );
}

export async function getUnsyncedHydrationLogs(userId: string) {
    const db = await getSQLiteDb();

    return db.getAllAsync<HydrationLogRow>(
        `SELECT * FROM hydration_logs_local
        WHERE userId = ? AND synced = 0
        ORDER BY createdAt ASC`,
        [userId]
    );
}

export async function markHydrationLogSynced(
    clientMutationId: string,
    serverLogId?: string | null
) {
    const db = await getSQLiteDb();
    const updatedAt = nowIso();

    await db.withTransactionAsync(async () => {
        await db.runAsync(
            `UPDATE hydration_logs_local
            SET synced = 1,
                serverLogId = COALESCE(?, serverLogId),
                updatedAt = ?
            WHERE clientMutationId = ?`,
            [serverLogId ?? null, updatedAt, clientMutationId]
        );

        await db.runAsync(
            "UPDATE sync_queue SET synced = 1, updatedAt = ? WHERE clientMutationId = ?",
            [updatedAt, clientMutationId]
        );
    });
}

export async function getLocalHydration(userId: string, entryDate: string) {
    const db = await getSQLiteDb();
    const row = await db.getFirstAsync<HydrationLogRow>(
        `SELECT * FROM hydration_logs_local
        WHERE userId = ? AND entryDate = ?
        ORDER BY updatedAt DESC, createdAt DESC
        LIMIT 1`,
        [userId, entryDate]
    );

    if (!row) {
        return null;
    }

    const intakeMl = row.intakeMl ?? 0;
    const goalMl = row.goalMl ?? 0;
    const progressPercent = goalMl > 0
        ? Math.min(Math.round((intakeMl / goalMl) * 100), 100)
        : 0;

    return {
        id: row.serverLogId ?? row.localLogId,
        entryDate: row.entryDate,
        intakeMl,
        goalMl,
        progressPercent,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    } satisfies Hydration;
}
