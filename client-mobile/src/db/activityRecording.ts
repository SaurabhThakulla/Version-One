import { createLocalId, getSQLiteDb, nowIso } from "./sqlite";
import type { ActivityType, RouteSample } from "../services/activity/activityMath";
import type { RecordingTotals, RejectionReason } from "../services/activity/gpsFilter";

/**
 * Local persistence for an activity that is currently being recorded.
 *
 * SQLite rather than memory or AsyncStorage because a run has to survive the
 * app being backgrounded for an hour and killed by the OS: the samples are
 * appended as they arrive, and the recording is rebuilt from them on relaunch.
 * AsyncStorage would mean rewriting the whole route on every fix.
 */

export type RecordingStatus = "recording" | "paused";

export type StoredRecording = {
    recordingId: string;
    userId: string;
    type: ActivityType;
    status: RecordingStatus;
    startedAt: string;
    pausedAtMs: number | null;
    pausedTotalMs: number;
    distanceMeters: number;
    movingSeconds: number;
    maxSpeed: number;
    rejected: Record<RejectionReason, number>;
    gapCount: number;
    backgroundTracking: boolean;
};

export type StoredSample = RouteSample & {
    seq: number;
    segment: number;
};

type RecordingRow = {
    recordingId: string;
    userId: string;
    type: string;
    status: string;
    startedAt: string;
    pausedAtMs: number | null;
    pausedTotalMs: number;
    distanceMeters: number;
    movingSeconds: number;
    maxSpeed: number;
    rejectedJson: string;
    gapCount: number;
    backgroundTracking: number;
};

type SampleRow = {
    seq: number;
    latitude: number;
    longitude: number;
    timestampMs: number;
    accuracy: number | null;
    altitude: number | null;
    speed: number | null;
    segment: number;
};

const EMPTY_REJECTIONS: Record<RejectionReason, number> = {
    invalid_coordinate: 0,
    null_island: 0,
    poor_accuracy: 0,
    stale_timestamp: 0,
    implausible_speed: 0,
};

function parseRejections(raw: string): Record<RejectionReason, number> {
    try {
        const parsed = JSON.parse(raw) as Partial<Record<RejectionReason, number>>;
        return { ...EMPTY_REJECTIONS, ...parsed };
    } catch {
        return { ...EMPTY_REJECTIONS };
    }
}

function toStoredRecording(row: RecordingRow): StoredRecording {
    return {
        recordingId: row.recordingId,
        userId: row.userId,
        type: row.type === "ride" ? "ride" : "run",
        status: row.status === "paused" ? "paused" : "recording",
        startedAt: row.startedAt,
        pausedAtMs: row.pausedAtMs,
        pausedTotalMs: row.pausedTotalMs,
        distanceMeters: row.distanceMeters,
        movingSeconds: row.movingSeconds,
        maxSpeed: row.maxSpeed,
        rejected: parseRejections(row.rejectedJson),
        gapCount: row.gapCount,
        backgroundTracking: row.backgroundTracking === 1,
    };
}

export async function createRecording(input: {
    userId: string;
    type: ActivityType;
    startedAt: string;
    backgroundTracking: boolean;
}): Promise<StoredRecording> {
    const db = await getSQLiteDb();
    const recordingId = createLocalId("activity");
    const timestamp = nowIso();

    // One activity at a time. A stale row from a crashed session that the user
    // chose not to resume would otherwise be picked up as "in progress" forever.
    await db.runAsync("DELETE FROM activity_recordings WHERE userId = ?", [
        input.userId,
    ]);
    await db.runAsync(
        `DELETE FROM activity_samples
         WHERE recordingId NOT IN (SELECT recordingId FROM activity_recordings)`
    );

    await db.runAsync(
        `INSERT INTO activity_recordings (
            recordingId, userId, type, status, startedAt,
            pausedAtMs, pausedTotalMs, distanceMeters, movingSeconds, maxSpeed,
            rejectedJson, gapCount, backgroundTracking, createdAt, updatedAt
        ) VALUES (?, ?, ?, 'recording', ?, NULL, 0, 0, 0, 0, ?, 0, ?, ?, ?)`,
        [
            recordingId,
            input.userId,
            input.type,
            input.startedAt,
            JSON.stringify(EMPTY_REJECTIONS),
            input.backgroundTracking ? 1 : 0,
            timestamp,
            timestamp,
        ]
    );

    return {
        recordingId,
        userId: input.userId,
        type: input.type,
        status: "recording",
        startedAt: input.startedAt,
        pausedAtMs: null,
        pausedTotalMs: 0,
        distanceMeters: 0,
        movingSeconds: 0,
        maxSpeed: 0,
        rejected: { ...EMPTY_REJECTIONS },
        gapCount: 0,
        backgroundTracking: input.backgroundTracking,
    };
}

export async function getActiveRecording(
    userId: string
): Promise<StoredRecording | null> {
    const db = await getSQLiteDb();
    const row = await db.getFirstAsync<RecordingRow>(
        "SELECT * FROM activity_recordings WHERE userId = ? LIMIT 1",
        [userId]
    );

    return row ? toStoredRecording(row) : null;
}

