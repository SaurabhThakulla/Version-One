import "dotenv/config";

import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const option = (label, quantity, unit, gramWeight) => ({
    label,
    quantity,
    unit,
    gramWeight,
});

const EXACT_OPTIONS = new Map([
    ["apple", [option("1 medium apple", 1, "piece", 150), option("1 small apple", 1, "piece", 120), option("1 large apple", 1, "piece", 220), option("1/2 apple", 0.5, "piece", 75), option("1 cup sliced apple", 1, "cup", 110), option("1 slice", 1, "slice", 20)]],
    ["banana", [option("1 medium banana", 1, "piece", 118), option("1 small banana", 1, "piece", 80), option("1 large banana", 1, "piece", 136), option("1/2 banana", 0.5, "piece", 59), option("1 cup sliced banana", 1, "cup", 150)]],
    ["orange", [option("1 medium orange", 1, "piece", 130), option("1 small orange", 1, "piece", 96), option("1 large orange", 1, "piece", 180), option("1/2 orange", 0.5, "piece", 65), option("1 cup orange sections", 1, "cup", 180)]],
    ["mango", [option("1 medium mango", 1, "piece", 200), option("1 small mango", 1, "piece", 150), option("1/2 mango", 0.5, "piece", 100), option("1 cup mango pieces", 1, "cup", 165), option("1 slice", 1, "slice", 50)]],
    ["papaya", [option("1 bowl papaya", 1, "serving", 140), option("1/2 bowl papaya", 0.5, "serving", 70), option("1 cup papaya cubes", 1, "cup", 145), option("1 small slice", 1, "slice", 70), option("1 large slice", 1, "slice", 140)]],
    ["pineapple", [option("1 bowl pineapple", 1, "serving", 140), option("1/2 bowl pineapple", 0.5, "serving", 70), option("1 cup pineapple pieces", 1, "cup", 165), option("1 slice", 1, "slice", 85), option("1 ring", 1, "slice", 55)]],
    ["watermelon", [option("1 bowl watermelon", 1, "serving", 150), option("1/2 bowl watermelon", 0.5, "serving", 75), option("1 cup watermelon cubes", 1, "cup", 152), option("1 wedge", 1, "slice", 280), option("1 small slice", 1, "slice", 150)]],
    ["pomegranate", [option("1 bowl pomegranate", 1, "serving", 140), option("1/2 bowl pomegranate", 0.5, "serving", 70), option("1 cup arils", 1, "cup", 174), option("1/2 cup arils", 0.5, "cup", 87)]],
    ["grapes", [option("1 cup grapes", 1, "cup", 150), option("1/2 cup grapes", 0.5, "cup", 75), option("10 grapes", 1, "serving", 50), option("20 grapes", 1, "serving", 100), option("1 small bunch", 1, "serving", 150)]],
    ["guava", [option("1 medium guava", 1, "piece", 100), option("1 small guava", 1, "piece", 55), option("1 large guava", 1, "piece", 165), option("1/2 guava", 0.5, "piece", 50), option("1 cup guava pieces", 1, "cup", 165)]],
    ["chikoo", [option("1 medium chikoo", 1, "piece", 100), option("1 small chikoo", 1, "piece", 65), option("1/2 chikoo", 0.5, "piece", 50), option("1 bowl chikoo", 1, "serving", 140), option("1 cup sliced chikoo", 1, "cup", 150)]],
    ["muskmelon", [option("1 bowl muskmelon", 1, "serving", 150), option("1/2 bowl muskmelon", 0.5, "serving", 75), option("1 cup cubes", 1, "cup", 160), option("1 slice", 1, "slice", 125)]],
    ["boiled egg", [option("1 piece", 1, "piece", 50), option("1 small egg", 1, "piece", 38), option("1 large egg", 1, "piece", 56), option("2 pieces", 2, "piece", 100), option("1/2 piece", 0.5, "piece", 25)]],
    ["egg, whole, cooked, hard-boiled", [option("1 piece", 1, "piece", 50), option("1 small egg", 1, "piece", 38), option("1 large egg", 1, "piece", 56), option("2 pieces", 2, "piece", 100), option("1/2 piece", 0.5, "piece", 25)]],
    ["omelette", [option("1 omelette", 1, "piece", 90), option("1/2 omelette", 0.5, "piece", 45), option("2 egg omelette", 1, "serving", 120), option("1 serving", 1, "serving", 90)]],
    ["scrambled egg", [option("1 bowl", 1, "serving", 100), option("1/2 bowl", 0.5, "serving", 50), option("1 egg serving", 1, "serving", 60), option("2 egg serving", 1, "serving", 120)]],
]);

