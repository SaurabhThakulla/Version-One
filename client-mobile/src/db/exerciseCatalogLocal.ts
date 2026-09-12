import type {
    WorkoutCatalogExercise,
    WorkoutCatalogTarget,
    WorkoutTrackingType,
} from "../api/workout";
import bundledCatalog from "../data/bundledCatalog.json";
import { getSQLiteDb, nowIso } from "./sqlite";

type SQLiteDb = Awaited<ReturnType<typeof getSQLiteDb>>;

/**
 * The exercise catalog, on the device.
 *
 * This is the offline source of truth for browsing: every workout screen reads
 * exercises from here rather than from the network, and the catalog request
 * exists only to keep these rows current. It is admin-managed reference data
 * shared by every account on the phone, so nothing here is keyed by user.
 *
 * Stored as rows rather than one JSON document because the screens ask five
 * different questions of it -- by id, by slug, by free text, by category, by
 * muscle -- and a blob can only answer any of them by being parsed in full.
 */

export const CATALOG_SCOPE = "exercise_catalog";

type CatalogRow = {
    id: string;
    slug: string;
    name: string;
    equipment: string;
    trackingType: string;
    description: string;
    instructionsJson: string;
    workoutGif: string | null;
    createdBy: string | null;
    targetsJson: string;
    createdAt: string;
    updatedAt: string;
};

export type CatalogSyncMeta = {
    version: string | null;
    syncedThrough: string | null;
    itemCount: number;
    lastSyncedAt: string | null;
};

/**
 * Lower-cased name plus equipment, stored alongside the display name.
 *
 * Search is a `LIKE` over this column: SQLite's `LIKE` is case-insensitive only
 * for ASCII, and the catalog carries names the user may type in any case, so
 * the comparison is done against a pre-folded copy rather than relying on it.
 */
const buildSearchName = (name: string, equipment: string) =>
    `${name} ${equipment}`.toLowerCase().trim();

/** The heaviest-weighted target: what the exercise is "for", for grouping. */
function findPrimaryTarget(targets: WorkoutCatalogTarget[]) {
    let primary: WorkoutCatalogTarget | null = null;
    for (const target of targets) {
        if (!primary || target.percentage > primary.percentage) {
            primary = target;
        }
    }
    return primary;
}

function parseTargets(targetsJson: string): WorkoutCatalogTarget[] {
    try {
        const parsed = JSON.parse(targetsJson) as unknown;
        return Array.isArray(parsed) ? (parsed as WorkoutCatalogTarget[]) : [];
    } catch {
        return [];
    }
}

function parseInstructions(instructionsJson: string): string[] {
    try {
        const parsed = JSON.parse(instructionsJson) as unknown;
        return Array.isArray(parsed) ? (parsed as string[]) : [];
    } catch {
        return [];
    }
}

function toExercise(row: CatalogRow): WorkoutCatalogExercise {
    return {
        id: row.id,
        name: row.name,
        slug: row.slug,
        equipment: row.equipment,
        trackingType: row.trackingType as WorkoutTrackingType,
        description: row.description,
        instructions: parseInstructions(row.instructionsJson),
        workoutGif: row.workoutGif,
        createdBy: row.createdBy,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        targets: parseTargets(row.targetsJson),
    };
}

/**
 * Writes exercises in, replacing any row with the same id.
 *
 * Used both by a full download and by an incremental one -- an upsert is the
 * correct operation for both, so there is no separate "apply delta" path to
 * keep in step with this one.
 */
async function upsertCatalogExercisesWithDb(
    db: SQLiteDb,
    exercises: WorkoutCatalogExercise[]
) {
    if (exercises.length === 0) {
        return;
    }

    await db.withTransactionAsync(async () => {
        for (const exercise of exercises) {
            const targets = exercise.targets ?? [];
            const primary = findPrimaryTarget(targets);

            await db.runAsync(
                `INSERT OR REPLACE INTO exercise_catalog_local (
                    id, slug, name, searchName, equipment, trackingType,
                    description, instructionsJson, workoutGif, createdBy,
                    primaryMuscleSlug, primaryMuscleName, targetsJson,
                    createdAt, updatedAt
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    exercise.id,
                    exercise.slug,
                    exercise.name,
                    buildSearchName(exercise.name, exercise.equipment ?? ""),
                    exercise.equipment ?? "",
                    exercise.trackingType ?? "strength",
                    exercise.description ?? "",
                    JSON.stringify(exercise.instructions ?? []),
                    exercise.workoutGif ?? null,
                    exercise.createdBy ?? null,
                    primary?.muscleGroup?.slug ?? null,
                    primary?.muscleGroup?.name ?? null,
                    JSON.stringify(targets),
                    exercise.createdAt,
                    exercise.updatedAt,
                ]
            );

            // Replaced wholesale rather than merged: a target removed upstream
            // has to disappear here too, and an upsert alone would leave it.
            await db.runAsync(
                "DELETE FROM exercise_muscle_targets_local WHERE exerciseId = ?",
                [exercise.id]
            );

            for (const target of targets) {
                await db.runAsync(
                    `INSERT OR REPLACE INTO exercise_muscle_targets_local (
                        exerciseId, muscleGroupId, muscleSlug, muscleName,
                        parentSlug, level, percentage
                    ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
                    [
                        exercise.id,
                        target.muscleGroupId,
                        target.muscleGroup?.slug ?? "",
                        target.muscleGroup?.name ?? "",
                        target.muscleGroup?.parentSlug ?? null,
                        target.muscleGroup?.level ?? "group",
                        target.percentage ?? 0,
                    ]
                );
            }
        }
    });
}

