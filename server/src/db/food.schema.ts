import { pgTable, uuid, text, timestamp, jsonb, pgEnum, numeric, date, boolean, integer } from "drizzle-orm/pg-core";
import { users } from "./schema.js";
import { index } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

export const source = pgEnum("source", ["admin", "user", "open_food_facts"]);
export const status = pgEnum("food_status", ["verified", "rejected", "pending"]);
export const visibility = pgEnum("food_visibility", ["private", "public"]);
export const servingUnit = pgEnum("serving_unit", ["g", "kg", "oz", "lb", "ml", "l", "fl_oz", "cup", "tbsp", "tsp", "piece", "slice", "serving", "scoop", "packet"]);
export const foodCategory = pgEnum("food_category", ["fruits", "vegetables", "meat", "dairy", "grains", "beverages", "snacks", "sweets", "fast_food", "other"]);
export const mealType = pgEnum("meal_type", ["breakfast","lunch","dinner","snack",]);
export const mealScanStatus = pgEnum("meal_scan_status", ["pending", "success", "failed"]);
export const mealScanProvider = pgEnum("meal_scan_provider", ["gemini", "groq", "openrouter", "codecraft", "mistral"]);
type Nutrients = {
    macro: {
        calories: number;
        protein: number;
        carbs: number;
        fat: number;
        fiber?: number | undefined;
        sugar?: number | undefined;
        saturatedFat?: number | undefined;
        transFat?: number | undefined;
    };

    micro: {
        cholesterol?: number | undefined;
        sodium?: number | undefined;
        potassium?: number | undefined;
        calcium?: number | undefined;
        iron?: number | undefined;
        vitaminA?: number | undefined;
        vitaminC?: number | undefined;
        vitaminD?: number | undefined;
        vitaminB12?: number | undefined;
    };
};

type NutritionSource = {
    provider: "open_food_facts" | "usda_fdc" | "ifct" | "admin_estimate" | "user_entered" | "unknown";
    status: "trusted_source_synced" | "trusted_source_incomplete" | "traceable_needs_compare" | "estimated" | "user_entered_needs_verification" | "needs_source_check" | "source_unavailable";
    sourceId?: string | undefined;
    sourceUrl?: string | undefined;
    checkedAt?: string | undefined;
    importedAt?: string | undefined;
    notes?: string[] | undefined;
    fields?: Record<string, {
        provider: string;
        sourceKey?: string | undefined;
        checkedAt: string;
        status: "synced" | "matched" | "source_missing" | "left_unchanged";
    }> | undefined;
};

export const FoodStorage = pgTable("food_storage",{
    id: uuid("food_id").primaryKey().defaultRandom(),
    name: text("food_name").notNull(),
    brandname: text("brand_name"),
    barcode: text("barcode").unique(),
    foodCategory: foodCategory("food_category").default("other"),
    source: source("source").default("admin").notNull(),
    verification: status("verification").default("pending").notNull(),
    createdBy: uuid("created_by").references(() => users.id,{onDelete:"cascade"}).notNull(),
    visibility: visibility("visibility").default("private").notNull(),
    nutrients: jsonb("nutrients").$type<Nutrients>().notNull(),
    nutritionSource: jsonb("nutrition_source").$type<NutritionSource>(),
    servingUnit: servingUnit("serving_unit").default("g").notNull(),
    servingSize: numeric("serving_size").notNull(),
    verificationRewardedAt: timestamp("verification_rewarded_at"),
    verificationRewardXp: integer("verification_reward_xp").default(0).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),  
}, (t) => [
    index("foodstorage_name_category_idx").on(t.name, t.foodCategory),
    index("foodstorage_barcode_idx").on(t.barcode),
    index("foodstorage_createdby_idx").on(t.createdBy),
    index("foodstorage_visibility_verification_idx").on(t.visibility, t.verification),
]);

export const foodServingOptions = pgTable("food_serving_options", {
    id: uuid("id").primaryKey().defaultRandom(),
    foodId: uuid("food_id")
        .references(() => FoodStorage.id, { onDelete: "cascade" })
        .notNull(),
    label: text("label").notNull(),
    quantity: numeric("quantity").notNull(),
    unit: servingUnit("unit").notNull(),
    gramWeight: numeric("gram_weight").notNull(),
    isDefault: boolean("is_default").default(false).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
    index("foodservingoptions_foodid_idx").on(t.foodId),
]);