const containsAny = (value, needles) => needles.some((needle) => value.includes(needle));

const rotiOptions = (grams) => [
    option("1 piece", 1, "piece", grams),
    option("1 small piece", 1, "piece", Math.round(grams * 0.75)),
    option("1 large piece", 1, "piece", Math.round(grams * 1.35)),
    option("1/2 piece", 0.5, "piece", grams / 2),
    option("2 pieces", 2, "piece", grams * 2),
    option("1 serving", 1, "serving", grams),
];

const bowlOptions = (grams) => [
    option("1 bowl", 1, "serving", grams),
    option("1 small bowl", 1, "serving", Math.round(grams * 0.65)),
    option("1 large bowl", 1, "serving", Math.round(grams * 1.35)),
    option("1/2 bowl", 0.5, "serving", grams / 2),
    option("1 serving", 1, "serving", grams),
    option("1 cup", 1, "cup", Math.round(grams * 0.8)),
    option("1/2 cup", 0.5, "cup", Math.round(grams * 0.4)),
];

const pieceOptions = (grams) => [
    option("1 piece", 1, "piece", grams),
    option("1 small piece", 1, "piece", Math.round(grams * 0.75)),
    option("1 large piece", 1, "piece", Math.round(grams * 1.35)),
    option("1/2 piece", 0.5, "piece", grams / 2),
    option("2 pieces", 2, "piece", grams * 2),
    option("1 serving", 1, "serving", grams),
];

const drinkOptions = (grams) => [
    option("1 glass", 1, "serving", grams),
    option("1 small glass", 1, "serving", 150),
    option("1 large glass", 1, "serving", 300),
    option("1/2 glass", 0.5, "serving", grams / 2),
    option("1 cup", 1, "cup", 240),
    option("1/2 cup", 0.5, "cup", 120),
    option("1 bottle", 1, "serving", 500),
];

