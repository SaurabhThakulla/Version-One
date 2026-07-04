import "dotenv/config";

import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const masterSections = [
    ["fruits", "Apple, Banana, Mango, Orange, Sweet Lime (Mosambi), Guava, Papaya, Watermelon, Muskmelon (Cantaloupe), Pineapple, Grapes (Green), Grapes (Black), Pomegranate, Pear, Peach, Plum, Kiwi, Strawberry, Blueberry, Cherry, Lychee, Jackfruit, Coconut, Custard Apple (Sitaphal), Sapota (Chikoo), Indian Gooseberry (Amla), Jamun (Java Plum), Wood Apple (Bael), Dragon Fruit, Avocado, Fig (Fresh), Mulberry, Raspberry, Blackberries, Passion Fruit, Star Fruit (Kamrakh), Tamarind, Dates (Fresh), Falsa, Karonda, Ber (Indian Jujube), Longan, Pomelo, Mandarin (Kinnow), Lemon, Sugar Apple, Water Apple, Velvet Apple, Elephant Apple, Hog Plum (Amra), Apricot, Cranberry, Persimmon, Rambutan, Red Banana"],
    ["vegetables", "Potato, Onion, Tomato, Carrot, Cabbage, Cauliflower, Spinach, Fenugreek Leaves (Methi), Coriander Leaves, Mint Leaves, Green Chili, Capsicum (Green Bell Pepper), Red Bell Pepper, Yellow Bell Pepper, Cucumber, Beetroot, Radish, Brinjal (Eggplant), Okra (Lady Finger/Bhindi), Bottle Gourd (Lauki), Ridge Gourd (Turai), Bitter Gourd (Karela), Snake Gourd, Ash Gourd, Pumpkin, Drumstick (Moringa Pods), Ivy Gourd (Tindora/Kovakkai), Pointed Gourd (Parwal), Sponge Gourd, Raw Banana (Plantain), Raw Papaya, Sweet Potato, Yam (Suran/Elephant Foot Yam), Colocasia (Arbi/Taro Root), Turnip, Green Peas, French Beans, Cluster Beans (Guar), Broad Beans, Cowpea Beans (Lobia Beans), Corn (Sweet Corn), Mushroom, Spring Onion, Garlic, Ginger, Curry Leaves, Celery, Lettuce, Broccoli, Zucchini, Kale, Mustard Leaves (Sarson), Amaranth Leaves, Parsley, Leek, Asparagus, Bok Choy, Brussels Sprouts, Lotus Stem, Banana Flower"],
    ["grains", "White Rice, Brown Rice, Basmati Rice, Red Rice, Black Rice, Parboiled Rice, Wheat, Whole Wheat Flour (Atta), Refined Wheat Flour (Maida), Semolina (Sooji/Rava), Broken Wheat (Dalia), Barley (Jau), Oats, Rolled Oats, Steel-Cut Oats, Corn (Maize), Cornmeal, Pearl Millet (Bajra), Finger Millet (Ragi), Sorghum (Jowar), Foxtail Millet (Kangni), Little Millet (Kutki), Kodo Millet, Barnyard Millet (Sanwa), Proso Millet (Cheena), Browntop Millet, Quinoa, Buckwheat (Kuttu), Amaranth (Rajgira), Rye, Flattened Rice (Poha), Puffed Rice (Murmura), Rice Flour, Millet Flour, Couscous"],
    ["grains", "Chickpeas (Kabuli Chana), Black Chickpeas (Kala Chana), Green Gram (Whole Moong), Black Gram (Whole Urad), Pigeon Pea (Toor/Arhar), Red Lentil (Whole Masoor), Bengal Gram, Kidney Beans (Rajma), Black-Eyed Peas (Lobia/Chawli), Horse Gram (Kulthi), Moth Beans (Matki), Cowpea, Soybeans, Field Beans (Hyacinth Beans/Val), Lima Beans (Double Beans), Dry Green Peas, Dry White Peas, Dry Yellow Peas, Fava Beans (Broad Beans), Adzuki Beans, Navy Beans, Pinto Beans, Cranberry Beans (Borlotti), Black Beans, Mixed Pulses, Green Lentils, Split Green Gram, Split Black Gram With Skin, Split Chickpeas, Mixed Sprouts"],
    ["grains", "Toor Dal (Arhar/Pigeon Pea), Moong Dal (Split Yellow), Whole Green Moong, Masoor Dal (Red Lentil), Whole Masoor (Brown Lentil), Chana Dal (Split Bengal Gram), Whole Bengal Gram (Kala Chana), Kabuli Chana (Chickpeas), Urad Dal (Split Black Gram), Whole Black Gram (Sabut Urad), White Urad Dal (Skinless), Rajma (Kidney Beans), Lobia (Black-Eyed Peas/Cowpeas), Moth Beans (Matki), Horse Gram (Kulthi), Green Peas (Dried), White Peas (Dried), Black-Eyed Beans, Soybeans, Double Beans (Lima Beans), Field Beans (Val Dal/Hyacinth Beans), Dry Fava Beans, Black Chickpeas, Yellow Peas, Mixed Dal"],
    ["dairy", "Cow Milk, Buffalo Milk, Toned Milk, Double Toned Milk, Full Cream Milk, Skimmed Milk, Curd (Dahi), Greek Yogurt, Plain Yogurt, Buttermilk (Chaas), Lassi, Paneer, Cheese, Processed Cheese, Cheddar Cheese, Mozzarella Cheese, Cottage Cheese (Paneer), Butter, White Butter, Ghee, Fresh Cream, Whipping Cream, Malai, Condensed Milk, Evaporated Milk, Milk Powder, Khoya (Mawa), Rabri, Probiotic Curd, Flavored Yogurt"],
    ["snacks", "Almonds, Cashew Nuts, Peanuts, Walnuts, Pistachios, Hazelnuts, Macadamia Nuts, Brazil Nuts, Pecans, Pine Nuts (Chilgoza), Chestnuts, Tiger Nuts, Mixed Nuts, Roasted Peanuts, Peanut Butter, Almond Butter, Cashew Butter, Trail Mix"],
    ["other", "Sunflower Oil, Groundnut (Peanut) Oil, Mustard Oil, Soybean Oil, Rice Bran Oil, Coconut Oil, Sesame Oil (Til Oil), Olive Oil, Canola Oil, Corn Oil, Cottonseed Oil, Safflower Oil, Palm Oil, Avocado Oil, Grapeseed Oil, Flaxseed Oil, Walnut Oil, Almond Oil, Blended Vegetable Oil, Vegetable Oil"],
    ["snacks", "Chia Seeds, Flax Seeds, Pumpkin Seeds, Sunflower Seeds, Sesame Seeds, Watermelon Seeds, Melon Seeds, Hemp Seeds, Poppy Seeds (Khus Khus), Basil Seeds (Sabja), Mustard Seeds, Cumin Seeds, Fennel Seeds, Carom Seeds (Ajwain), Fenugreek Seeds"],
    ["meat", "Whole Egg, Egg White, Egg Yolk, Chicken Breast, Chicken Thigh, Chicken Drumstick, Chicken Liver, Mutton, Lamb, Fish (Rohu), Fish (Pomfret), Fish (Salmon), Fish (Tuna), Prawns, Crab, Duck Egg, Turkey, Lean Beef, Pork, Sardines"],
    ["other", "Turmeric Powder, Red Chili Powder, Coriander Powder, Cumin Powder, Garam Masala, Black Pepper, Rock Salt, Table Salt, Black Salt, Hing (Asafoetida), Cinnamon, Cardamom, Cloves, Bay Leaf, Curry Powder, Mustard Sauce, Tomato Ketchup, Green Chutney, Tamarind Chutney, Soy Sauce, Vinegar, Mayonnaise, Peanut Chutney, Pickle, Lemon Juice"],
    ["sweets", "Sugar, Jaggery, Honey, Brown Sugar, Palm Sugar, Date Syrup, Maple Syrup, Stevia, Rock Candy (Mishri), Coconut Sugar"],
    ["beverages", "Water, Coconut Water, Lemon Water, Tea, Green Tea, Black Coffee, Coffee With Milk, Fresh Orange Juice, Sugarcane Juice, Mango Shake, Banana Shake, Protein Shake, Sattu Drink, Jaljeera, Soda Water"],
];

