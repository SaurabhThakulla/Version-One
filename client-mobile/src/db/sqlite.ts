import * as SQLite from "expo-sqlite";

const DATABASE_NAME = "aurax-offline.db";

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

export type SyncQueueType = "food_log" | "workout_completion" | "gps_activity";

export const nowIso = () => new Date().toISOString();

export const createLocalId = (prefix: string) =>
    `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

export const createClientMutationId = (prefix: string) =>
    `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;

async function initializeDatabase(db: SQLite.SQLiteDatabase) {
    await db.execAsync(`
        PRAGMA journal_mode = WAL;

        CREATE TABLE IF NOT EXISTS sync_queue (
            id TEXT PRIMARY KEY NOT NULL,
            type TEXT NOT NULL,
            payloadJson TEXT NOT NULL,
            clientMutationId TEXT NOT NULL UNIQUE,
            synced INTEGER NOT NULL DEFAULT 0,
            createdAt TEXT NOT NULL,
            updatedAt TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS local_food_cache (
            localFoodId TEXT PRIMARY KEY NOT NULL,
            serverFoodId TEXT,
            userId TEXT NOT NULL,
            name TEXT NOT NULL,
            brandname TEXT,
            servingUnit TEXT NOT NULL,
            servingSize REAL NOT NULL,
            nutrientsSnapshot TEXT NOT NULL,
            lastUsedAt TEXT NOT NULL,
            createdAt TEXT NOT NULL,
            updatedAt TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS food_logs_local (
            localLogId TEXT PRIMARY KEY NOT NULL,
            serverLogId TEXT,
            userId TEXT NOT NULL,
            foodId TEXT,
            localFoodId TEXT,
            servingOptionId TEXT,
            mealType TEXT NOT NULL,
            diaryDate TEXT NOT NULL,
            quantity REAL NOT NULL,
            unit TEXT NOT NULL,
            calculatedGrams REAL,
            calories REAL NOT NULL,
            protein REAL NOT NULL,
            carbs REAL NOT NULL,
            fat REAL NOT NULL,
            nutrientsSnapshot TEXT NOT NULL,
            synced INTEGER NOT NULL DEFAULT 0,
            clientMutationId TEXT NOT NULL UNIQUE,
            createdAt TEXT NOT NULL,
            updatedAt TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS workout_completions_local (
            clientMutationId TEXT PRIMARY KEY NOT NULL,
            userId TEXT NOT NULL,
            splitId TEXT NOT NULL,
            serverSessionId TEXT,
            payloadJson TEXT NOT NULL,
            synced INTEGER NOT NULL DEFAULT 0,
            attemptCount INTEGER NOT NULL DEFAULT 0,
            lastAttemptAt TEXT,
            nextAttemptAt TEXT,
            lastError TEXT,
            createdAt TEXT NOT NULL,
            updatedAt TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS food_diary_logged_month_cache (
            userId TEXT NOT NULL,
            monthKey TEXT NOT NULL,
            datesJson TEXT NOT NULL,
            isComplete INTEGER NOT NULL DEFAULT 0,
            fetchedAt TEXT,
            updatedAt TEXT NOT NULL,
            PRIMARY KEY (userId, monthKey)
        );

        CREATE TABLE IF NOT EXISTS logged_dates_month_cache (
            userId TEXT NOT NULL,
            scopeKey TEXT NOT NULL,
            monthKey TEXT NOT NULL,
            datesJson TEXT NOT NULL,
            isComplete INTEGER NOT NULL DEFAULT 0,
            fetchedAt TEXT,
            updatedAt TEXT NOT NULL,
            PRIMARY KEY (userId, scopeKey, monthKey)
        );

        -- A run or ride in progress. At most one row is ever 'recording' or
        -- 'paused'; finishing deletes the row once the activity has been handed
        -- to the upload queue. Kept in SQLite rather than in memory so an
        -- activity survives the app being killed mid-run.
        CREATE TABLE IF NOT EXISTS activity_recordings (
            recordingId TEXT PRIMARY KEY NOT NULL,
            userId TEXT NOT NULL,
            type TEXT NOT NULL,
            status TEXT NOT NULL,
            startedAt TEXT NOT NULL,
            pausedAtMs INTEGER,
            pausedTotalMs INTEGER NOT NULL DEFAULT 0,
            distanceMeters REAL NOT NULL DEFAULT 0,
            movingSeconds REAL NOT NULL DEFAULT 0,
            maxSpeed REAL NOT NULL DEFAULT 0,
            rejectedJson TEXT NOT NULL DEFAULT '{}',
            gapCount INTEGER NOT NULL DEFAULT 0,
            backgroundTracking INTEGER NOT NULL DEFAULT 0,
            createdAt TEXT NOT NULL,
            updatedAt TEXT NOT NULL
        );

        -- Accepted GPS fixes, appended in batches rather than one write per
        -- update: at one fix a second a long ride is thousands of writes, and
        -- doing them individually is both slow and a measurable battery cost.
        CREATE TABLE IF NOT EXISTS activity_samples (
            recordingId TEXT NOT NULL,
            seq INTEGER NOT NULL,
            latitude REAL NOT NULL,
            longitude REAL NOT NULL,
            timestampMs INTEGER NOT NULL,
            accuracy REAL,
            altitude REAL,
            speed REAL,
            segment INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (recordingId, seq)
        );

        -- A finished run or ride waiting to reach the server. Separate from
        -- activity_recordings: once an activity is complete it is immutable and
        -- its samples have already been reduced to a polyline, so there is
        -- nothing left to append to.
        CREATE TABLE IF NOT EXISTS activity_uploads_local (
            clientMutationId TEXT PRIMARY KEY NOT NULL,
            userId TEXT NOT NULL,
            serverActivityId TEXT,
            payloadJson TEXT NOT NULL,
            synced INTEGER NOT NULL DEFAULT 0,
            createdAt TEXT NOT NULL,
            updatedAt TEXT NOT NULL
        );

        -- The exercise catalog as the device sees it. Admin-managed reference
        -- data, so it is shared by every account on the phone rather than
        -- stored per user. Kept as rows instead of one JSON blob because the
        -- workout screens look exercises up by id, by slug, by muscle and by
        -- free text -- every one of which was a full parse of the whole
        -- catalog before, on every navigation.
        CREATE TABLE IF NOT EXISTS exercise_catalog_local (
            id TEXT PRIMARY KEY NOT NULL,
            slug TEXT NOT NULL,
            name TEXT NOT NULL,
            searchName TEXT NOT NULL,
            equipment TEXT NOT NULL DEFAULT '',
            trackingType TEXT NOT NULL DEFAULT 'strength',
            description TEXT NOT NULL DEFAULT '',
            instructionsJson TEXT NOT NULL DEFAULT '[]',
            workoutGif TEXT,
            createdBy TEXT,
            primaryMuscleSlug TEXT,
            primaryMuscleName TEXT,
            targetsJson TEXT NOT NULL DEFAULT '[]',
            createdAt TEXT NOT NULL,
            updatedAt TEXT NOT NULL
        );

        -- Flattened muscle targets. Duplicated from targetsJson on purpose:
        -- the JSON is what the screens render, this is what "every exercise
        -- for lats" can be answered from without reading all 200 rows.
        CREATE TABLE IF NOT EXISTS exercise_muscle_targets_local (
            exerciseId TEXT NOT NULL,
            muscleGroupId TEXT NOT NULL,
            muscleSlug TEXT NOT NULL,
            muscleName TEXT NOT NULL,
            parentSlug TEXT,
            level TEXT NOT NULL DEFAULT 'group',
            percentage INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (exerciseId, muscleGroupId)
        );

        -- One row per catalog-ish thing the device tracks a version for, so a
        -- refresh can ask the server "has anything changed" instead of
        -- downloading the whole catalog on a timer.
        CREATE TABLE IF NOT EXISTS catalog_sync_meta (
            scope TEXT PRIMARY KEY NOT NULL,
            version TEXT,
            syncedThrough TEXT,
            itemCount INTEGER NOT NULL DEFAULT 0,
            lastSyncedAt TEXT
        );

        -- A demo GIF that has been pulled down to the device. localUri is a
        -- file:// path under the app's document directory; the row exists only
        -- once the download has finished, so its presence is the proof that
        -- the file is there to play offline.
        CREATE TABLE IF NOT EXISTS exercise_media_local (
            exerciseId TEXT PRIMARY KEY NOT NULL,
            remoteUrl TEXT NOT NULL,
            localUri TEXT NOT NULL,
            byteSize INTEGER NOT NULL DEFAULT 0,
            lastAccessedAt TEXT NOT NULL,
            createdAt TEXT NOT NULL
        );

        -- A user's splits, and the exercises and sets that make them up. This
        -- is what makes an assigned workout startable with no connection: the
        -- plan is read from here, not from the network.
        CREATE TABLE IF NOT EXISTS workout_splits_local (
            id TEXT NOT NULL,
            userId TEXT NOT NULL,
            title TEXT NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            orderIndex INTEGER NOT NULL DEFAULT 0,
            updatedAt TEXT NOT NULL,
            PRIMARY KEY (userId, id)
        );

        CREATE TABLE IF NOT EXISTS workout_split_exercises_local (
            id TEXT NOT NULL,
            userId TEXT NOT NULL,
            splitId TEXT NOT NULL,
            exerciseCatalogId TEXT,
            trackingType TEXT NOT NULL DEFAULT 'strength',
            title TEXT NOT NULL,
            targetMuscle TEXT NOT NULL DEFAULT '',
            orderIndex INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (userId, id)
        );

        CREATE TABLE IF NOT EXISTS workout_split_sets_local (
            id TEXT NOT NULL,
            userId TEXT NOT NULL,
            splitId TEXT NOT NULL,
            exerciseId TEXT NOT NULL,
            setNumber INTEGER NOT NULL DEFAULT 1,
            reps INTEGER NOT NULL DEFAULT 0,
            weight REAL NOT NULL DEFAULT 0,
            distanceKm REAL NOT NULL DEFAULT 0,
            durationMinutes INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (userId, id)
        );

        -- Plan edits made on the device, waiting to be replayed against the
        -- server. Editing a plan is local work: the row above is written
        -- immediately and this is the record of what the server still has to be
        -- told. Ordered by seq and replayed in that order, because a set
        -- cannot be created before the exercise it belongs to.
        CREATE TABLE IF NOT EXISTS workout_plan_edits_local (
            seq INTEGER PRIMARY KEY AUTOINCREMENT,
            userId TEXT NOT NULL,
            kind TEXT NOT NULL,
            -- The device-issued id this edit created, if it created one. Once
            -- the server answers with a real id, every reference to this is
            -- rewritten -- in the plan tables and in the edits still queued.
            localId TEXT,
            -- The row being changed, and the row it hangs off.
            targetId TEXT,
            parentId TEXT,
            payloadJson TEXT NOT NULL,
            attemptCount INTEGER NOT NULL DEFAULT 0,
            nextAttemptAt TEXT,
            lastError TEXT,
            createdAt TEXT NOT NULL,
            updatedAt TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS workout_plan_edits_user_seq_idx
            ON workout_plan_edits_local (userId, seq);
        CREATE INDEX IF NOT EXISTS sync_queue_synced_created_idx
            ON sync_queue (synced, createdAt);
        CREATE INDEX IF NOT EXISTS activity_uploads_user_synced_idx
            ON activity_uploads_local (userId, synced, createdAt);
        CREATE INDEX IF NOT EXISTS activity_recordings_user_status_idx
            ON activity_recordings (userId, status);
        CREATE INDEX IF NOT EXISTS activity_samples_recording_seq_idx
            ON activity_samples (recordingId, seq);
        CREATE INDEX IF NOT EXISTS local_food_cache_user_name_idx
            ON local_food_cache (userId, name);
        CREATE UNIQUE INDEX IF NOT EXISTS local_food_cache_user_server_idx
            ON local_food_cache (userId, serverFoodId)
            WHERE serverFoodId IS NOT NULL;
        CREATE INDEX IF NOT EXISTS food_logs_user_date_synced_idx
            ON food_logs_local (userId, diaryDate, synced, createdAt);
        CREATE INDEX IF NOT EXISTS workout_completions_user_synced_idx
            ON workout_completions_local (userId, synced, createdAt);
        CREATE INDEX IF NOT EXISTS food_diary_logged_month_user_idx
            ON food_diary_logged_month_cache (userId, monthKey);
        CREATE INDEX IF NOT EXISTS logged_dates_month_user_scope_idx
            ON logged_dates_month_cache (userId, scopeKey, monthKey);
        CREATE UNIQUE INDEX IF NOT EXISTS exercise_catalog_local_slug_idx
            ON exercise_catalog_local (slug);
        CREATE INDEX IF NOT EXISTS exercise_catalog_local_search_idx
            ON exercise_catalog_local (searchName);
        CREATE INDEX IF NOT EXISTS exercise_catalog_local_muscle_idx
            ON exercise_catalog_local (primaryMuscleSlug);
        CREATE INDEX IF NOT EXISTS exercise_catalog_local_updated_idx
            ON exercise_catalog_local (updatedAt);
        CREATE INDEX IF NOT EXISTS exercise_targets_local_muscle_idx
            ON exercise_muscle_targets_local (muscleSlug, percentage);
        CREATE INDEX IF NOT EXISTS exercise_media_local_accessed_idx
            ON exercise_media_local (lastAccessedAt);
        CREATE INDEX IF NOT EXISTS workout_split_exercises_local_split_idx
            ON workout_split_exercises_local (userId, splitId, orderIndex);
        CREATE INDEX IF NOT EXISTS workout_split_sets_local_exercise_idx
            ON workout_split_sets_local (userId, exerciseId, setNumber);
    `);
}

