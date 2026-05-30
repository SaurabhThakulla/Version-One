import { useQuery } from "@tanstack/react-query";

import { getFoodDiary, getNutritionSummary } from "../../api/foodDiary";
import { useAuthStore } from "../../store/authStore";
import { queryKeys } from "./queryKeys";

export function useFoodDiaryQuery(date?: string) {
    const token = useAuthStore(function (state) {
        return state.token;
    });

    return useQuery({
        queryKey: queryKeys.foodDiary.byDate(date),
        enabled: Boolean(token),
        queryFn: function () {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return getFoodDiary(token, date);
        },
    });
}

export function useNutritionSummaryQuery(date?: string) {
    const token = useAuthStore(function (state) {
        return state.token;
    });

    return useQuery({
        queryKey: queryKeys.foodDiary.nutritionSummary(date),
        enabled: Boolean(token),
        queryFn: function () {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return getNutritionSummary(token, date);
        },
    });
}
