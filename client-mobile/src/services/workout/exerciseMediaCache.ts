import { Directory, File, Paths } from "expo-file-system";

import { getSQLiteDb, nowIso } from "../../db/sqlite";

/**
 * Exercise demo GIFs, on the device.
 *
 * Cloudinary stays the source and the update path, but a Cloudinary URL is
 * unreachable in a tunnel, so the demo has to already be on disk by the time
 * the user needs it. This downloads them once and serves the local file
 * afterwards.
 *
 * Downloaded rather than bundled. The catalog is roughly two hundred exercises
 * and the admin upload path accepts GIFs up to 18 MB, so shipping them inside
 * the build would add a large multiple of the app's own size for demos most
 * users never open. Instead the exercises in a user's own splits are fetched up
 * front -- those are the ones they will open with no connection -- and anything
 * else is cached the first time it is viewed.
 */

const MEDIA_DIRECTORY_NAME = "aurax-exercise-media";

/**
 * How much disk the cache may hold before it starts evicting.
 *
 * Sized for a few hundred demos at typical delivered GIF weights, with room to
 * spare. The eviction is least-recently-used, so exceeding it costs a re-fetch
 * of something the user has not looked at, never of their current workout.
 */
const MAX_CACHE_BYTES = 220 * 1024 * 1024;

/** Downloads run a few at a time: a burst of two hundred would stall the tab. */
const DOWNLOAD_CONCURRENCY = 3;

export type ExerciseMediaRow = {
    exerciseId: string;
    remoteUrl: string;
    localUri: string;
    byteSize: number;
    lastAccessedAt: string;
    createdAt: string;
};

export type PrefetchSummary = {
    downloaded: number;
    skipped: number;
    failed: number;
};

/** In-flight downloads, so two screens asking at once share one request. */
const inFlight = new Map<string, Promise<string | null>>();

function getMediaDirectory() {
    const directory = new Directory(Paths.document, MEDIA_DIRECTORY_NAME);
    if (!directory.exists) {
        directory.create({ intermediates: true });
    }
    return directory;
}

/**
 * A stable filename for an exercise's demo.
 *
 * Derived from the exercise id rather than the URL so that re-uploading a demo
 * overwrites the old file instead of orphaning it. The extension is taken from
 * the URL only to keep the file recognisable to the image decoder.
 */
