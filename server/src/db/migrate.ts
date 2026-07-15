import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

import { pool } from "./index.js";

export const runDatabaseMigrations = async () => {
    const lockClient = await pool.connect();
    try {
        await lockClient.query("SELECT pg_advisory_lock(hashtext('aurax_database_migrations'))");
        await migrate(drizzle(lockClient), {
            migrationsFolder: path.resolve(process.cwd(), "drizzle"),
        });
    } finally {
        await lockClient
            .query("SELECT pg_advisory_unlock(hashtext('aurax_database_migrations'))")
            .catch(() => undefined);
        lockClient.release();
    }
};