const getOptionsForFood = (food) => {
    const name = food.food_name.toLowerCase();
    const category = food.food_category;

    if (EXACT_OPTIONS.has(name)) {
        return EXACT_OPTIONS.get(name);
    }

    if (containsAny(name, ["muesli", "oats", "granola", "country crisp"])) {
        return [
            option("1 bowl", 1, "serving", 40),
            option("1 small bowl", 1, "serving", 30),
            option("1 large bowl", 1, "serving", 60),
            option("1/2 bowl", 0.5, "serving", 20),
            option("1 serving", 1, "serving", 40),
            option("1 cup", 1, "cup", 80),
            option("1/2 cup", 0.5, "cup", 40),
        ];
    }

    if (containsAny(name, ["rice", "pulao", "biryani", "khichdi"])) {
        return name.includes("homestyle cooked") || name === "rice" || name.includes("white rice") || name.includes("brown rice") || name.includes("jeera rice") || name.includes("lemon rice")
            ? bowlOptions(80)
            : bowlOptions(150);
    }

    if (containsAny(name, ["roti", "chapati", "phulka", "thepla"])) {
        return rotiOptions(40);
    }

    if (name.includes("paratha")) {
        return pieceOptions(80);
    }

    if (name.includes("dosa")) {
        return name.includes("masala") ? pieceOptions(150) : pieceOptions(80);
    }

    if (containsAny(name, ["idli", "appam", "uttapam"])) {
        return pieceOptions(name.includes("idli") ? 35 : 80);
    }

    if (containsAny(name, ["upma", "poha", "puttu", "mudde", "dalia"])) {
        return bowlOptions(150);
    }

    if (containsAny(name, ["chai", "tea", "coffee"])) {
        return [
            option("1 cup", 1, "cup", 150),
            option("1 small cup", 1, "cup", 100),
            option("1 large cup", 1, "cup", 240),
            option("1/2 cup", 0.5, "cup", 75),
            option("1 glass", 1, "serving", 200),
            option("1 small glass", 1, "serving", 150),
        ];
    }

    if (category === "beverages" || containsAny(name, ["milk", "lassi", "juice", "pani", "jaljeera", "thandai", "water", "buttermilk"])) {
        return drinkOptions(200);
    }

    if (containsAny(name, ["curd", "raita"])) {
        return [
            option("1 bowl", 1, "serving", 150),
            option("1 small bowl", 1, "serving", 100),
            option("1/2 bowl", 0.5, "serving", 75),
            option("1 cup", 1, "cup", 245),
            option("1/2 cup", 0.5, "cup", 122),
            option("1 serving", 1, "serving", 150),
        ];
    }

    if (containsAny(name, ["paneer"])) {
        return [
            option("1 bowl", 1, "serving", 100),
            option("1 small bowl", 1, "serving", 75),
            option("1/2 bowl", 0.5, "serving", 50),
            option("1 cup cubes", 1, "cup", 120),
            option("1 piece", 1, "piece", 25),
            option("4 pieces", 4, "piece", 100),
            option("1 serving", 1, "serving", 100),
        ];
    }

    if (containsAny(name, ["chutney", "pickle"])) {
        return [
            option("1 tbsp", 1, "tbsp", 15),
            option("1 tsp", 1, "tsp", 5),
            option("2 tbsp", 2, "tbsp", 30),
            option("1 serving", 1, "serving", 20),
            option("1/2 serving", 0.5, "serving", 10),
        ];
    }

    if (containsAny(name, ["egg bhurji", "egg"])) {
        return [
            option("1 serving", 1, "serving", 100),
            option("1/2 serving", 0.5, "serving", 50),
            option("1 bowl", 1, "serving", 100),
            option("1/2 bowl", 0.5, "serving", 50),
            option("1 egg portion", 1, "serving", 60),
            option("2 egg portion", 1, "serving", 120),
        ];
    }

    if (containsAny(name, ["tikka", "tandoori chicken", "bratwurst"])) {
        return [
            option("1 piece", 1, "piece", 50),
            option("1 small piece", 1, "piece", 35),
            option("1 large piece", 1, "piece", 75),
            option("2 pieces", 2, "piece", 100),
            option("1 serving", 1, "serving", 150),
            option("1/2 serving", 0.5, "serving", 75),
        ];
    }

    if (containsAny(name, ["fry", "butter chicken", "chettinad"])) {
        return bowlOptions(150);
    }

    if (containsAny(name, ["dal", "sambar", "rasam", "curry", "masala", "sabzi", "saag", "bharta", "korma", "kofta", "stew", "avial", "undhiyu", "raita", "kadhi", "chole", "rajma", "lobia", "chana", "aloo", "gobi", "matar", "beans", "poriyal", "pariyal", "bhaji"])) {
        return bowlOptions(150);
    }

    if (containsAny(name, ["sandwich", "roll", "momos"])) {
        return pieceOptions(name.includes("momos") ? 30 : 120);
    }

    if (containsAny(name, ["pakora", "samosa", "kachori", "vada", "tikki", "dhokla", "khandvi", "puri", "poori", "bhatura", "papad"])) {
        return pieceOptions(50);
    }

    if (containsAny(name, ["laddu", "barfi", "katli", "jamun", "jalebi", "peda", "modak", "mysore pak", "rasgulla", "chikki", "halwa", "kheer", "payasam", "shrikhand", "soan papdi"])) {
        return pieceOptions(name.includes("halwa") || name.includes("kheer") || name.includes("payasam") || name.includes("shrikhand") ? 100 : 40);
    }

    if (containsAny(name, ["chips", "chivda", "namkeen", "mixture", "crackers", "cookies", "chatka"])) {
        return [
            option("1 packet", 1, "packet", 30),
            option("1 small packet", 1, "packet", 20),
            option("1 large packet", 1, "packet", 60),
            option("1 handful", 1, "serving", 25),
            option("1 bowl", 1, "serving", 40),
            option("1/2 packet", 0.5, "packet", 15),
        ];
    }

    if (category === "fruits") {
        return [
            option("1 bowl", 1, "serving", 140),
            option("1 small bowl", 1, "serving", 90),
            option("1 large bowl", 1, "serving", 190),
            option("1/2 bowl", 0.5, "serving", 70),
            option("1 cup", 1, "cup", 150),
            option("1/2 cup", 0.5, "cup", 75),
        ];
    }

    if (category === "sweets" || category === "snacks") {
        return pieceOptions(40);
    }

    return [option("1 serving", 1, "serving", 100), option("1/2 serving", 0.5, "serving", 50)];
};

const isNaturalLabel = (label) => !/^\d+(\.\d+)?\s*g$/i.test(label.trim());

const GENERATED_LABELS = [
    "1 bowl",
    "1 small bowl",
    "1 large bowl",
    "1/2 bowl",
    "1 serving",
    "1/2 serving",
    "1 glass",
    "1 small glass",
    "1 large glass",
    "1/2 glass",
    "1 cup",
    "1 small cup",
    "1 large cup",
    "1 cup cubes",
    "1/2 cup",
    "1 bottle",
    "1 tbsp",
    "2 tbsp",
    "1 tsp",
    "1 piece",
    "1 small piece",
    "1 large piece",
    "1/2 piece",
    "2 pieces",
    "4 pieces",
    "1 packet",
    "1 small packet",
    "1 large packet",
    "1/2 packet",
    "1 handful",
    "1 egg portion",
    "2 egg portion",
];