function buildFileName(exerciseId: string, remoteUrl: string) {
    const match = /\.([a-z0-9]{2,5})(?:\?|#|$)/i.exec(remoteUrl);
    const extension = match?.[1]?.toLowerCase() ?? "gif";
    return `${exerciseId}.${extension}`;
}

export async function getCachedMedia(
    exerciseId: string
): Promise<ExerciseMediaRow | null> {
    const db = await getSQLiteDb();
    const row = await db.getFirstAsync<ExerciseMediaRow>(
        "SELECT * FROM exercise_media_local WHERE exerciseId = ?",
        [exerciseId]
    );
    return row ?? null;
}

async function recordAccess(exerciseId: string) {
    const db = await getSQLiteDb();
    await db.runAsync(
        "UPDATE exercise_media_local SET lastAccessedAt = ? WHERE exerciseId = ?",
        [nowIso(), exerciseId]
    );
}

async function forgetMedia(exerciseId: string) {
    const db = await getSQLiteDb();
    await db.runAsync("DELETE FROM exercise_media_local WHERE exerciseId = ?", [
        exerciseId,
    ]);
}

/**
 * The local file for an exercise's demo, or null if it is not on disk.
 *
 * Verifies the file still exists rather than trusting the row: the OS can clear
 * app storage, and a URI pointing at a file that is gone renders as a broken
 * image, which is worse than falling back to the network.
 */
export async function resolveLocalMediaUri(
    exerciseId: string,
    remoteUrl?: string | null
): Promise<string | null> {
    const row = await getCachedMedia(exerciseId);
    if (!row) {
        return null;
    }

    // A demo replaced upstream leaves a stale file behind. Treating it as a
    // miss is what lets the new one be fetched instead of showing the old one
    // indefinitely.
    if (remoteUrl && row.remoteUrl !== remoteUrl) {
        return null;
    }

    try {
        if (!new File(row.localUri).exists) {
            await forgetMedia(exerciseId);
            return null;
        }
    } catch {
        await forgetMedia(exerciseId);
        return null;
    }

    void recordAccess(exerciseId).catch(() => undefined);
    return row.localUri;
}

/**
 * Puts an exercise's demo on disk, returning its local URI.
 *
 * Returns null rather than throwing when the download fails: a missing demo is
 * a degraded screen, not a broken one, and every caller's fallback is the
 * remote URL.
 */
export async function cacheExerciseMedia(
    exerciseId: string,
    remoteUrl: string
): Promise<string | null> {
    const existing = await resolveLocalMediaUri(exerciseId, remoteUrl);
    if (existing) {
        return existing;
    }

    const pending = inFlight.get(exerciseId);
    if (pending) {
        return pending;
    }

    const download = (async () => {
        try {
            const directory = getMediaDirectory();
            const fileName = buildFileName(exerciseId, remoteUrl);

            // A previous attempt may have left a partial file, and the download
            // will not overwrite one that is already there.
            const target = new File(directory, fileName);
            if (target.exists) {
                target.delete();
            }

            const downloaded = await File.downloadFileAsync(remoteUrl, target);
            const byteSize = downloaded.size ?? 0;
            const createdAt = nowIso();

            const db = await getSQLiteDb();
            await db.runAsync(
                `INSERT OR REPLACE INTO exercise_media_local (
                    exerciseId, remoteUrl, localUri, byteSize, lastAccessedAt, createdAt
                ) VALUES (?, ?, ?, ?, ?, ?)`,
                [exerciseId, remoteUrl, downloaded.uri, byteSize, createdAt, createdAt]
            );

            return downloaded.uri;
        } catch {
            return null;
        } finally {
            inFlight.delete(exerciseId);
        }
    })();

    inFlight.set(exerciseId, download);
    return download;
}

/**
 * Downloads the demos for a set of exercises, newest-needed first.
 *
 * Called with the user's own split exercises after a successful catalog sync.
 * Anything already cached is skipped, so a second run over the same list costs
 * one query and no bytes.
 */
export async function prefetchExerciseMedia(
    exercises: Array<{ id: string; workoutGif: string | null }>,
    options: { signal?: { cancelled: boolean } } = {}
): Promise<PrefetchSummary> {
    const summary: PrefetchSummary = { downloaded: 0, skipped: 0, failed: 0 };
    const queue = exercises.filter(
        (exercise): exercise is { id: string; workoutGif: string } =>
            Boolean(exercise.workoutGif)
    );

    let cursor = 0;

    const worker = async () => {
        while (cursor < queue.length) {
            if (options.signal?.cancelled) {
                return;
            }

            const exercise = queue[cursor];
            cursor += 1;
            if (!exercise) {
                return;
            }

            const cached = await resolveLocalMediaUri(exercise.id, exercise.workoutGif);
            if (cached) {
                summary.skipped += 1;
                continue;
            }

            const uri = await cacheExerciseMedia(exercise.id, exercise.workoutGif);
            if (uri) {
                summary.downloaded += 1;
            } else {
                summary.failed += 1;
            }
        }
    };

    await Promise.all(
        Array.from({ length: Math.min(DOWNLOAD_CONCURRENCY, queue.length) }, worker)
    );

    if (summary.downloaded > 0) {
        await evictOverBudget();
    }

    return summary;
}

/**
 * Drops least-recently-used demos until the cache is back inside its budget.
 *
 * Deliberately not called on every write: eviction reads the whole table, and
 * doing that per download would make a prefetch quadratic in the number of
 * exercises.
 */
export async function evictOverBudget(maxBytes = MAX_CACHE_BYTES) {
    const db = await getSQLiteDb();
    const totals = await db.getFirstAsync<{ total: number }>(
        "SELECT COALESCE(SUM(byteSize), 0) AS total FROM exercise_media_local"
    );

    let total = totals?.total ?? 0;
    if (total <= maxBytes) {
        return;
    }

    const rows = await db.getAllAsync<ExerciseMediaRow>(
        "SELECT * FROM exercise_media_local ORDER BY lastAccessedAt ASC"
    );

    for (const row of rows) {
        if (total <= maxBytes) {
            return;
        }

        try {
            const file = new File(row.localUri);
            if (file.exists) {
                file.delete();
            }
        } catch {
            // A file that cannot be deleted still has its row removed: leaving
            // it would keep the cache permanently over budget.
        }

        await forgetMedia(row.exerciseId);
        total -= row.byteSize;
    }
}

/** Total bytes held, for the offline settings section. */
export async function getMediaCacheSize() {
    const db = await getSQLiteDb();
    const row = await db.getFirstAsync<{ total: number; count: number }>(
        "SELECT COALESCE(SUM(byteSize), 0) AS total, COUNT(*) AS count FROM exercise_media_local"
    );
    return { bytes: row?.total ?? 0, count: row?.count ?? 0 };
}

export async function clearExerciseMediaCache() {
    const db = await getSQLiteDb();
    const rows = await db.getAllAsync<ExerciseMediaRow>(
        "SELECT * FROM exercise_media_local"
    );

    for (const row of rows) {
        try {
            const file = new File(row.localUri);
            if (file.exists) {
                file.delete();
            }
        } catch {
            // Best effort -- the row goes either way.
        }
    }

    await db.runAsync("DELETE FROM exercise_media_local");
}
