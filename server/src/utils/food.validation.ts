import { z } from "zod";
const gramsUnitSchema = z.literal("g");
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
});

const microSchema = z.object({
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

// ----------------------
// FoodStorage
// ----------------------
export const insertFoodSchema = z.object({
    name: z.string().trim().min(1).max(100),
    brandname: z.string().trim().max(100).optional(),
    img: z.string().url().optional(),
    barcode: z.string().trim().min(1).max(50).optional(),
    foodCategory: z.enum(["fruits", "vegetables", "meat", "dairy", "grains", "beverages", "snacks", "sweets", "fast_food", "other"]).default("other"),
    visibility: z.enum(["private", "public"]).default("private"),
    nutrients: nutrientsSchema,
    servingUnit: gramsUnitSchema.default("g"),
    servingSize: z.number().positive(),
});

export const updateFoodSchema = insertFoodSchema.partial().refine(
    (data) => Object.keys(data).length > 0,
    { message: "At least one field is required" }
);

// ----------------------
// foodDiary
// ----------------------
export const insertFoodDiarySchema = z.object({
    foodId: z.string().uuid().optional(),
    mealType: z.enum(["breakfast", "lunch", "dinner", "snack"]),
    diaryDate: z.string().date(),
    quantity: z.number().positive(),
    unit: gramsUnitSchema.default("g"),
    calories: z.number().min(0),
    protein: z.number().min(0),
    carbs: z.number().min(0),
    fat: z.number().min(0),
    nutrientsSnapshot: nutrientsSchema,
});

export const updateFoodDiarySchema = insertFoodDiarySchema.partial().refine(
    (data) => Object.keys(data).length > 0,
    { message: "At least one field is required" }
);

// ----------------------
// customMeals
// ----------------------
export const insertCustomMealSchema = z.object({
    name: z.string().trim().min(1).max(100),
    description: z.string().trim().max(500).optional().default(""),
});

export const updateCustomMealSchema = insertCustomMealSchema.partial().refine(
    (data) => data.name !== undefined || data.description !== undefined,
    { message: "At least one field is required" }
);

// ----------------------
// customMealItems
// ----------------------
export const insertCustomMealItemSchema = z.object({
    foodId: z.string().uuid(),
    quantity: z.number().positive(),
    unit: gramsUnitSchema.default("g"),
});

export const updateCustomMealItemSchema = insertCustomMealItemSchema.partial().refine(
    (data) => data.foodId !== undefined || data.quantity !== undefined || data.unit !== undefined,
    { message: "At least one field is required" }
);

// ----------------------
// userNutritionGoals
// ----------------------
export const insertNutritionGoalSchema = z.object({
    calories: z.number().positive(),
    protein: z.number().min(0),
    carbs: z.number().min(0),
    fat: z.number().min(0),
    fiber: z.number().min(0).optional(),
    sugar: z.number().min(0).optional(),
    effectiveDate: z.string().date(),
});

export const setCalorieGoalSchema = z.object({
    calories: z.number().positive(),
    effectiveDate: z.string().date(),
});

export const updateNutritionGoalSchema = insertNutritionGoalSchema.partial().refine(
    (data) => Object.keys(data).length > 0,
    { message: "At least one field is required" }
);

// ----------------------
// Types
// ----------------------
export type InsertFood = z.infer<typeof insertFoodSchema>;
export type UpdateFood = z.infer<typeof updateFoodSchema>;
export type InsertFoodDiary = z.infer<typeof insertFoodDiarySchema>;
export type UpdateFoodDiary = z.infer<typeof updateFoodDiarySchema>;
export type InsertCustomMeal = z.infer<typeof insertCustomMealSchema>;
export type UpdateCustomMeal = z.infer<typeof updateCustomMealSchema>;
export type InsertCustomMealItem = z.infer<typeof insertCustomMealItemSchema>;
export type InsertNutritionGoal = z.infer<typeof insertNutritionGoalSchema>;