const normalizeName = (value) => value
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");

const aliasParts = (name) => {
    const aliases = new Set([normalizeName(name)]);
    for (const group of name.matchAll(/\(([^)]*)\)/g)) {
        for (const part of group[1].split(/[\/,]/g)) {
            const normalized = normalizeName(part);
            if (normalized) aliases.add(normalized);
        }
    }
    return aliases;
};

const nutrients = (macro, micro = {}) => ({
    macro: {
        calories: macro.calories,
        protein: macro.protein,
        carbs: macro.carbs,
        fat: macro.fat,
        fiber: macro.fiber ?? 0,
        sugar: macro.sugar ?? 0,
    },
    micro: {
        cholesterol: micro.cholesterol ?? 0,
        sodium: micro.sodium ?? 5,
        potassium: micro.potassium ?? 150,
        calcium: micro.calcium ?? 20,
        iron: micro.iron ?? 0.6,
        vitaminA: micro.vitaminA ?? 0,
        vitaminC: micro.vitaminC ?? 0,
        vitaminD: micro.vitaminD ?? 0,
        vitaminB12: micro.vitaminB12 ?? 0,
    },
});

const profileFor = (name, category) => {
    const n = normalizeName(name);

    if (n.includes("water") && !n.includes("coconut")) return nutrients({ calories: 0, protein: 0, carbs: 0, fat: 0 }, { sodium: 0, potassium: 0, calcium: 0, iron: 0 });
    if (n.includes("oil") || n === "ghee" || n.includes("butter")) return nutrients({ calories: 884, protein: 0, carbs: 0, fat: 100 }, { sodium: 0, potassium: 0, calcium: 0, iron: 0 });
    if (n.includes("sugar") || n.includes("jaggery") || n.includes("honey") || n.includes("syrup") || n.includes("mishri")) return nutrients({ calories: 387, protein: 0, carbs: 100, fat: 0, sugar: 99 }, { sodium: 0, potassium: 2, calcium: 1, iron: 0 });
    if (n.includes("salt")) return nutrients({ calories: 0, protein: 0, carbs: 0, fat: 0 }, { sodium: 38758, potassium: 8 });
    if (n.includes("spice") || n.includes("powder") || n.includes("masala") || n.includes("pepper") || n.includes("cinnamon") || n.includes("cardamom") || n.includes("cloves") || n.includes("hing") || n.includes("bay leaf")) return nutrients({ calories: 280, protein: 10, carbs: 50, fat: 8, fiber: 20 }, { sodium: 50, potassium: 1200, calcium: 250, iron: 8 });
    if (n.includes("chutney") || n.includes("sauce") || n.includes("ketchup") || n.includes("vinegar") || n.includes("pickle") || n.includes("lemon juice")) return nutrients({ calories: 80, protein: 1, carbs: 12, fat: 3, fiber: 1, sugar: 8 }, { sodium: 650, potassium: 140, vitaminC: 10 });
    if (n.includes("egg white")) return nutrients({ calories: 52, protein: 11, carbs: 0.7, fat: 0.2 }, { cholesterol: 0, sodium: 166, potassium: 163 });
    if (n.includes("egg yolk")) return nutrients({ calories: 322, protein: 16, carbs: 3.6, fat: 27 }, { cholesterol: 1085, sodium: 48, vitaminA: 381, vitaminD: 5.4, vitaminB12: 1.9 });
    if (n.includes("egg")) return nutrients({ calories: 143, protein: 13, carbs: 1, fat: 10 }, { cholesterol: 372, sodium: 142, vitaminA: 160, vitaminD: 2, vitaminB12: 0.9 });
    if (category === "meat") return nutrients({ calories: 165, protein: 24, carbs: 0, fat: 7 }, { cholesterol: 75, sodium: 75, potassium: 300, iron: 1, vitaminB12: 1 });
    if (n.includes("milk") || n.includes("yogurt") || n.includes("curd") || n.includes("lassi") || n.includes("buttermilk")) return nutrients({ calories: 61, protein: 3.2, carbs: 4.8, fat: 3.3, sugar: 4.8 }, { cholesterol: 10, sodium: 45, potassium: 150, calcium: 120, vitaminD: 0.1, vitaminB12: 0.4 });
    if (n.includes("paneer") || n.includes("cheese") || n.includes("khoya") || n.includes("cream") || n.includes("rabri")) return nutrients({ calories: 265, protein: 18, carbs: 4, fat: 20, sugar: 2 }, { cholesterol: 60, sodium: 300, potassium: 140, calcium: 480, vitaminA: 250, vitaminB12: 1 });
    if (category === "fruits") return nutrients({ calories: 60, protein: 1, carbs: 15, fat: 0.3, fiber: 2.5, sugar: 10 }, { potassium: 180, calcium: 15, vitaminA: 40, vitaminC: 25 });
    if (category === "vegetables") return nutrients({ calories: 35, protein: 2, carbs: 7, fat: 0.3, fiber: 2.5, sugar: 3 }, { potassium: 250, calcium: 35, iron: 1, vitaminA: 120, vitaminC: 25 });
    if (category === "grains") return nutrients({ calories: 350, protein: 12, carbs: 65, fat: 3, fiber: 8, sugar: 2 }, { potassium: 350, calcium: 45, iron: 3 });
    if (category === "snacks") return nutrients({ calories: 560, protein: 18, carbs: 22, fat: 45, fiber: 8, sugar: 4 }, { potassium: 550, calcium: 120, iron: 3 });
    if (category === "beverages") return nutrients({ calories: 35, protein: 0.5, carbs: 8, fat: 0.1, sugar: 7 }, { sodium: 10, potassium: 80, vitaminC: 8 });
    if (category === "sweets") return nutrients({ calories: 390, protein: 0.5, carbs: 98, fat: 0, sugar: 95 }, { sodium: 5, potassium: 10 });
    return nutrients({ calories: 100, protein: 2, carbs: 18, fat: 2, fiber: 2, sugar: 3 });
};