export async function upsertCatalogExercises(exercises: WorkoutCatalogExercise[]) {
    const db = await getSQLiteDb();
    await upsertCatalogExercisesWithDb(db, exercises);
}

/** Drops exercises the server no longer has. Ids come from a delta response. */
export async function deleteCatalogExercises(exerciseIds: string[]) {
    if (exerciseIds.length === 0) {
        return;
    }

    const db = await getSQLiteDb();
    const placeholders = exerciseIds.map(() => "?").join(", ");

    await db.withTransactionAsync(async () => {
        await db.runAsync(
            `DELETE FROM exercise_catalog_local WHERE id IN (${placeholders})`,
            exerciseIds
        );
        await db.runAsync(
            `DELETE FROM exercise_muscle_targets_local WHERE exerciseId IN (${placeholders})`,
            exerciseIds
        );
    });
}

/** Used when the server reports a change this client cannot reconcile. */
export async function clearCatalog() {
    const db = await getSQLiteDb();
    await db.withTransactionAsync(async () => {
        await db.runAsync("DELETE FROM exercise_catalog_local");
        await db.runAsync("DELETE FROM exercise_muscle_targets_local");
    });
}

/* -------------------- BUNDLED SEED LOGIC -------------------- */

let seedPromise: Promise<void> | null = null;

export async function ensureCatalogSeeded(): Promise<void> {
    if (!seedPromise) {
        seedPromise = (async () => {
            const db = await getSQLiteDb();
            const row = await db.getFirstAsync<{ total: number }>(
                "SELECT COUNT(*) AS total FROM exercise_catalog_local"
            );
            if (Number(row?.total ?? 0) > 0) {
                return;
            }

            const payload = bundledCatalog as unknown as {
                version: string | null;
                syncedThrough: string | null;
                itemCount: number;
                exercises: WorkoutCatalogExercise[];
            };

            if (!payload.exercises || payload.exercises.length === 0) {
                return;
            }

            await upsertCatalogExercisesWithDb(db, payload.exercises);
            await saveCatalogSyncMetaWithDb(db, {
                version: payload.version,
                syncedThrough: payload.syncedThrough,
                itemCount: payload.itemCount ?? payload.exercises.length,
            });
        })().catch((err) => {
            console.warn("Failed to seed catalog from bundle:", err);
            seedPromise = null;
        });
    }
    return seedPromise;
}

export async function seedCatalogFromBundleIfEmpty(): Promise<boolean> {
    await ensureCatalogSeeded();
    return true;
}

export async function getCatalogCount(): Promise<number> {
    await ensureCatalogSeeded();
    const db = await getSQLiteDb();
    const row = await db.getFirstAsync<{ total: number }>(
        "SELECT COUNT(*) AS total FROM exercise_catalog_local"
    );
    return row?.total ?? 0;
}

/* -------------------- READ ACCESSORS -------------------- */

export async function getAllExercises(): Promise<WorkoutCatalogExercise[]> {
    await ensureCatalogSeeded();
    const db = await getSQLiteDb();
    const rows = await db.getAllAsync<CatalogRow>(
        "SELECT * FROM exercise_catalog_local ORDER BY name ASC"
    );
    return rows.map(toExercise);
}

export async function getExerciseById(
    exerciseId: string
): Promise<WorkoutCatalogExercise | null> {
    await ensureCatalogSeeded();
    const db = await getSQLiteDb();
    const row = await db.getFirstAsync<CatalogRow>(
        "SELECT * FROM exercise_catalog_local WHERE id = ?",
        [exerciseId]
    );
    return row ? toExercise(row) : null;
}

export async function getExercisesByIds(
    exerciseIds: string[]
): Promise<WorkoutCatalogExercise[]> {
    if (exerciseIds.length === 0) {
        return [];
    }

    await ensureCatalogSeeded();
    const db = await getSQLiteDb();
    const placeholders = exerciseIds.map(() => "?").join(", ");
    const rows = await db.getAllAsync<CatalogRow>(
        `SELECT * FROM exercise_catalog_local WHERE id IN (${placeholders})`,
        exerciseIds
    );
    return rows.map(toExercise);
}

