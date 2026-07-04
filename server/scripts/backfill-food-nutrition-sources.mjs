import "dotenv/config";
import { writeFile } from "node:fs/promises";
import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const now = new Date().toISOString();
const apply = process.argv.includes("--apply");

const normalizeNutrients = (nutrients) => JSON.stringify(nutrients ?? {});

const buildSource = (food, duplicateCount) => {
    const notes = [];

    if (duplicateCount >= 5) {
        notes.push(`Shares identical nutrient JSON with ${duplicateCount} foods; likely category-level estimate.`);
    }

    if (food.source === "open_food_facts" && food.barcode) {
        return {
            provider: "open_food_facts",
            status: "traceable_needs_compare",
            sourceId: food.barcode,
            sourceUrl: `https://world.openfoodfacts.org/product/${food.barcode}`,
            checkedAt: now,
            notes: [
                "Barcode is traceable to Open Food Facts; run sync:open-food-facts-nutrients to compare and fill available source values.",
                ...notes,
            ],
        };
    }

    if (food.barcode) {
        return {
            provider: "unknown",
            status: "traceable_needs_compare",
            sourceId: food.barcode,
            checkedAt: now,
            notes: [
                "Barcode is present, but no trusted source provider is stored yet.",
                ...notes,
            ],
        };
    }

    if (food.source === "user") {
        return {
            provider: "user_entered",
            status: "user_entered_needs_verification",
            checkedAt: now,
            notes: [
                "User-entered nutrition requires external verification before it should be treated as trusted.",
                ...notes,
            ],
        };
    }

    if (duplicateCount >= 5) {
        return {
            provider: "admin_estimate",
            status: "estimated",
            checkedAt: now,
            notes: [
                "Nutrition appears to be a category estimate, not food-specific source data.",
                ...notes,
            ],
        };
    }

    return {
        provider: "unknown",
        status: "needs_source_check",
        checkedAt: now,
        notes: [
            "No barcode or nutrient citation is stored for this food.",
            ...notes,
        ],
    };
};

try {
    const { rows } = await pool.query(`
        select food_id, food_name, barcode, source, nutrients, nutrition_source
        from food_storage
        order by lower(food_name)
    `);

    const duplicates = new Map();
    for (const food of rows) {
        const key = normalizeNutrients(food.nutrients);
        duplicates.set(key, (duplicates.get(key) ?? 0) + 1);
    }

    const updates = [];
    const report = [];

    for (const food of rows) {
        if (food.nutrition_source?.status === "trusted_source_synced") {
            report.push({
                foodId: food.food_id,
                name: food.food_name,
                skipped: true,
                reason: "Already synced from trusted source.",
                nutritionSource: food.nutrition_source,
            });
            continue;
        }

        const duplicateCount = duplicates.get(normalizeNutrients(food.nutrients)) ?? 1;
        const nutritionSource = buildSource(food, duplicateCount);
        updates.push({ foodId: food.food_id, name: food.food_name, nutritionSource });
        report.push({ foodId: food.food_id, name: food.food_name, nutritionSource });
    }

    if (apply) {
        for (const update of updates) {
            await pool.query(
                `
                update food_storage
                set nutrition_source = $1::jsonb,
                    updated_at = now()
                where food_id = $2
                `,
                [JSON.stringify(update.nutritionSource), update.foodId],
            );
        }
    }

    const summary = {
        mode: apply ? "applied" : "dry-run",
        totalFoods: rows.length,
        updateCount: updates.length,
        trustedAlready: report.filter((item) => item.skipped).length,
        byStatus: report.reduce((acc, item) => {
            const status = item.nutritionSource?.status ?? "skipped";
            acc[status] = (acc[status] ?? 0) + 1;
            return acc;
        }, {}),
    };

    await writeFile(
        "scripts/food-nutrition-source-backfill-report.json",
        JSON.stringify({ summary, foods: report }, null, 2),
    );

    console.log(JSON.stringify(summary, null, 2));
    console.log("Report: server/scripts/food-nutrition-source-backfill-report.json");
} finally {
    await pool.end();
}
