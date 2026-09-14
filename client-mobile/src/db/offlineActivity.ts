import AsyncStorage from "@react-native-async-storage/async-storage";

import type { Activity, CreateActivityPayload } from "../api/activity";
import {
    createClientMutationId,
    createLocalId,
    getSQLiteDb,
    nowIso,
} from "./sqlite";

/**
 * Local-first storage for finished activities.
 *
 * A run is over the moment the user presses Finish, and losing it to a dead
 * network at that exact moment would be the worst possible time. The completion
 * screen therefore reads from here, and the upload happens behind it.
 */

const HISTORY_CACHE_PREFIX = "@aura/activity-history/v1";

export type ActivityUploadRow = {
    clientMutationId: string;
    userId: string;
    serverActivityId: string | null;
    payloadJson: string;
    synced: number;
    createdAt: string;
    updatedAt: string;
};

/**
 * An activity that exists only on the device so far. Prefixed so a reader can
 * tell it apart from a server id at a glance, matching the convention the
 * offline workout queue already uses.
 */
const PENDING_ACTIVITY_ID_PREFIX = "offline_activity_";

export function getPendingActivityId(clientMutationId: string) {
    return `${PENDING_ACTIVITY_ID_PREFIX}${clientMutationId}`;
}

export function isPendingActivityId(activityId: string) {
    return activityId.startsWith(PENDING_ACTIVITY_ID_PREFIX);
}

export function getActivityHistoryCacheKey(userId: string) {
    return `${HISTORY_CACHE_PREFIX}:${userId}`;
}

export async function getCachedActivities(userId: string): Promise<Activity[]> {
    try {
        const raw = await AsyncStorage.getItem(getActivityHistoryCacheKey(userId));
        return raw ? (JSON.parse(raw) as Activity[]) : [];
    } catch {
        return [];
    }
}

export async function saveCachedActivities(
    userId: string,
    activities: Activity[]
): Promise<void> {
    await AsyncStorage.setItem(
        getActivityHistoryCacheKey(userId),
        JSON.stringify(activities)
    );
}

/**
 * Queues a finished activity for upload and returns the mutation id that
 * identifies it. The same id is sent to the server, which is what makes a retry
 * return the stored activity rather than create a second one.
 */
export async function enqueueActivityUpload(input: {
    userId: string;
    payload: Omit<CreateActivityPayload, "clientMutationId">;
}): Promise<{ clientMutationId: string; payload: CreateActivityPayload }> {
    const db = await getSQLiteDb();
    const createdAt = nowIso();
    const clientMutationId = createClientMutationId("activity");
    const payload: CreateActivityPayload = {
        ...input.payload,
        clientMutationId,
    };

    await db.withTransactionAsync(async () => {
        await db.runAsync(
            `INSERT INTO activity_uploads_local (
                clientMutationId, userId, serverActivityId,
                payloadJson, synced, createdAt, updatedAt
            ) VALUES (?, ?, NULL, ?, 0, ?, ?)`,
            [
                clientMutationId,
                input.userId,
                JSON.stringify(payload),
                createdAt,
                createdAt,
            ]
        );
        await db.runAsync(
            `INSERT OR IGNORE INTO sync_queue (
                id, type, payloadJson, clientMutationId, synced, createdAt, updatedAt
            ) VALUES (?, 'gps_activity', ?, ?, 0, ?, ?)`,
            [
                createLocalId("queue"),
                JSON.stringify(payload),
                clientMutationId,
                createdAt,
                createdAt,
            ]
        );
    });

    return { clientMutationId, payload };
}

export async function getUnsyncedActivityUploads(
    userId: string
): Promise<ActivityUploadRow[]> {
    const db = await getSQLiteDb();
    return db.getAllAsync<ActivityUploadRow>(
        `SELECT * FROM activity_uploads_local
         WHERE userId = ? AND synced = 0
         ORDER BY createdAt ASC`,
        [userId]
    );
}

