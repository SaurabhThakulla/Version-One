// App-wide daily targets for nutrients that users cannot customize in
// onboarding or the Meal Log. Keep these values independent from legacy
// per-user nutrition-goal columns so every account uses the same limits.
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
