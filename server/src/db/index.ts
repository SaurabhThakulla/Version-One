import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import "dotenv/config";

const readPositiveIntEnv = (name: string, fallback: number) => {
    const parsed = Number(process.env[name]);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

const connectionString = process.env.DATABASE_URL?.trim();

if (!connectionString) {
    throw new Error("DATABASE_URL is not configured");
}

const pool = new Pool({
    connectionString,
    max: readPositiveIntEnv("PG_POOL_MAX", 10),
    idleTimeoutMillis: readPositiveIntEnv("PG_IDLE_TIMEOUT_MS", 30_000),
    connectionTimeoutMillis: readPositiveIntEnv("PG_CONNECTION_TIMEOUT_MS", 10_000),
});

export const db = drizzle(pool);
export { pool };