export async function markActivityUploadSynced(
    clientMutationId: string,
    serverActivityId: string | null
): Promise<void> {
    const db = await getSQLiteDb();
    const updatedAt = nowIso();

    await db.withTransactionAsync(async () => {
        await db.runAsync(
            `UPDATE activity_uploads_local
             SET synced = 1, serverActivityId = ?, updatedAt = ?
             WHERE clientMutationId = ?`,
            [serverActivityId, updatedAt, clientMutationId]
        );
        await db.runAsync(
            `UPDATE sync_queue SET synced = 1, updatedAt = ?
             WHERE clientMutationId = ?`,
            [updatedAt, clientMutationId]
        );
    });
}

export async function getActivityUpload(
    clientMutationId: string
): Promise<ActivityUploadRow | null> {
    const db = await getSQLiteDb();
    const row = await db.getFirstAsync<ActivityUploadRow>(
        "SELECT * FROM activity_uploads_local WHERE clientMutationId = ? LIMIT 1",
        [clientMutationId]
    );

    return row ?? null;
}

/**
 * Renders a queued upload as an `Activity`, so a run that has not reached the
 * server yet still appears in history and opens a detail screen like any other.
 *
 * Pace and average speed are derived here exactly as the server derives them,
 * so the numbers do not shift when the real row arrives.
 */
export function toPendingActivity(
    row: ActivityUploadRow,
    payload: CreateActivityPayload
): Activity {
    const distanceMeters = payload.distanceMeters;
    const movingSeconds = payload.movingSeconds;
    const averageSpeed =
        movingSeconds > 0 && distanceMeters > 0 ? distanceMeters / movingSeconds : 0;

    return {
        id: getPendingActivityId(row.clientMutationId),
        userId: row.userId,
        type: payload.type,
        title: payload.title ?? "",
        startedAt: payload.startedAt,
        endedAt: payload.endedAt,
        elapsedSeconds: payload.elapsedSeconds,
        movingSeconds,
        distanceMeters,
        calories: payload.calories ?? 0,
        averageSpeed,
        averagePaceSecondsPerKm:
            averageSpeed > 0 ? Math.round(movingSeconds / (distanceMeters / 1000)) : null,
        maxSpeed: payload.maxSpeed ?? 0,
        elevationGainMeters: payload.elevationGainMeters ?? null,
        elevationLossMeters: payload.elevationLossMeters ?? null,
        startCoordinate: payload.startCoordinate ?? null,
        endCoordinate: payload.endCoordinate ?? null,
        routePolyline: payload.routePolyline ?? "",
        routePointCount: payload.routePointCount ?? 0,
        sampleCount: payload.sampleCount ?? 0,
        bounds: payload.bounds ?? null,
        activityDate: payload.startedAt.slice(0, 10),
        createdAt: row.createdAt,
        // Kept on the pending copy too, so a route that has not reached the
        // server yet still draws its recording gaps as gaps.
        metadata: payload.metadata ?? null,
        splits: (payload.splits ?? []).map((split) => {
            const splitSpeed =
                split.movingSeconds > 0 && split.distanceMeters > 0
                    ? split.distanceMeters / split.movingSeconds
                    : 0;

            return {
                ...split,
                averageSpeed: splitSpeed,
                paceSecondsPerKm:
                    splitSpeed > 0
                        ? Math.round(split.movingSeconds / (split.distanceMeters / 1000))
                        : null,
            };
        }),
    };
}

export async function getPendingActivities(userId: string): Promise<Activity[]> {
    const rows = await getUnsyncedActivityUploads(userId);

    return rows
        .map((row) => {
            try {
                return toPendingActivity(
                    row,
                    JSON.parse(row.payloadJson) as CreateActivityPayload
                );
            } catch {
                return null;
            }
        })
        .filter((activity): activity is Activity => activity !== null)
        .sort(
            (left, right) =>
                Date.parse(right.startedAt) - Date.parse(left.startedAt)
        );
}
