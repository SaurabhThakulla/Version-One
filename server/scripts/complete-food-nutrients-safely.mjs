import "dotenv/config";

import { writeFile } from "node:fs/promises";
import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const macroKeys = [
    "calories",
    "protein",
    "carbs",
    "fat",
    "fiber",
    "sugar",
    "saturatedFat",
    "transFat",
];

const microKeys = [
    "cholesterol",
    "sodium",
    "potassium",
    "calcium",
    "iron",
    "vitaminA",
    "vitaminC",
    "vitaminD",
    "vitaminB12",
];

const animalTerms = [
    "egg",
    "chicken",
    "fish",
    "prawn",
    "crab",
    "mutton",
    "lamb",
    "beef",
    "pork",
    "turkey",
    "duck",
    "milk",
    "curd",
    "yogurt",
    "lassi",
    "buttermilk",
    "paneer",
    "cheese",
    "butter",
    "ghee",
    "cream",
    "khoya",
    "rabri",
    "malai",
];

const highUncertaintyTerms = [
    "fried",
    "fry",
    "pakora",
    "samosa",
    "kachori",
    "vada",
    "tikki",
    "chips",
    "cookie",
    "biscuit",
    "cake",
    "pastry",
    "barfi",
    "laddu",
    "halwa",
    "mixture",
    "namkeen",
    "muesli",
    "granola",
    "chocolate",
    "butter",
    "ghee",
    "cream",
    "cheese",
    "milk",
    "curd",
    "paneer",
    "meat",
    "egg",
    "chicken",
    "fish",
    "mutton",
    "lamb",
    "beef",
    "pork",
];

const normalizeName = (value) => value.toLowerCase();

const includesAny = (value, terms) => terms.some((term) => value.includes(term));

const isAnimalDerived = (food) => {
    const name = normalizeName(food.food_name);
    return food.food_category === "meat"
        || food.food_category === "dairy"
        || includesAny(name, animalTerms);
};

const isClearlyNoFatFood = (food, macro) => {
    const name = normalizeName(food.food_name);
    return Number(macro.fat ?? 0) === 0
        || name === "water"
        || name.includes("salt")
        || name.includes("sugar")
        || name.includes("jaggery")
        || name.includes("honey")
        || name.includes("syrup")
        || name.includes("stevia")
        || name.includes("mishri");
};

const isLowRiskTransFatZero = (food) => {
    const name = normalizeName(food.food_name);
    if (includesAny(name, highUncertaintyTerms)) {
        return false;
    }

    return [
        "fruits",
        "vegetables",
        "grains",
        "beverages",
        "other",
    ].includes(food.food_category ?? "other");
};

const shouldSetFiberZero = (food, macro) => {
    const name = normalizeName(food.food_name);
    return isAnimalDerived(food)
        || Number(macro.carbs ?? 0) === 0
        || name.includes("oil")
        || name.includes("ghee")
        || name.includes("butter")
        || name.includes("sugar")
        || name.includes("honey")
        || name.includes("syrup")
        || name.includes("water")
        || name.includes("salt");
};

const completeNutrients = (food) => {
    const nutrients = food.nutrients ?? {};
    const macro = { ...(nutrients.macro ?? {}) };
    const micro = { ...(nutrients.micro ?? {}) };
    const safeFilled = [];
    const stillMissing = [];

    if (macro.fiber === undefined && shouldSetFiberZero(food, macro)) {
        macro.fiber = 0;
        safeFilled.push("macro.fiber");
    }

    if (macro.saturatedFat === undefined && isClearlyNoFatFood(food, macro)) {
        macro.saturatedFat = 0;
        safeFilled.push("macro.saturatedFat");
    }

    if (macro.transFat === undefined && (isClearlyNoFatFood(food, macro) || isLowRiskTransFatZero(food))) {
        macro.transFat = 0;
        safeFilled.push("macro.transFat");
    }

    if (micro.cholesterol === undefined && !isAnimalDerived(food)) {
        micro.cholesterol = 0;
        safeFilled.push("micro.cholesterol");
    }

    if (micro.vitaminB12 === undefined && !isAnimalDerived(food)) {
        micro.vitaminB12 = 0;
        safeFilled.push("micro.vitaminB12");
    }

    for (const key of macroKeys) {
        if (macro[key] === undefined || macro[key] === null) {
            stillMissing.push(`macro.${key}`);
        }
    }

    for (const key of microKeys) {
        if (micro[key] === undefined || micro[key] === null) {
            stillMissing.push(`micro.${key}`);
        }
    }

    return {
        nutrients: {
            ...nutrients,
            macro,
            micro,
        },
        safeFilled,
        stillMissing,
    };
};

const run = async () => {
    const client = await pool.connect();

    try {
        await client.query("begin");
        const { rows: foods } = await client.query(
            `select food_id, food_name, food_category, source, nutrients
             from food_storage
             order by lower(food_name)`,
        );

        const audit = [];
        let updatedRows = 0;
        let safeValuesFilled = 0;

        for (const food of foods) {
            const result = completeNutrients(food);
            if (result.safeFilled.length > 0) {
                await client.query(
                    `update food_storage
                     set nutrients = $1::jsonb, updated_at = now()
                     where food_id = $2`,
                    [JSON.stringify(result.nutrients), food.food_id],
                );
                updatedRows += 1;
                safeValuesFilled += result.safeFilled.length;
            }

            if (result.stillMissing.length > 0) {
                audit.push({
                    foodId: food.food_id,
                    name: food.food_name,
                    category: food.food_category,
                    source: food.source,
                    missing: result.stillMissing,
                });
            }
        }

        await client.query("commit");

        const output = {
            foodsChecked: foods.length,
            rowsUpdatedWithSafeZeros: updatedRows,
            safeValuesFilled,
            foodsStillNeedingVerifiedData: audit.length,
            audit,
        };

        await writeFile(
            new URL("./food-nutrient-missing-audit.json", import.meta.url),
            `${JSON.stringify(output, null, 2)}\n`,
        );

        console.log(JSON.stringify({
            foodsChecked: output.foodsChecked,
            rowsUpdatedWithSafeZeros: output.rowsUpdatedWithSafeZeros,
            safeValuesFilled: output.safeValuesFilled,
            foodsStillNeedingVerifiedData: output.foodsStillNeedingVerifiedData,
            auditFile: "server/scripts/food-nutrient-missing-audit.json",
        }, null, 2));
    } catch (error) {
        await client.query("rollback");
        throw error;
    } finally {
        client.release();
        await pool.end();
    }
};

await run();