const servingOptionsFor = (name, category) => {
    const n = normalizeName(name);
    const options = [{ label: "100 g", quantity: 100, unit: "g", gramWeight: 100, isDefault: false }];

    const addDefault = (values) => {
        for (const [index, value] of values.entries()) {
            options.unshift({ ...value, isDefault: index === 0 });
        }
    };

    if (n.includes("oil") || n.includes("ghee") || n.includes("butter") || n.includes("sauce") || n.includes("chutney") || n.includes("pickle") || n.includes("juice") || n.includes("vinegar") || n.includes("powder") || n.includes("salt") || n.includes("masala") || n.includes("spice") || n.includes("pepper") || n.includes("seeds")) {
        addDefault([
            { label: "1 tbsp", quantity: 1, unit: "tbsp", gramWeight: 15 },
            { label: "1 tsp", quantity: 1, unit: "tsp", gramWeight: 5 },
            { label: "1 serving", quantity: 1, unit: "serving", gramWeight: 15 },
        ]);
        return options;
    }

    if (category === "beverages" || n.includes("milk") || n.includes("tea") || n.includes("coffee") || n.includes("shake") || n.includes("water") || n.includes("lassi")) {
        addDefault([
            { label: "1 glass", quantity: 1, unit: "serving", gramWeight: 200 },
            { label: "1 cup", quantity: 1, unit: "cup", gramWeight: 240 },
            { label: "1/2 glass", quantity: 0.5, unit: "serving", gramWeight: 100 },
        ]);
        return options;
    }

    if (category === "fruits") {
        addDefault([
            { label: "1 piece", quantity: 1, unit: "piece", gramWeight: 100 },
            { label: "1 bowl", quantity: 1, unit: "serving", gramWeight: 140 },
            { label: "1/2 bowl", quantity: 0.5, unit: "serving", gramWeight: 70 },
            { label: "1 cup", quantity: 1, unit: "cup", gramWeight: 150 },
        ]);
        return options;
    }

    if (category === "vegetables" || category === "grains" || category === "dairy") {
        addDefault([
            { label: "1 bowl", quantity: 1, unit: "serving", gramWeight: 100 },
            { label: "1/2 bowl", quantity: 0.5, unit: "serving", gramWeight: 50 },
            { label: "1 cup", quantity: 1, unit: "cup", gramWeight: 120 },
            { label: "1 serving", quantity: 1, unit: "serving", gramWeight: 100 },
        ]);
        return options;
    }

    if (category === "meat") {
        addDefault([
            { label: "1 piece", quantity: 1, unit: "piece", gramWeight: 50 },
            { label: "2 pieces", quantity: 2, unit: "piece", gramWeight: 100 },
            { label: "1 serving", quantity: 1, unit: "serving", gramWeight: 100 },
        ]);
        return options;
    }

    addDefault([
        { label: "1 serving", quantity: 1, unit: "serving", gramWeight: 100 },
        { label: "1/2 serving", quantity: 0.5, unit: "serving", gramWeight: 50 },
    ]);
    return options;
};

