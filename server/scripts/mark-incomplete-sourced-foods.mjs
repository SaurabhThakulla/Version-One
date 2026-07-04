import "dotenv/config";
import { writeFile } from "node:fs/promises";
import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const apply = process.argv.includes("--apply");
const now = new Date().toISOString();

const requiredFields = [
    ["macro", "calories"],
    ["macro", "protein"],
    ["macro", "carbs"],
    ["macro", "fat"],
    ["macro", "fiber"],
    ["macro", "sugar"],
    ["macro", "saturatedFat"],
    ["macro", "transFat"],
    ["micro", "cholesterol"],
    ["micro", "sodium"],
    ["micro", "potassium"],
    ["micro", "calcium"],
    ["micro", "iron"],
    ["micro", "vitaminA"],
    ["micro", "vitaminC"],
    ["micro", "vitaminD"],
    ["micro", "vitaminB12"],
];

const missingFields = (nutrients) => requiredFields
    .filter(([group, field]) => nutrients?.[group]?.[field] === undefined)
    .map(([group, field]) => `${group}.${field}`);

try {
    const { rows } = await pool.query(`
        select food_id, food_name, nutrients, nutrition_source
        from food_storage
        where nutrition_source->>'status' in ('trusted_source_synced', 'trusted_source_incomplete')
        order by lower(food_name)
    `);

    const report = [];

    for (const food of rows) {
        const missing = missingFields(food.nutrients);
        const nextStatus = missing.length === 0 ? "trusted_source_synced" : "trusted_source_incomplete";
        const nutritionSource = {
            ...(food.nutrition_source ?? {}),
            status: nextStatus,
            checkedAt: now,
            completeness: {
                requiredFields: requiredFields.map(([group, field]) => `${group}.${field}`),
                missingFields: missing,
                checkedAt: now,
            },
            notes: [
                ...((food.nutrition_source?.notes ?? []).filter((note) => !String(note).startsWith("Completeness check:"))),
                missing.length === 0
                    ? "Completeness check: all required macro and micro fields are present."
                    : `Completeness check: missing ${missing.join(", ")}.`,
            ],
        };

        if (apply && food.nutrition_source?.status !== nextStatus) {
            await pool.query(
                `
                update food_storage
                set nutrition_source = $1::jsonb,
                    updated_at = now()
                where food_id = $2
                `,
                [JSON.stringify(nutritionSource), food.food_id],
            );
        } else if (apply && food.nutrition_source?.completeness === undefined) {
            await pool.query(
                `
                update food_storage
                set nutrition_source = $1::jsonb,
                    updated_at = now()
                where food_id = $2
                `,
                [JSON.stringify(nutritionSource), food.food_id],
            );
        }

        report.push({
            foodId: food.food_id,
            name: food.food_name,
            previousStatus: food.nutrition_source?.status,
            nextStatus,
            missingFields: missing,
        });
    }

    const summary = {
        mode: apply ? "applied" : "dry-run",
        checked: report.length,
        completeCertified: report.filter((food) => food.nextStatus === "trusted_source_synced").length,
        incompleteSourced: report.filter((food) => food.nextStatus === "trusted_source_incomplete").length,
    };

    await writeFile(
        "scripts/sourced-food-completeness-report.json",
        JSON.stringify({ summary, foods: report }, null, 2),
    );

    console.log(JSON.stringify(summary, null, 2));
    console.log("Report: server/scripts/sourced-food-completeness-report.json");
} finally {
    await pool.end();
}