const cleanupGeneratedOptions = async (client, foodId, expectedOptions) => {
    const expectedLabels = expectedOptions.map((item) => item.label.toLowerCase());
    const deleted = await client.query(
        `delete from food_serving_options
         where food_id = $1
           and lower(label) = any($2::text[])
           and not (lower(label) = any($3::text[]))`,
        [foodId, GENERATED_LABELS, expectedLabels],
    );

    return deleted.rowCount ?? 0;
};

const upsertOption = async (client, foodId, servingOption, isDefault) => {
    const existing = await client.query(
        `select id from food_serving_options where food_id = $1 and lower(label) = lower($2) limit 1`,
        [foodId, servingOption.label],
    );

    if (existing.rowCount > 0) {
        await client.query(
            `update food_serving_options
             set quantity = $1, unit = $2, gram_weight = $3, is_default = case when $4 then true else is_default end, updated_at = now()
             where id = $5`,
            [servingOption.quantity, servingOption.unit, servingOption.gramWeight, isDefault, existing.rows[0].id],
        );
        return false;
    }

    await client.query(
        `insert into food_serving_options (food_id, label, quantity, unit, gram_weight, is_default)
         values ($1, $2, $3, $4, $5, $6)`,
        [foodId, servingOption.label, servingOption.quantity, servingOption.unit, servingOption.gramWeight, isDefault],
    );
    return true;
};

const patchNutrients = async (client) => {
    await client.query(
        `update food_storage
         set nutrients = jsonb_set(
             jsonb_set(nutrients, '{macro}', '{"calories":78,"protein":6.3,"carbs":0.6,"fat":5.3,"fiber":0,"sugar":0}'::jsonb, true),
             '{micro}', '{"cholesterol":186,"sodium":62,"potassium":63,"calcium":25,"iron":0.6,"vitaminA":75,"vitaminC":0,"vitaminD":1.1,"vitaminB12":0.6}'::jsonb, true
         ),
         updated_at = now()
         where lower(food_name) = 'boiled egg'
           and (nutrients->'micro' is null or nutrients->'micro' = '{}'::jsonb)`,
    );

    await client.query(
        `update food_storage
         set nutrients = jsonb_set(
             jsonb_set(nutrients, '{macro}', '{"calories":212,"protein":18,"carbs":8,"fat":12,"fiber":0,"sugar":0}'::jsonb, true),
             '{micro}', '{"cholesterol":65,"sodium":420,"potassium":300,"calcium":25,"iron":1,"vitaminA":25,"vitaminC":0,"vitaminD":3,"vitaminB12":2}'::jsonb, true
         ),
         updated_at = now()
         where lower(food_name) = 'fish fry'
           and (
             nutrients->'micro' is null
             or nutrients->'micro' = '{}'::jsonb
             or coalesce((nutrients->'macro'->>'fat')::numeric, 0) = 0
           )`,
    );
};

const run = async () => {
    const client = await pool.connect();

    try {
        await client.query("begin");
        await patchNutrients(client);

        const { rows: foods } = await client.query(
            `select f.food_id, f.food_name, f.food_category,
                    coalesce(json_agg(json_build_object('label', o.label, 'isDefault', o.is_default)) filter (where o.id is not null), '[]') as options
             from food_storage f
             left join food_serving_options o on o.food_id = f.food_id
             group by f.food_id
             order by lower(f.food_name)`,
        );

        let inserted = 0;
        let updatedDefaults = 0;
        let removedStaleLabels = 0;

        for (const food of foods) {
            const existingOptions = food.options ?? [];
            const servingOptions = getOptionsForFood(food);
            const currentDefault = existingOptions.find((item) => item.isDefault);
            const expectedDefaultLabel = servingOptions[0]?.label.toLowerCase();
            const shouldReplaceDefault = !currentDefault
                || !isNaturalLabel(currentDefault.label)
                || currentDefault.label.toLowerCase() !== expectedDefaultLabel;

            if (shouldReplaceDefault) {
                await client.query("update food_serving_options set is_default = false where food_id = $1", [food.food_id]);
                updatedDefaults += 1;
            }

            removedStaleLabels += await cleanupGeneratedOptions(client, food.food_id, servingOptions);

            for (const [index, servingOption] of servingOptions.entries()) {
                const created = await upsertOption(client, food.food_id, servingOption, shouldReplaceDefault && index === 0);
                if (created) {
                    inserted += 1;
                }
            }
        }

        await client.query("commit");

        console.log(JSON.stringify({
            foodsProcessed: foods.length,
            servingOptionsInserted: inserted,
            staleGeneratedLabelsRemoved: removedStaleLabels,
            defaultsNormalized: updatedDefaults,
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
