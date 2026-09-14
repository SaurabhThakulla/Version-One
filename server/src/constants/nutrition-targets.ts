// App-wide daily targets for the extended nutrients. These are the defaults:
// a user who sets their own value for one of these in the Meal Log goal sheet
// gets that instead (see resolveNutrientTargets), and everyone else keeps these.
export const GLOBAL_DAILY_NUTRIENT_TARGETS = Object.freeze({
    fiber: 30,
    sugar: 50,
    saturatedFat: 20,
    transFat: 2,
    cholesterol: 300,
    sodium: 2300,
    potassium: 3500,
    calcium: 1000,
    iron: 18,
    vitaminA: 900,
    vitaminC: 90,
    vitaminD: 20,
    vitaminB12: 2.4,
});

export type GlobalDailyNutrientTargetKey = keyof typeof GLOBAL_DAILY_NUTRIENT_TARGETS;

export const GLOBAL_MACRO_TARGET_SHARES = Object.freeze({
    Protein: 30,
    Carbs: 40,
    Fats: 30,
});

export const USER_EDITABLE_NUTRITION_GOAL_KEYS = Object.freeze([
    "calories",
    "protein",
    "carbs",
    "fat",
] as const);

export const NUTRIENT_TARGET_KEYS = Object.freeze(
    Object.keys(GLOBAL_DAILY_NUTRIENT_TARGETS) as GlobalDailyNutrientTargetKey[]
);

export type DailyNutrientTargets = Record<GlobalDailyNutrientTargetKey, number>;

/**
 * The targets actually in force for a user on a given day: their own value for
 * a nutrient when they set one, the app-wide default otherwise. The columns on
 * user_nutrition_goals are named after the target keys, so a stored override is
 * read straight off the goal row.
 */
export const resolveNutrientTargets = (
    goal: Partial<Record<GlobalDailyNutrientTargetKey, string | number | null>> | null | undefined
): DailyNutrientTargets => {
    const targets = { ...GLOBAL_DAILY_NUTRIENT_TARGETS } as DailyNutrientTargets;

    NUTRIENT_TARGET_KEYS.forEach((key) => {
        const stored = goal?.[key];
        if (stored === null || stored === undefined) {
            return;
        }

        const value = Number(stored);
        if (Number.isFinite(value) && value > 0) {
            targets[key] = value;
        }
    });

    return targets;
};
