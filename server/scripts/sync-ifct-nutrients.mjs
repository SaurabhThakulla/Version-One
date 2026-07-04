import "dotenv/config";
import { createRequire } from "node:module";
import { writeFile } from "node:fs/promises";
import { Pool } from "pg";

const require = createRequire(import.meta.url);
const ifct2017 = require("ifct2017");

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const apply = process.argv.includes("--apply");
const now = new Date().toISOString();

const ifctCodeOverrides = new Map(Object.entries({
    "Avocado": "E007",
    "Banana Flower": "D062",
    "Beetroot": "F001",
    "Ber (Indian Jujube)": "E068",
    "Black Chickpeas (Kala Chana)": "B002",
    "Black Pepper": "G031",
    "Blackberries": "E013",
    "Bok Choy": "C027",
    "Broken Wheat (Dalia)": "A021",
    "Brown Rice": "A013",
    "Buffalo Milk": "L001",
    "Carom Seeds (Ajwain)": "G029",
    "Chana Dal": "B001",
    "Cherry": "E014",
    "Chicken Breast": "N003",
    "Chicken Liver": "N005",
    "Chicken Thigh": "N002",
    "Chickpeas (Kabuli Chana)": "B002",
    "Corn (Sweet Corn)": "A008",
    "Cow Milk": "L002",
    "Dry Fava Beans": "D032",
    "Dry Green Peas": "B017",
    "Dry Yellow Peas": "B017",
    "Falsa": "E052",
    "Finger Millet (Ragi)": "A010",
    "Fish (Rohu)": "S006",
    "Flax Seeds": "H014",
    "Hing (Asafoetida)": "G019",
    "Indian Gooseberry (Amla)": "E021",
    "Jaggery": "I001",
    "Jamun (Java Plum)": "E031",
    "Karonda": "E032",
    "Khoya (Mawa)": "L004",
    "Little Millet (Kutki)": "A016",
    "Lychee": "E035",
    "Okra (Lady Finger/Bhindi)": "D056",
    "Parboiled Rice": "A014",
    "Peanuts": "H012",
    "Pearl Millet (Bajra)": "A003",
    "Pine Nuts (Chilgoza)": "H017",
    "Pistachios": "H018",
    "Poha": "A011",
    "Pointed Gourd (Parwal)": "D060",
    "Pomegranate": "E055",
    "Pomelo": "E056",
    "Puffed Rice (Murmura)": "A012",
    "Red Banana": "E011",
    "Refined Wheat Flour (Maida)": "A018",
    "Semolina (Sooji/Rava)": "A022",
    "Sorghum (Jowar)": "A005",
    "Split Chickpeas": "B001",
    "Spring Onion": "D058",
    "Sugar Apple": "E016",
    "Sweet Lime (Mosambi)": "E034",
    "Whole Green Moong": "B011",
    "Whole Wheat Flour (Atta)": "A019",
    "Yam (Suran/Elephant Foot Yam)": "F017",
}));

const normalizeName = (value) => value
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(raw|fresh|whole|common|plain)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const singularize = (value) => value
    .split(" ")
    .map((part) => part.length > 3 && part.endsWith("s") ? part.slice(0, -1) : part)
    .join(" ");

const isSafeExactMatch = (foodName, compositionName) => {
    const food = singularize(normalizeName(foodName));
    const composition = singularize(normalizeName(compositionName));

    return food === composition;
};

const toNumber = (value) => {
    const numberValue = Number(value);
    return Number.isFinite(numberValue) && numberValue >= 0 ? numberValue : undefined;
};

const value = (composition, key, multiplier = 1) => {
    const numberValue = toNumber(composition[key]);
    return numberValue === undefined ? undefined : numberValue * multiplier;
};

const mapIfctComposition = (composition) => ({
    macro: {
        calories: value(composition, "enerc", 1 / 4.184),
        protein: value(composition, "protcnt"),
        carbs: value(composition, "choavldf"),
        fat: value(composition, "fatce"),
        fiber: value(composition, "fibtg"),
        sugar: value(composition, "fsugar"),
        saturatedFat: value(composition, "fasat"),
        transFat: value(composition, "fatrn"),
    },
    micro: {
        cholesterol: value(composition, "cholc", 1000),
        sodium: value(composition, "na", 1000),
        potassium: value(composition, "k", 1000),
        calcium: value(composition, "ca", 1000),
        iron: value(composition, "fe", 1000),
        vitaminA: value(composition, "vita", 1000000),
        vitaminC: value(composition, "vitc", 1000),
        vitaminD: value(composition, "vitd", 1000000),
    },
});