export const foodDiary = pgTable("food_diary", {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    foodId: uuid("food_id").references(() => FoodStorage.id, { onDelete: "set null" }),
    servingOptionId: uuid("serving_option_id")
        .references(() => foodServingOptions.id, { onDelete: "set null" }),
    mealType: mealType("meal_type").notNull(),
    diaryDate: date("diary_date").notNull(),
    quantity: numeric("quantity").notNull(),
    unit: servingUnit("unit").notNull(), 
    calculatedGrams: numeric("calculated_grams"),
    calories: numeric("calories").notNull(),
    protein: numeric("protein").notNull(),
    carbs: numeric("carbs").notNull(),
    fat: numeric("fat").notNull(),
    nutrientsSnapshot: jsonb("nutrients_snapshot").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
    index("fooddiary_userid_diarydate_idx").on(t.userId, t.diaryDate),
    index("fooddiary_userid_mealtype_idx").on(t.userId, t.mealType),
    index("fooddiary_foodid_idx").on(t.foodId),
    index("fooddiary_userid_diarydate_mealtype_idx").on(t.userId, t.diaryDate, t.mealType),
]);

export const customMeals = pgTable("custom_meals", {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    name: text("name").notNull(),
    description: text("description"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
    index("custommeal_userid_idx").on(t.userId),
]);

export const customMealItems = pgTable("custom_meal_items", {
    id: uuid("id").primaryKey().defaultRandom(),
    mealId: uuid("meal_id").references(() => customMeals.id, { onDelete: "cascade" }).notNull(),
    foodId: uuid("food_id").references(() => FoodStorage.id, { onDelete: "cascade" }).notNull(),
    servingOptionId: uuid("serving_option_id")
        .references(() => foodServingOptions.id, { onDelete: "set null" }),
    quantity: numeric("quantity").notNull(),
    unit: servingUnit("unit").notNull(),
    calculatedGrams: numeric("calculated_grams"),
}, (t) => [
    index("custommealitems_mealid_idx").on(t.mealId),
]);

export const customMealsRelations = relations(customMeals, ({ many }) => ({
    items: many(customMealItems),
}));

export const customMealItemsRelations = relations(customMealItems, ({ one }) => ({
    meal: one(customMeals, {
        fields: [customMealItems.mealId],
        references: [customMeals.id],
    }),
    food: one(FoodStorage, {
        fields: [customMealItems.foodId],
        references: [FoodStorage.id],
    }),
    servingOption: one(foodServingOptions, {
        fields: [customMealItems.servingOptionId],
        references: [foodServingOptions.id],
    }),
}));

export const foodServingOptionsRelations = relations(foodServingOptions, ({ one }) => ({
    food: one(FoodStorage, {
        fields: [foodServingOptions.foodId],
        references: [FoodStorage.id],
    }),
}));

export const userNutritionGoals = pgTable("user_nutrition_goals", {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    calories: numeric("calories").notNull(),
    protein: numeric("protein").notNull(),
    carbs: numeric("carbs").notNull(),
    fat: numeric("fat").notNull(),
    // Per-user overrides for the extended nutrient targets. NULL means "use the
    // app-wide default" from GLOBAL_DAILY_NUTRIENT_TARGETS, so a user only
    // stores the ones they actually care to change.
    fiber: numeric("fiber"),
    sugar: numeric("sugar"),
    saturatedFat: numeric("saturated_fat"),
    transFat: numeric("trans_fat"),
    cholesterol: numeric("cholesterol"),
    sodium: numeric("sodium"),
    potassium: numeric("potassium"),
    calcium: numeric("calcium"),
    iron: numeric("iron"),
    vitaminA: numeric("vitamin_a"),
    vitaminC: numeric("vitamin_c"),
    vitaminD: numeric("vitamin_d"),
    vitaminB12: numeric("vitamin_b12"),
    effectiveDate: date("effective_date").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
    index("nutritiongoals_userid_idx").on(t.userId),
    index("nutritiongoals_userid_effectivedate_idx").on(t.userId, t.effectiveDate),
]);

export const mealScans = pgTable("meal_scans", {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    imageUrl: text("image_url"),
    status: mealScanStatus("status").default("pending").notNull(),
    aiProvider: mealScanProvider("ai_provider").notNull(),
    rawAiResponse: jsonb("raw_ai_response"),
    parsedResult: jsonb("parsed_result"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (t) => [
    index("mealscans_userid_idx").on(t.userId),
    index("mealscans_userid_createdat_idx").on(t.userId, t.createdAt),
]);

// One row per successful text food scan ("1 roti wheat" -> nutrition). Its only
// job is to enforce a per-user daily cap separate from photo meal scans, so it
// stays deliberately minimal. Applied via a manual migration (see
// migrations-manual), not the auto-migrator, to match the deployment workflow.
export const aiTextScans = pgTable("ai_text_scans", {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }).notNull(),
    // timestamptz so the per-UTC-day count is correct no matter the database
    // session timezone (a plain `timestamp` stores local wall-clock, which
    // silently breaks the daily window when the DB runs in a non-UTC zone).
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
    index("ai_text_scans_userid_createdat_idx").on(t.userId, t.createdAt),
]);
