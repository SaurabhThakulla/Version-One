import {
    getWorkoutCatalog,
    getWorkoutCatalogVersion,
    getWorkoutSplits,
    type WorkoutCatalogExercise,
} from "../../api/workout";
import {
    clearCatalog,
    getAllExercises,
    getCatalogCount,
    getCatalogSyncMeta,
    getExercisesByIds,
    saveCatalogSyncMeta,
    upsertCatalogExercises,
} from "../../db/exerciseCatalogLocal";
import {
    getSplitCatalogExerciseIds,
    saveWorkoutSplitsLocal,
} from "../../db/workoutSplitsLocal";
import { countPendingPlanEdits, getPlanRevision } from "../../db/workoutPlanEdits";
import { prefetchExerciseMedia } from "./exerciseMediaCache";

/**
 * Getting the device ready to work without a connection.
 *
 * Runs after login and whenever the app comes back online. Three steps, in the
 * order they matter: refresh the exercise catalog, refresh the user's own
 * plans, then pull down the demo GIFs for the exercises those plans use.
 *
 * The order is deliberate. The catalog is what makes browsing work offline, the
 * plans are what make starting a workout work offline, and the media is the
 * expensive part -- so it goes last, and it goes after the plans because the
 * plans are what say which demos are worth the bytes.
 */

export type CatalogSyncResult = {
    /** "full" downloaded everything, "incremental" only what changed. */
    mode: "full" | "incremental" | "skipped";
    exercisesWritten: number;
    version: string | null;
};

export type PrepareOfflineResult = {
    catalog: CatalogSyncResult;
    splitsCached: number;
    media: { downloaded: number; skipped: number; failed: number };
};

/** Guards against two triggers (reconnect and app resume) racing each other. */
let inFlight: Promise<PrepareOfflineResult> | null = null;

/**
 * Brings the local catalog up to the server's version.
 *
 * Asks for the fingerprint first. When it matches what the device already
 * recorded, nothing is downloaded at all -- which is the common case and the
 * whole reason the version endpoint exists.
 */
export async function syncExerciseCatalog(token: string): Promise<CatalogSyncResult> {
    const local = await getCatalogSyncMeta();
    const localCount = await getCatalogCount();

    const remote = await getWorkoutCatalogVersion(token);

    if (
        local.version &&
        local.version === remote.version &&
        localCount === remote.itemCount
    ) {
        return { mode: "skipped", exercisesWritten: 0, version: local.version };
    }

    // An incremental fetch can report an edit but never a deletion: a row the
    // server dropped simply stops appearing, which is indistinguishable from
    // one that did not change. Holding more rows than the server does is the
    // signal that something was removed, and the only sound answer is to
    // rebuild from scratch.
    const hasDeletions = localCount > remote.itemCount;
    const canIncrement = Boolean(local.syncedThrough) && localCount > 0 && !hasDeletions;

    const response = await getWorkoutCatalog(
        token,
        canIncrement ? { since: local.syncedThrough } : {}
    );

    if (!canIncrement) {
        // Cleared inside the same pass that writes the replacement, so a
        // catalog is never left empty by a download that failed afterwards --
        // the write follows immediately and a throw skips the meta update.
        await clearCatalog();
    }

    await upsertCatalogExercises(response.exercises);
    await saveCatalogSyncMeta({
        version: response.version ?? remote.version,
        syncedThrough: response.syncedThrough ?? remote.updatedAt,
        itemCount: response.itemCount ?? remote.itemCount,
    });

    return {
        mode: canIncrement ? "incremental" : "full",
        exercisesWritten: response.exercises.length,
        version: response.version ?? remote.version,
    };
}

/**
 * Replaces the plans on the device with the server's, and returns how many.
 *
 * Skipped while the device holds plan edits the server has not seen, and dropped
 * if one was made while the request was out: this is a whole-list replace, so it
 * would overwrite the newer local copy and lose whatever was added or changed.
 */
export async function downloadWorkoutSplits(token: string, userId: string) {
    const revision = getPlanRevision();
    if ((await countPendingPlanEdits(userId)) > 0) {
        return 0;
    }

    const response = await getWorkoutSplits(token);
    if (getPlanRevision() !== revision) {
        return 0;
    }

    await saveWorkoutSplitsLocal(userId, response.splits);
    return response.splits.length;
}

/**
 * The exercises whose demos are worth having on disk.
 *
 * The user's own splits first -- those are the workouts they will actually
 * start in a gym with no signal. Everything else in the catalog is cached the
 * first time it is opened, by the demo hook, rather than downloaded up front.
 */
async function selectMediaTargets(
    userId: string
): Promise<WorkoutCatalogExercise[]> {
    const catalogIds = await getSplitCatalogExerciseIds(userId);
    if (catalogIds.length === 0) {
        return [];
    }

    return getExercisesByIds(catalogIds);
}

/**
 * One full offline-readiness pass.
 *
 * Every step is allowed to fail on its own. A catalog refresh that cannot reach
 * the server must not stop the splits from being cached, and neither of them
 * should be undone by a GIF that would not download -- the device keeps
 * whatever it already had in each case.
 */
export async function prepareOfflineWorkoutData(
    token: string,
    userId: string
): Promise<PrepareOfflineResult> {
    if (inFlight) {
        return inFlight;
    }

    const run = (async (): Promise<PrepareOfflineResult> => {
        let catalog: CatalogSyncResult = {
            mode: "skipped",
            exercisesWritten: 0,
            version: null,
        };
        let splitsCached = 0;
        let media = { downloaded: 0, skipped: 0, failed: 0 };

        try {
            catalog = await syncExerciseCatalog(token);
        } catch (error) {
            console.warn("Exercise catalog sync failed:", error);
        }

        try {
            splitsCached = await downloadWorkoutSplits(token, userId);
        } catch (error) {
            console.warn("Workout splits cache refresh failed:", error);
        }

        try {
            const targets = await selectMediaTargets(userId);
            media = await prefetchExerciseMedia(targets);
        } catch (error) {
            console.warn("Exercise media prefetch failed:", error);
        }

        return { catalog, splitsCached, media };
    })();

    inFlight = run;

    try {
        return await run;
    } finally {
        inFlight = null;
    }
}

/**
 * How ready the device is to run a workout with no connection.
 *
 * Read by the settings section, so the claim it makes is one the user can
 * check: it counts what is actually on disk rather than whether a sync ran.
 */
export async function getOfflineReadiness(userId: string) {
    const [exercises, splitCatalogIds] = await Promise.all([
        getAllExercises(),
        getSplitCatalogExerciseIds(userId),
    ]);

    return {
        catalogCount: exercises.length,
        splitExerciseCount: splitCatalogIds.length,
    };
}
