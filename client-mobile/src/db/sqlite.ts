import * as SQLite from "expo-sqlite";

const DATABASE_NAME = "aurax-offline.db";

let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

export type SyncQueueType = "hydration" | "food_log";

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

        CREATE TABLE IF NOT EXISTS hydration_logs_local (
            localLogId TEXT PRIMARY KEY NOT NULL,
            serverLogId TEXT,
            userId TEXT NOT NULL,
            entryDate TEXT NOT NULL,
            action TEXT NOT NULL,
            intakeMl INTEGER,
            goalMl INTEGER,
            synced INTEGER NOT NULL DEFAULT 0,
            clientMutationId TEXT NOT NULL UNIQUE,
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

        CREATE INDEX IF NOT EXISTS sync_queue_synced_created_idx
            ON sync_queue (synced, createdAt);
        CREATE INDEX IF NOT EXISTS hydration_logs_user_date_synced_idx
            ON hydration_logs_local (userId, entryDate, synced, createdAt);
        CREATE INDEX IF NOT EXISTS local_food_cache_user_name_idx
            ON local_food_cache (userId, name);
        CREATE UNIQUE INDEX IF NOT EXISTS local_food_cache_user_server_idx
            ON local_food_cache (userId, serverFoodId)
            WHERE serverFoodId IS NOT NULL;
        CREATE INDEX IF NOT EXISTS food_logs_user_date_synced_idx
            ON food_logs_local (userId, diaryDate, synced, createdAt);
    `);
}

export async function getSQLiteDb() {
    if (!databasePromise) {
        databasePromise = SQLite.openDatabaseAsync(DATABASE_NAME).then(async (db) => {
            await initializeDatabase(db);
            return db;
        });
    }

    return databasePromise;
}

export async function resetSQLiteConnectionForTests() {
    databasePromise = null;
}
