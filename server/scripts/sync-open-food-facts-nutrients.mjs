import "dotenv/config";
import { writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const apply = process.argv.includes("--apply");
const now = new Date().toISOString();

const nutrientMap = [
    ["macro", "calories", "energy-kcal_100g", 1],
    ["macro", "protein", "proteins_100g", 1],
    ["macro", "carbs", "carbohydrates_100g", 1],
    ["macro", "fat", "fat_100g", 1],
    ["macro", "fiber", "fiber_100g", 1],
    ["macro", "sugar", "sugars_100g", 1],
    ["macro", "saturatedFat", "saturated-fat_100g", 1],
    ["macro", "transFat", "trans-fat_100g", 1],
    ["micro", "cholesterol", "cholesterol_100g", 1000],
    ["micro", "sodium", "sodium_100g", 1000],
    ["micro", "potassium", "potassium_100g", 1],
    ["micro", "calcium", "calcium_100g", 1],
    ["micro", "iron", "iron_100g", 1],
    ["micro", "vitaminA", "vitamin-a_100g", 1],
    ["micro", "vitaminC", "vitamin-c_100g", 1],
    ["micro", "vitaminD", "vitamin-d_100g", 1],
    ["micro", "vitaminB12", "vitamin-b12_100g", 1],
];

const toNonNegativeNumber = (value) => {
    const numberValue = Number(value);
    return Number.isFinite(numberValue) && numberValue >= 0 ? numberValue : undefined;
};

const fetchOpenFoodFactsProduct = async (barcode) => {
    const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json?fields=product_name,brands,nutriments`;
    let lastError;

    for (let attempt = 1; attempt <= 3; attempt += 1) {
        try {
            const response = await fetch(url, {
                headers: {
                    "Accept": "application/json",
                    "User-Agent": "AuraxFit/1.0 nutrition sync contact: support@aurax.fit",
                },
            });
            const contentType = response.headers.get("content-type") ?? "";
            const text = await response.text();

            if (!contentType.includes("application/json")) {
                lastError = `Expected JSON but received ${contentType || "unknown content-type"}`;
            } else {
                const parsed = JSON.parse(text);
                return { product: parsed.product, url };
            }
        } catch (error) {
            lastError = error instanceof Error ? error.message : String(error);
        }

        await sleep(500 * attempt);
    }

    return { product: null, url, error: lastError ?? "Open Food Facts product unavailable" };
};

const mergeNutrientsFromProduct = (food, product) => {
    const nutrients = {
        ...(food.nutrients ?? {}),
        macro: { ...(food.nutrients?.macro ?? {}) },
        micro: { ...(food.nutrients?.micro ?? {}) },
    };
    const fields = {};
    const changes = [];

    for (const [group, field, sourceKey, multiplier] of nutrientMap) {
        const sourceRaw = product.nutriments?.[sourceKey];
        const sourceNumber = toNonNegativeNumber(sourceRaw);
        const path = `${group}.${field}`;

        if (sourceNumber === undefined) {
            fields[path] = {
                provider: "open_food_facts",
                sourceKey,
                checkedAt: now,
                status: "source_missing",
            };
            continue;
        }

        const sourceValue = sourceNumber * multiplier;
        const currentValue = nutrients[group][field];
        const changed = Number(currentValue) !== sourceValue;
        nutrients[group][field] = sourceValue;
        fields[path] = {
            provider: "open_food_facts",
            sourceKey,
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
        where source = 'open_food_facts'
          and barcode is not null
          and trim(barcode) <> ''
        order by lower(food_name)
    `);

    const report = [];

    for (const food of rows) {
        const sourceResult = await fetchOpenFoodFactsProduct(food.barcode);
        if (!sourceResult.product) {
            const nutritionSource = {
                provider: "open_food_facts",
                status: "source_unavailable",
                sourceId: food.barcode,
                sourceUrl: sourceResult.url,
                checkedAt: now,
                notes: [sourceResult.error ?? "Open Food Facts product was not available."],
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
                barcode: food.barcode,
                status: "source_unavailable",
                error: sourceResult.error,
            });
            continue;
        }

        const { nutrients, fields, changes } = mergeNutrientsFromProduct(food, sourceResult.product);
        const nutritionSource = {
            provider: "open_food_facts",
            status: "trusted_source_synced",
            sourceId: food.barcode,
            sourceUrl: `https://world.openfoodfacts.org/product/${food.barcode}`,
            checkedAt: now,
            importedAt: now,
            fields,
            notes: [
                "Available nutrients were synced from Open Food Facts per 100 g. Fields missing in the source were left unchanged and marked source_missing.",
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
            barcode: food.barcode,
            sourceName: sourceResult.product.product_name ?? null,
            sourceBrand: sourceResult.product.brands ?? null,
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
        "scripts/open-food-facts-nutrient-sync-report.json",
        JSON.stringify({ summary, foods: report }, null, 2),
    );

    console.log(JSON.stringify(summary, null, 2));
    console.log("Report: server/scripts/open-food-facts-nutrient-sync-report.json");
} finally {
    await pool.end();
}
