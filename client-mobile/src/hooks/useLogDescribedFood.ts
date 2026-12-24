import axios from "axios";

import type { FoodDiaryMeal } from "../api/foodDiary";
import {
    parseAiServing,
    scanFoodText,
    type TextFoodScanItem,
    type TextFoodScanUsage,
} from "../api/textFoodScan";
import { useAuthStore } from "../store/authStore";
import { toDiaryNutrients } from "../utils/scanNutrients";
import { useAddFoodDiaryMealMutation } from "./mutations/useFoodDiaryMutation";

type MealType = FoodDiaryMeal["mealType"];

// Device-local time, so it follows the user's own timezone. Late night
// counts as a snack rather than rolling back to breakfast.
export const getMealTypeForTime = (date = new Date()): MealType => {
    const hour = date.getHours();
    if (hour >= 5 && hour < 11) return "breakfast";
    if (hour >= 11 && hour < 15) return "lunch";
    if (hour >= 15 && hour < 18) return "snack";
    if (hour >= 18 && hour < 22) return "dinner";
    return "snack";
};

// Surfaces the server's own message for the AI text-scan composer - the daily
// limit response ("Daily limit reached. You can analyse up to 2 descriptions
// per day.") is more useful than a generic fallback.
export const getDescriptionScanErrorMessage = (error: unknown) => {
    if (axios.isAxiosError<{ message?: string }>(error)) {
        return error.response?.data?.message ?? "Couldn't add that. Please try again.";
    }

    return "Couldn't add that. Please try again.";
};

/**
 * Sends a typed description to the AI text scan, then logs each estimated item
 * into the meal. AI estimates are logged as manual entries (no food_id).
 * Resolves to the items logged: empty when no food was recognised.
 */
export function useLogDescribedFood(date: string) {
    const token = useAuthStore((state) => state.accessToken);
    const addFoodMutation = useAddFoodDiaryMealMutation(date);

    return async (
        description: string,
        mealType: MealType,
        onUsage?: (usage: TextFoodScanUsage) => void
    ): Promise<TextFoodScanItem[]> => {
        if (!token) throw new Error("Missing auth token");

        const response = await scanFoodText(token, description);
        // Reflects the scan that was just spent, without waiting on a
        // separate usage fetch.
        onUsage?.(response.data.usage);
        const items = response.data.result.items.filter(
            (item) => item.name.trim().toLowerCase() !== "unknown" && item.calories > 0
        );

        // Log sequentially so a mid-list failure still leaves the earlier
        // items saved, and the last success refreshes the diary.
        for (const item of items) {
            // Real serving from the AI's quantity string ("400 g", "1 slice")
            // so the entry shows the actual amount, not a flat "100 g".
            const serving = parseAiServing(item.quantity);
            await addFoodMutation.mutateAsync({
                name: item.name.trim().slice(0, 100),
                calories: Math.round(item.calories),
                proteinGrams: item.protein,
                carbsGrams: item.carbs,
                fatGrams: item.fat,
                quantity: serving.quantity,
                unit: serving.unit,
                // Keep the full profile the AI returned, not just P/C/F.
                ...toDiaryNutrients(item),
                mealType,
                date,
            });
        }

        return items;
    };
}
