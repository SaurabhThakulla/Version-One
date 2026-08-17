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

/**
 * The extended nutrients a user can set their own daily target for, beyond
 * calories and the three headline macros. `group` mirrors where the nutrient
 * lives in a food's snapshot, which is also how the goal sheet lays them out.
 */
export const NUTRIENT_GOAL_FIELDS: ReadonlyArray<{
    key: GlobalDailyNutrientTargetKey;
    label: string;
    unit: string;
    group: "macro" | "micro";
}> = Object.freeze([
    { key: "fiber", label: "Fiber", unit: "g", group: "macro" },
    { key: "sugar", label: "Sugar", unit: "g", group: "macro" },
    { key: "saturatedFat", label: "Sat fat", unit: "g", group: "macro" },
    { key: "transFat", label: "Trans fat", unit: "g", group: "macro" },
    { key: "cholesterol", label: "Cholesterol", unit: "mg", group: "micro" },
    { key: "sodium", label: "Sodium", unit: "mg", group: "micro" },
    { key: "potassium", label: "Potassium", unit: "mg", group: "micro" },
    { key: "calcium", label: "Calcium", unit: "mg", group: "micro" },
    { key: "iron", label: "Iron", unit: "mg", group: "micro" },
    { key: "vitaminA", label: "Vitamin A", unit: "mcg", group: "micro" },
    { key: "vitaminC", label: "Vitamin C", unit: "mg", group: "micro" },
    { key: "vitaminD", label: "Vitamin D", unit: "mcg", group: "micro" },
    { key: "vitaminB12", label: "Vitamin B12", unit: "mcg", group: "micro" },
]);

export type NutrientGoalOverrides = Partial<
    Record<GlobalDailyNutrientTargetKey, number | null>
>;