const parseItems = () => masterSections.flatMap(([category, csv]) => (
    csv.split(", ").map((name) => ({ name, category }))
));

const run = async () => {
    const client = await pool.connect();

    try {
        await client.query("begin");

        const admin = await client.query("select id from users where role = 'admin' order by created_at nulls last limit 1");
        const createdBy = admin.rows[0]?.id;
        if (!createdBy) {
            throw new Error("No admin user found for food master-list inserts");
        }

        const existing = await client.query("select food_name from food_storage");
        const existingNames = new Set();
        for (const row of existing.rows) {
            for (const alias of aliasParts(row.food_name)) {
                existingNames.add(alias);
            }
        }

        const skipped = [];
        const inserted = [];

        for (const item of parseItems()) {
            const aliases = aliasParts(item.name);
            const exists = Array.from(aliases).some((alias) => existingNames.has(alias));
            if (exists) {
                skipped.push(item.name);
                continue;
            }

            const food = await client.query(
                `insert into food_storage (
                    food_name, food_category, source, verification, created_by, visibility,
                    nutrients, serving_unit, serving_size
                 ) values ($1, $2, 'admin', 'verified', $3, 'public', $4, 'g', 100)
                 returning food_id`,
                [item.name, item.category, createdBy, JSON.stringify(profileFor(item.name, item.category))],
            );

            const foodId = food.rows[0].food_id;
            for (const serving of servingOptionsFor(item.name, item.category)) {
                await client.query(
                    `insert into food_serving_options (food_id, label, quantity, unit, gram_weight, is_default)
                     values ($1, $2, $3, $4, $5, $6)`,
                    [foodId, serving.label, serving.quantity, serving.unit, serving.gramWeight, Boolean(serving.isDefault)],
                );
            }

            for (const alias of aliases) {
                existingNames.add(alias);
            }
            inserted.push(item.name);
        }

        await client.query("commit");

        console.log(JSON.stringify({
            masterItems: parseItems().length,
            inserted: inserted.length,
            skippedExisting: skipped.length,
            insertedItems: inserted,
            skippedItems: skipped,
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
