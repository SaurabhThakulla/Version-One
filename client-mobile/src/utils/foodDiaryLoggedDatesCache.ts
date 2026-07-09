import type { QueryClient } from "@tanstack/react-query";

import type { FoodDiaryLoggedDatesResponse } from "../api/foodDiary";
import { setCachedFoodDiaryLoggedDate } from "../db/foodDiaryLoggedDates";
import { queryKeys } from "../hooks/queries/queryKeys";

export function syncFoodDiaryLoggedDateCache(
    queryClient: QueryClient,
    userId: string | undefined,
    dateKey: string | undefined,
    hasLoggedMeal: boolean
) {
    if (!userId || !dateKey) {
        return;
    }

    const monthKey = dateKey.slice(0, 7);
    queryClient.setQueryData<FoodDiaryLoggedDatesResponse | undefined>(
        queryKeys.foodDiary.loggedDatesMonth(monthKey),
        (current) => {
            if (!current) {
                return current;
            }

            const dates = new Set(current.dates);
            if (hasLoggedMeal) {
                dates.add(dateKey);
            } else {
                dates.delete(dateKey);
            }

            return {
                ...current,
                dates: Array.from(dates).sort(),
            };
        }
    );

    void setCachedFoodDiaryLoggedDate(userId, dateKey, hasLoggedMeal).catch((error) => {
        console.warn("Could not update food diary logged-date cache:", error);
    });
}
