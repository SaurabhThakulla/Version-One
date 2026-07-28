// Offline fallback for the backend's app-wide daily nutrient targets.
// User-editable calorie and macro goals remain personalized.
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
export type GlobalDailyNutrientTargets = Readonly<
    Record<GlobalDailyNutrientTargetKey, number>
>;

export const GLOBAL_MACRO_TARGET_SHARES: Readonly<Record<string, number>> = Object.freeze({
    Protein: 30,
    Carbs: 40,
    Fats: 30,
});
