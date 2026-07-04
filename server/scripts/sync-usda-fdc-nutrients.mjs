import "dotenv/config";
import { writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const apply = process.argv.includes("--apply");
const now = new Date().toISOString();
const apiKey = process.env.FDC_API_KEY
    || process.env.USDA_FDC_API_KEY
    || process.env.FOODDATA_CENTRAL_API_KEY
    || "DEMO_KEY";

const nutrientMap = [
    ["macro", "calories", ["1008"], 1],
    ["macro", "protein", ["1003"], 1],
    ["macro", "carbs", ["1005"], 1],
    ["macro", "fat", ["1004"], 1],
    ["macro", "fiber", ["1079"], 1],
    ["macro", "sugar", ["2000", "1063"], 1],
    ["macro", "saturatedFat", ["1258"], 1],
    ["macro", "transFat", ["1257"], 1],
    ["micro", "cholesterol", ["1253"], 1],
    ["micro", "sodium", ["1093"], 1],
    ["micro", "potassium", ["1092"], 1],
    ["micro", "calcium", ["1087"], 1],
    ["micro", "iron", ["1089"], 1],
    ["micro", "vitaminA", ["1106"], 1],
    ["micro", "vitaminC", ["1162"], 1],
    ["micro", "vitaminD", [{ id: "1110", multiplier: 1 }, { id: "1114", multiplier: 0.025 }], 1],
    ["micro", "vitaminB12", ["1178"], 1],
];

const toNonNegativeNumber = (value) => {
    const numberValue = Number(value);
    return Number.isFinite(numberValue) && numberValue >= 0 ? numberValue : undefined;
};

const fetchFdcFood = async (fdcId) => {
    const url = `https://api.nal.usda.gov/fdc/v1/food/${encodeURIComponent(fdcId)}?api_key=${encodeURIComponent(apiKey)}`;
    let lastError;

    for (let attempt = 1; attempt <= 3; attempt += 1) {
        try {
            const response = await fetch(url, {
                headers: {
                    "Accept": "application/json",
                    "User-Agent": "AuraxFit/1.0 USDA FDC nutrition sync contact: support@aurax.fit",
                },
            });
            const text = await response.text();

            if (!response.ok) {
                lastError = `USDA FDC returned HTTP ${response.status}: ${text.slice(0, 120)}`;
            } else {
                return { food: JSON.parse(text), url };
            }
        } catch (error) {
            lastError = error instanceof Error ? error.message : String(error);
        }

        await sleep(500 * attempt);
    }

    return { food: null, url, error: lastError ?? "USDA FDC food unavailable" };
};

const getNutrientAmountByIds = (food, ids) => {
    for (const nutrient of food.foodNutrients ?? []) {
        const nutrientId = String(nutrient.nutrient?.id ?? "");
        const candidate = ids
            .map((id) => typeof id === "string" ? { id, multiplier: 1 } : id)
            .find((id) => id.id === nutrientId);
        if (!candidate) continue;

        const amount = toNonNegativeNumber(nutrient.amount);
        if (amount !== undefined) {
            return { amount: amount * candidate.multiplier, nutrientId };
        }
    }

    return null;
};

const mergeNutrientsFromFdc = (food, sourceFood) => {
    const nutrients = {
        ...(food.nutrients ?? {}),
        macro: { ...(food.nutrients?.macro ?? {}) },
        micro: { ...(food.nutrients?.micro ?? {}) },
    };
    const fields = {};
    const changes = [];

    for (const [group, field, nutrientIds, multiplier] of nutrientMap) {
        const source = getNutrientAmountByIds(sourceFood, nutrientIds);
        const path = `${group}.${field}`;

        if (!source) {
            fields[path] = {
                provider: "usda_fdc",
                checkedAt: now,
                status: "source_missing",
            };
            continue;
        }

        const sourceValue = source.amount * multiplier;
        const currentValue = nutrients[group][field];
        const changed = Number(currentValue) !== sourceValue;
        nutrients[group][field] = sourceValue;
        fields[path] = {
            provider: "usda_fdc",
            sourceKey: source.nutrientId,
            checkedAt: now,
            status: changed ? "synced" : "matched",
        };

        if (changed) {
            changes.push({
                field: path,
                previousValue: currentValue ?? null,
                sourceValue,
            });
        }
    }

    return { nutrients, fields, changes };
};

try {
    const { rows } = await pool.query(`
        select food_id, food_name, brand_name, barcode, nutrients
        from food_storage
        where barcode like 'usda_%' or barcode like 'fdc_%'
        order by lower(food_name)
    `);

    const report = [];

    for (const food of rows) {
        const fdcId = food.barcode.replace(/^(usda|fdc)_/, "");
        const sourceResult = await fetchFdcFood(fdcId);

        if (!sourceResult.food) {
            const nutritionSource = {
                provider: "usda_fdc",
                status: "source_unavailable",
                sourceId: fdcId,
                sourceUrl: `https://fdc.nal.usda.gov/fdc-app.html#/food-details/${fdcId}/nutrients`,
                checkedAt: now,
                notes: [sourceResult.error ?? "USDA FDC food was not available."],
            };

            if (apply) {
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
                fdcId,
                status: "source_unavailable",
                error: sourceResult.error,
            });
            continue;
        }

        const { nutrients, fields, changes } = mergeNutrientsFromFdc(food, sourceResult.food);
        const nutritionSource = {
            provider: "usda_fdc",
            status: "trusted_source_synced",
            sourceId: fdcId,
            sourceUrl: `https://fdc.nal.usda.gov/fdc-app.html#/food-details/${fdcId}/nutrients`,
            checkedAt: now,
            importedAt: now,
            fields,
            notes: [
                "Available nutrients were synced from USDA FoodData Central per 100 g. Fields missing in the source were left unchanged and marked source_missing.",
            ],
        };

        if (apply) {
            await pool.query(
                `
                update food_storage
                set nutrients = $1::jsonb,
                    nutrition_source = $2::jsonb,
                    updated_at = now()
                where food_id = $3
                `,
                [JSON.stringify(nutrients), JSON.stringify(nutritionSource), food.food_id],
            );
        }

        report.push({
            foodId: food.food_id,
            name: food.food_name,
            brand: food.brand_name,
            fdcId,
            sourceDescription: sourceResult.food.description ?? null,
            dataType: sourceResult.food.dataType ?? null,
            status: changes.length ? "updated_from_source" : "matched_source",
            changes,
            sourceMissingFields: Object.entries(fields)
                .filter(([, fieldSource]) => fieldSource.status === "source_missing")
                .map(([field]) => field),
        });
    }

    const summary = {
        mode: apply ? "applied" : "dry-run",
        checked: report.length,
        syncedOrMatched: report.filter((food) => food.status === "updated_from_source" || food.status === "matched_source").length,
        sourceUnavailable: report.filter((food) => food.status === "source_unavailable").length,
        foodsChanged: report.filter((food) => food.changes?.length).length,
        fieldChanges: report.reduce((total, food) => total + (food.changes?.length ?? 0), 0),
    };

    await writeFile(
        "scripts/usda-fdc-nutrient-sync-report.json",
        JSON.stringify({ summary, foods: report }, null, 2),
    );

    console.log(JSON.stringify(summary, null, 2));
    console.log("Report: server/scripts/usda-fdc-nutrient-sync-report.json");
} finally {
    await pool.end();
}
