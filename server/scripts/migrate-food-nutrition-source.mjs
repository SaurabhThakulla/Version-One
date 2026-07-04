import "dotenv/config";
import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

try {
    await pool.query(`
        alter table food_storage
        add column if not exists nutrition_source jsonb
    `);

    await pool.query(`
        create index if not exists foodstorage_nutrition_source_status_idx
        on food_storage ((nutrition_source->>'status'))
    `);

    await pool.query(`
        create index if not exists foodstorage_nutrition_source_provider_idx
        on food_storage ((nutrition_source->>'provider'))
    `);

    console.log("food_storage.nutrition_source is ready.");
} finally {
    await pool.end();
}