/** Any in-progress recording, regardless of user. The background task has no
 *  session context of its own, so it looks the recording up this way. */
export async function getAnyActiveRecording(): Promise<StoredRecording | null> {
    const db = await getSQLiteDb();
    const row = await db.getFirstAsync<RecordingRow>(
        "SELECT * FROM activity_recordings ORDER BY createdAt DESC LIMIT 1"
    );

    return row ? toStoredRecording(row) : null;
}

/**
 * Appends a batch of accepted fixes and updates the running totals in one
 * transaction, so a crash mid-write cannot leave samples that the totals do not
 * account for.
 */
export async function appendSamples(
    recordingId: string,
    samples: readonly StoredSample[],
    totals: RecordingTotals
): Promise<void> {
    if (samples.length === 0) {
        await updateTotals(recordingId, totals);
        return;
    }

    const db = await getSQLiteDb();

    await db.withTransactionAsync(async () => {
        for (const sample of samples) {
            await db.runAsync(
                `INSERT OR REPLACE INTO activity_samples (
                    recordingId, seq, latitude, longitude, timestampMs,
                    accuracy, altitude, speed, segment
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    recordingId,
                    sample.seq,
                    sample.latitude,
                    sample.longitude,
                    sample.timestamp,
                    sample.accuracy,
                    sample.altitude,
                    sample.speed,
                    sample.segment,
                ]
            );
        }

        await db.runAsync(
            `UPDATE activity_recordings
             SET distanceMeters = ?, movingSeconds = ?, maxSpeed = ?,
                 rejectedJson = ?, gapCount = ?, updatedAt = ?
             WHERE recordingId = ?`,
            [
                totals.distanceMeters,
                totals.movingSeconds,
                totals.maxSpeed,
                JSON.stringify(totals.rejected),
                totals.gaps,
                nowIso(),
                recordingId,
            ]
        );
    });
}

export async function updateTotals(
    recordingId: string,
    totals: RecordingTotals
): Promise<void> {
    const db = await getSQLiteDb();
    await db.runAsync(
        `UPDATE activity_recordings
         SET distanceMeters = ?, movingSeconds = ?, maxSpeed = ?,
             rejectedJson = ?, gapCount = ?, updatedAt = ?
         WHERE recordingId = ?`,
        [
            totals.distanceMeters,
            totals.movingSeconds,
            totals.maxSpeed,
            JSON.stringify(totals.rejected),
            totals.gaps,
            nowIso(),
            recordingId,
        ]
    );
}

export async function setRecordingStatus(
    recordingId: string,
    status: RecordingStatus,
    pausedAtMs: number | null,
    pausedTotalMs: number
): Promise<void> {
    const db = await getSQLiteDb();
    await db.runAsync(
        `UPDATE activity_recordings
         SET status = ?, pausedAtMs = ?, pausedTotalMs = ?, updatedAt = ?
         WHERE recordingId = ?`,
        [status, pausedAtMs, pausedTotalMs, nowIso(), recordingId]
    );
}

export async function setBackgroundTracking(
    recordingId: string,
    enabled: boolean
): Promise<void> {
    const db = await getSQLiteDb();
    await db.runAsync(
        "UPDATE activity_recordings SET backgroundTracking = ?, updatedAt = ? WHERE recordingId = ?",
        [enabled ? 1 : 0, nowIso(), recordingId]
    );
}

export async function getSamples(recordingId: string): Promise<StoredSample[]> {
    const db = await getSQLiteDb();
    const rows = await db.getAllAsync<SampleRow>(
        "SELECT seq, latitude, longitude, timestampMs, accuracy, altitude, speed, segment FROM activity_samples WHERE recordingId = ? ORDER BY seq ASC",
        [recordingId]
    );

    return rows.map((row) => ({
        seq: row.seq,
        latitude: row.latitude,
        longitude: row.longitude,
        timestamp: row.timestampMs,
        accuracy: row.accuracy,
        altitude: row.altitude,
        speed: row.speed,
        segment: row.segment,
    }));
}

export async function getSampleCount(recordingId: string): Promise<number> {
    const db = await getSQLiteDb();
    const row = await db.getFirstAsync<{ total: number }>(
        "SELECT COUNT(*) AS total FROM activity_samples WHERE recordingId = ?",
        [recordingId]
    );

    return row?.total ?? 0;
}

export async function getLastSequence(recordingId: string): Promise<number> {
    const db = await getSQLiteDb();
    const row = await db.getFirstAsync<{ lastSeq: number | null }>(
        "SELECT MAX(seq) AS lastSeq FROM activity_samples WHERE recordingId = ?",
        [recordingId]
    );

    return row?.lastSeq ?? -1;
}

export async function deleteRecording(recordingId: string): Promise<void> {
    const db = await getSQLiteDb();
    await db.withTransactionAsync(async () => {
        await db.runAsync("DELETE FROM activity_samples WHERE recordingId = ?", [
            recordingId,
        ]);
        await db.runAsync("DELETE FROM activity_recordings WHERE recordingId = ?", [
            recordingId,
        ]);
    });
}