export async function getExerciseBySlug(
    slug: string
): Promise<WorkoutCatalogExercise | null> {
    await ensureCatalogSeeded();
    const db = await getSQLiteDb();
    const row = await db.getFirstAsync<CatalogRow>(
        "SELECT * FROM exercise_catalog_local WHERE slug = ?",
        [slug]
    );
    return row ? toExercise(row) : null;
}

/**
 * Free-text search over name and equipment.
 *
 * `%` and `_` in the query are escaped rather than passed through: a user
 * typing "%" would otherwise match the entire catalog, which reads as a search
 * that silently ignored what they asked for.
 */
export async function searchExercises(
    query: string,
    limit = 50
): Promise<WorkoutCatalogExercise[]> {
    await ensureCatalogSeeded();
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
        const db = await getSQLiteDb();
        const rows = await db.getAllAsync<CatalogRow>(
            "SELECT * FROM exercise_catalog_local ORDER BY name ASC LIMIT ?",
            [limit]
        );
        return rows.map(toExercise);
    }

    const escaped = trimmed.replace(/[\\%_]/g, (match) => `\\${match}`);
    const db = await getSQLiteDb();
    const rows = await db.getAllAsync<CatalogRow>(
        `SELECT * FROM exercise_catalog_local
         WHERE searchName LIKE ? ESCAPE '\\'
         ORDER BY
            CASE WHEN searchName LIKE ? ESCAPE '\\' THEN 0 ELSE 1 END,
            name ASC
         LIMIT ?`,
        [`%${escaped}%`, `${escaped}%`, limit]
    );
    return rows.map(toExercise);
}

/**
 * Exercises grouped by equipment.
 *
 * "Category" in the catalog is equipment -- Barbell, Dumbbells, Machine. There
 * is no separate category column upstream, and inventing one on the device
 * would be a second name for the same field.
 */
export async function getExercisesByCategory(
    category: string
): Promise<WorkoutCatalogExercise[]> {
    await ensureCatalogSeeded();
    const db = await getSQLiteDb();
    const rows = await db.getAllAsync<CatalogRow>(
        `SELECT * FROM exercise_catalog_local
         WHERE LOWER(equipment) = LOWER(?)
         ORDER BY name ASC`,
        [category.trim()]
    );
    return rows.map(toExercise);
}

export async function getCategories(): Promise<string[]> {
    await ensureCatalogSeeded();
    const db = await getSQLiteDb();
    const rows = await db.getAllAsync<{ equipment: string }>(
        `SELECT DISTINCT equipment FROM exercise_catalog_local
         WHERE equipment <> '' ORDER BY equipment ASC`
    );
    return rows.map((row) => row.equipment);
}

/**
 * Every exercise that works a muscle, heaviest contribution first.
 *
 * Matches on any target rather than only the primary one, so "Lats" finds the
 * rows that train lats as a secondary -- which is what a muscle filter is for.
 */
export async function getExercisesByMuscle(
    muscleSlug: string
): Promise<WorkoutCatalogExercise[]> {
    await ensureCatalogSeeded();
    const db = await getSQLiteDb();
    const rows = await db.getAllAsync<CatalogRow>(
        `SELECT catalog.* FROM exercise_catalog_local AS catalog
         INNER JOIN exercise_muscle_targets_local AS target
            ON target.exerciseId = catalog.id
         WHERE target.muscleSlug = ? OR target.parentSlug = ?
         GROUP BY catalog.id
         ORDER BY MAX(target.percentage) DESC, catalog.name ASC`,
        [muscleSlug, muscleSlug]
    );
    return rows.map(toExercise);
}

/* -------------------- SYNC BOOKKEEPING -------------------- */

export async function getCatalogSyncMeta(
    scope = CATALOG_SCOPE
): Promise<CatalogSyncMeta> {
    await ensureCatalogSeeded();
    const db = await getSQLiteDb();
    const row = await db.getFirstAsync<CatalogSyncMeta>(
        `SELECT version, syncedThrough, itemCount, lastSyncedAt
         FROM catalog_sync_meta WHERE scope = ?`,
        [scope]
    );

    return (
        row ?? {
            version: null,
            syncedThrough: null,
            itemCount: 0,
            lastSyncedAt: null,
        }
    );
}

async function saveCatalogSyncMetaWithDb(
    db: SQLiteDb,
    meta: { version: string | null; syncedThrough: string | null; itemCount: number },
    scope = CATALOG_SCOPE
) {
    await db.runAsync(
        `INSERT OR REPLACE INTO catalog_sync_meta (
            scope, version, syncedThrough, itemCount, lastSyncedAt
        ) VALUES (?, ?, ?, ?, ?)`,
        [scope, meta.version, meta.syncedThrough, meta.itemCount, nowIso()]
    );
}

export async function saveCatalogSyncMeta(
    meta: { version: string | null; syncedThrough: string | null; itemCount: number },
    scope = CATALOG_SCOPE
) {
    const db = await getSQLiteDb();
    await saveCatalogSyncMetaWithDb(db, meta, scope);
}