/**
 * Columns added to a table that already shipped.
 *
 * `CREATE TABLE IF NOT EXISTS` is a no-op on an install that already has the
 * table, so a new column on an existing one has to be added explicitly. SQLite
 * has no `ADD COLUMN IF NOT EXISTS`, and a failed ALTER here would take the
 * whole database open down with it, so each is attempted and its "duplicate
 * column" swallowed -- that error means the migration has already run.
 */
const ADDED_COLUMNS: Array<[table: string, column: string, definition: string]> = [
    // Retry bookkeeping for the upload queue. Without these a failed upload was
    // retried at exactly the same rate as a fresh one, on every trigger, for as
    // long as it kept failing.
    ["workout_completions_local", "attemptCount", "INTEGER NOT NULL DEFAULT 0"],
    ["workout_completions_local", "lastAttemptAt", "TEXT"],
    ["workout_completions_local", "nextAttemptAt", "TEXT"],
    ["workout_completions_local", "lastError", "TEXT"],
];

async function runColumnMigrations(db: SQLite.SQLiteDatabase) {
    for (const [table, column, definition] of ADDED_COLUMNS) {
        try {
            await db.execAsync(
                `ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`
            );
        } catch (error) {
            const message = String((error as Error)?.message ?? error);
            if (!/duplicate column name/i.test(message)) {
                throw error;
            }
        }
    }
}

export async function getSQLiteDb() {
    if (!databasePromise) {
        databasePromise = SQLite.openDatabaseAsync(DATABASE_NAME).then(async (db) => {
            await initializeDatabase(db);
            await runColumnMigrations(db);
            return db;
        });
    }

    return databasePromise;
}

export async function resetSQLiteConnectionForTests() {
    databasePromise = null;
}
