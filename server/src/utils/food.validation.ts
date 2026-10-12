import { z } from "zod";

export const servingUnitSchema = z.enum([
    "g",
    "kg",
    "oz",
    "lb",
    "ml",
    "l",
    "fl_oz",
    "cup",
    "tbsp",
    "tsp",
    "piece",
    "slice",
    "serving",
    "scoop",
    "packet",
]);

export const foodCategoryValues = [
    "fruits",
    "vegetables",
    "meat",
    "dairy",
    "grains",
    "beverages",
    "snacks",
    "sweets",
    "fast_food",
    "other",
] as const;
// ----------------------
// Nutrients (reusable)
// ----------------------
const macroSchema = z.object({
    calories: z.number().min(0),
    protein: z.number().min(0),
    carbs: z.number().min(0),
    fat: z.number().min(0),
    fiber: z.number().min(0).optional(),
    sugar: z.number().min(0).optional(),
    saturatedFat: z.number().min(0).optional(),
    transFat: z.number().min(0).optional(),
});

const microSchema = z.object({
    cholesterol: z.number().min(0).optional(),
    sodium: z.number().min(0).optional(),
    potassium: z.number().min(0).optional(),
    calcium: z.number().min(0).optional(),
    iron: z.number().min(0).optional(),
    vitaminA: z.number().min(0).optional(),
    vitaminC: z.number().min(0).optional(),
    vitaminD: z.number().min(0).optional(),
    vitaminB12: z.number().min(0).optional(),
});

const nutrientsSchema = z.object({
    macro: macroSchema,
    micro: microSchema,
});

const diaryNutrientsSnapshotSchema = nutrientsSchema.extend({
    name: z.string().trim().min(1).max(100).optional(),
    ingredients: z.array(z.object({
        name: z.string().trim().min(1).max(100),
        quantity: z.number().positive(),
        unit: servingUnitSchema,
    })).max(50).optional(),
});

// ----------------------
// foodDiary
// ----------------------
export const insertFoodDiarySchema = z.object({
    foodId: z.string().uuid().optional(),
    mealType: z.enum(["breakfast", "lunch", "dinner", "snack"]),
    diaryDate: z.string().date(),
    quantity: z.number().positive(),
    unit: servingUnitSchema.default("g"),
    servingOptionId: z.string().uuid().optional(),
    calculatedGrams: z.number().positive().optional(),
    calories: z.number().min(0),
    protein: z.number().min(0),
    carbs: z.number().min(0),
    fat: z.number().min(0),
    nutrientsSnapshot: diaryNutrientsSnapshotSchema,
});

export const updateFoodDiarySchema = insertFoodDiarySchema.partial().refine(
    (data) => Object.keys(data).length > 0,
    { message: "At least one field is required" }
);

// ----------------------
// userNutritionGoals
// ----------------------
// Per-nutrient overrides of the app-wide daily targets. An omitted key keeps
// whatever the user had; an explicit null clears the override and puts that
// nutrient back on the default.
const nutrientTargetOverride = z.number().positive().nullable().optional();

const nutrientTargetsSchema = z.object({
    fiber: nutrientTargetOverride,
    sugar: nutrientTargetOverride,
    saturatedFat: nutrientTargetOverride,
    transFat: nutrientTargetOverride,
    cholesterol: nutrientTargetOverride,
    sodium: nutrientTargetOverride,
    potassium: nutrientTargetOverride,
    calcium: nutrientTargetOverride,
    iron: nutrientTargetOverride,
    vitaminA: nutrientTargetOverride,
    vitaminC: nutrientTargetOverride,
    vitaminD: nutrientTargetOverride,
    vitaminB12: nutrientTargetOverride,
});

export const insertNutritionGoalSchema = z.object({
    calories: z.number().positive(),
    protein: z.number().min(0).optional(),
    carbs: z.number().min(0).optional(),
    fat: z.number().min(0).optional(),
    nutrientTargets: nutrientTargetsSchema.optional(),
    effectiveDate: z.string().date(),
});

export const setCalorieGoalSchema = z.object({
    calories: z.number().positive(),
    protein: z.number().min(0).optional(),
    carbs: z.number().min(0).optional(),
    fat: z.number().min(0).optional(),
    nutrientTargets: nutrientTargetsSchema.optional(),
    effectiveDate: z.string().date(),
});

export const updateNutritionGoalSchema = insertNutritionGoalSchema.partial().refine(
    (data) => Object.keys(data).length > 0,
    { message: "At least one field is required" }
);

// ----------------------
// Types
// ----------------------
export type InsertFoodDiary = z.infer<typeof insertFoodDiarySchema>;
export type UpdateFoodDiary = z.infer<typeof updateFoodDiarySchema>;
export type InsertNutritionGoal = z.infer<typeof insertNutritionGoalSchema>;