const mergeDefinedNutrients = (food, sourceNutrients) => {
    const nutrients = {
        ...(food.nutrients ?? {}),
        macro: { ...(food.nutrients?.macro ?? {}) },
        micro: { ...(food.nutrients?.micro ?? {}) },
    };
    const fields = {};
    const changes = [];

    for (const group of ["macro", "micro"]) {
        for (const [field, sourceValue] of Object.entries(sourceNutrients[group])) {
            const path = `${group}.${field}`;

            if (sourceValue === undefined) {
                fields[path] = {
                    provider: "ifct",
                    checkedAt: now,
                    status: "source_missing",
                };
                continue;
            }

            const roundedValue = Number(sourceValue.toFixed(4));
            const currentValue = nutrients[group][field];
            const changed = Number(currentValue) !== roundedValue;
            nutrients[group][field] = roundedValue;
            fields[path] = {
                provider: "ifct",
                checkedAt: now,
                status: changed ? "synced" : "matched",
            };

            if (changed) {
                changes.push({
                    field: path,
                    previousValue: currentValue ?? null,
                    sourceValue: roundedValue,
                });
            }
        }
    }

    return { nutrients, fields, changes };
};

try {
    await ifct2017.compositions.load();
    const allCompositions = ifct2017.compositions("") ?? [];
    const compositionByCode = new Map(allCompositions.map((composition) => [composition.code, composition]));

    const { rows } = await pool.query(`
        select food_id, food_name, brand_name, barcode, source, nutrients, nutrition_source
        from food_storage
        where coalesce(nutrition_source->>'status', '') <> 'trusted_source_synced'
          and (barcode is null or barcode not like 'usda_%')
          and (barcode is null or barcode not like 'fdc_%')
          and source <> 'open_food_facts'
        order by lower(food_name)
    `);

    const report = [];

    for (const food of rows) {
        const candidates = ifct2017.compositions(food.food_name) ?? [];
        const overrideCode = ifctCodeOverrides.get(food.food_name);
        const overrideMatch = overrideCode ? compositionByCode.get(overrideCode) : undefined;
        const exactMatches = candidates.filter((candidate) => isSafeExactMatch(food.food_name, candidate.name));
        const safeMatches = overrideMatch ? [overrideMatch] : exactMatches;

        if (safeMatches.length !== 1) {
            report.push({
                foodId: food.food_id,
                name: food.food_name,
                status: exactMatches.length > 1 ? "ambiguous_exact_match" : "needs_manual_source_match",
                candidates: candidates.slice(0, 5).map((candidate) => ({
                    code: candidate.code,
                    name: candidate.name,
                    group: candidate.grup,
                })),
            });
            continue;
        }

        const composition = safeMatches[0];
        const { nutrients, fields, changes } = mergeDefinedNutrients(
            food,
            mapIfctComposition(composition),
        );
        const nutritionSource = {
            provider: "ifct",
            status: "trusted_source_synced",
            sourceId: composition.code,
            sourceUrl: `https://ifct2017.github.io/?q=${encodeURIComponent(composition.name)}`,
            checkedAt: now,
            importedAt: now,
            fields,
            notes: [
                `Exact name match to IFCT 2017 item "${composition.name}" (${composition.code}).`,
                ...(overrideMatch ? [`Matched by reviewed IFCT alias from "${food.food_name}" to "${composition.name}".`] : []),
                "Serving labels were preserved; only per-100 g nutrition values were synced.",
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
            status: changes.length ? "updated_from_source" : "matched_source",
            source: {
                provider: "ifct",
                code: composition.code,
                name: composition.name,
                group: composition.grup,
            },
            changes,
        });
    }

    const summary = {
        mode: apply ? "applied" : "dry-run",
        checked: report.length,
        syncedOrMatched: report.filter((food) => food.status === "updated_from_source" || food.status === "matched_source").length,
        needsManualSourceMatch: report.filter((food) => food.status === "needs_manual_source_match").length,
        ambiguousExactMatch: report.filter((food) => food.status === "ambiguous_exact_match").length,
        foodsChanged: report.filter((food) => food.changes?.length).length,
        fieldChanges: report.reduce((total, food) => total + (food.changes?.length ?? 0), 0),
    };

    await writeFile(
        "scripts/ifct-nutrient-sync-report.json",
        JSON.stringify({ summary, foods: report }, null, 2),
    );

    console.log(JSON.stringify(summary, null, 2));
    console.log("Report: server/scripts/ifct-nutrient-sync-report.json");
} finally {
    await pool.end();
}
