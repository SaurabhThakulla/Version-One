import type {
    FoodDiaryMeal,
    FoodDiaryNutrients,
    FoodDiaryResponse,
    FoodDiaryServingUnit,
    NutritionSummaryResponse,
} from "../api/foodDiary";
import { getSQLiteDb, nowIso } from "./sqlite";
import { GLOBAL_DAILY_NUTRIENT_TARGETS } from "../constants/nutritionTargets";

type MealType = FoodDiaryMeal["mealType"];

export type FoodLogLocalRow = {
    localLogId: string;
    serverLogId: string | null;
    userId: string;
    foodId: string | null;
    localFoodId: string | null;
    servingOptionId: string | null;
    mealType: MealType;
    diaryDate: string;
    quantity: number;
    unit: FoodDiaryServingUnit;
    calculatedGrams: number | null;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    nutrientsSnapshot: string;
    synced: number;
    clientMutationId: string;
    createdAt: string;
    updatedAt: string;
};

type FoodLogNutrientsSnapshot = FoodDiaryNutrients & {
    name?: string;
};

export async function getUnsyncedFoodLogs(userId: string) {
    const db = await getSQLiteDb();

    return db.getAllAsync<FoodLogLocalRow>(
        `SELECT * FROM food_logs_local
        WHERE userId = ? AND synced = 0
        ORDER BY createdAt ASC`,
        [userId]
    );
}

export async function markFoodLogSynced(
    clientMutationId: string,
    serverLogId?: string | null
) {
    const db = await getSQLiteDb();
    const updatedAt = nowIso();

    await db.withTransactionAsync(async () => {
        await db.runAsync(
            `UPDATE food_logs_local
            SET synced = 1,
                serverLogId = COALESCE(?, serverLogId),
                updatedAt = ?
            WHERE clientMutationId = ?`,
            [serverLogId ?? null, updatedAt, clientMutationId]
        );

        await db.runAsync(
            "UPDATE sync_queue SET synced = 1, updatedAt = ? WHERE clientMutationId = ?",
            [updatedAt, clientMutationId]
        );
    });
}

export function toFoodDiaryMeal(row: FoodLogLocalRow): FoodDiaryMeal {
    let parsedName = "Cached food";
    let ingredients: FoodDiaryMeal["ingredients"] = [];
    let nutrientsSnapshot: unknown = {
        macro: {
            calories: row.calories,
            protein: row.protein,
            carbs: row.carbs,
            fat: row.fat,
        },
        micro: {},
    };

    try {
        const parsed = JSON.parse(row.nutrientsSnapshot) as FoodLogNutrientsSnapshot & {
            ingredients?: FoodDiaryMeal["ingredients"];
        };
        parsedName = parsed.name ?? parsedName;
        ingredients = parsed.ingredients ?? [];
        nutrientsSnapshot = parsed;
    } catch {
    }

    return {
        id: row.serverLogId ?? row.localLogId,
        foodId: row.foodId,
        name: parsedName,
        mealType: row.mealType,
        diaryDate: row.diaryDate,
        quantity: row.quantity,
        unit: row.unit,
        servingOptionId: row.servingOptionId,
        calculatedGrams: row.calculatedGrams,
        calories: row.calories,
        proteinGrams: row.protein,
        carbsGrams: row.carbs,
        fatGrams: row.fat,
        ingredients,
        nutrientsSnapshot,
        verification: null,
        isVerified: false,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    };
}

export async function getLocalFoodDiary(userId: string, diaryDate: string) {
    const db = await getSQLiteDb();
    const rows = await db.getAllAsync<FoodLogLocalRow>(
        `SELECT * FROM food_logs_local
        WHERE userId = ? AND diaryDate = ?
        ORDER BY createdAt ASC`,
        [userId, diaryDate]
    );

    return {
        success: true,
        message: "Fetched offline food diary",
        date: diaryDate,
        meals: rows.map(toFoodDiaryMeal),
    } satisfies FoodDiaryResponse;
}

export async function getLocalNutritionSummary(
    userId: string,
    date: string,
    previous?: NutritionSummaryResponse
) {
    const diary = await getLocalFoodDiary(userId, date);

    // Consumed totals come from the local diary; goals aren't stored offline, so
    // carry over the last summary the server returned while online.
    return {
        success: true,
        message: "Fetched offline nutrition summary",
        date,
        caloriesConsumed: diary.meals.reduce((sum, meal) => sum + meal.calories, 0),
        calorieGoal: previous?.calorieGoal ?? 0,
        proteinGrams: diary.meals.reduce((sum, meal) => sum + meal.proteinGrams, 0),
        carbsGrams: diary.meals.reduce((sum, meal) => sum + meal.carbsGrams, 0),
        fatGrams: diary.meals.reduce((sum, meal) => sum + meal.fatGrams, 0),
        proteinGoal: previous?.proteinGoal ?? 0,
        carbsGoal: previous?.carbsGoal ?? 0,
        fatGoal: previous?.fatGoal ?? 0,
        saturatedFatGoal: previous?.saturatedFatGoal,
        transFatGoal: previous?.transFatGoal,
        cholesterolGoal: previous?.cholesterolGoal,
        nutrientTargets: previous?.nutrientTargets,
        globalNutrientTargets:
            previous?.globalNutrientTargets ?? GLOBAL_DAILY_NUTRIENT_TARGETS,
    } satisfies NutritionSummaryResponse;
}
