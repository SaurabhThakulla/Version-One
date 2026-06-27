import { useQuery } from "@tanstack/react-query";

import {
    getFoodDiaryCustomMeals,
    getFoodDiary,
    getMyFoodDiaryFoods,
    getNutritionSummary,
    searchFoodDiaryFoods,
} from "../../api/foodDiary";
import { useAuthStore } from "../../store/authStore";
import { queryKeys } from "./queryKeys";

export function useFoodDiaryQuery(date?: string) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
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

export function useFoodDiaryCustomMealsQuery() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });

    return useQuery({
        queryKey: queryKeys.foodDiary.customMeals,
        enabled: Boolean(token),
        queryFn: function () {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return getFoodDiaryCustomMeals(token);
        },
    });
}

export function useMyFoodDiaryFoodsQuery() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });

    return useQuery({
        queryKey: queryKeys.foodDiary.myFoods,
        enabled: Boolean(token),
        queryFn: function () {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return getMyFoodDiaryFoods(token);
        },
    });
}

export function useNutritionSummaryQuery(date?: string) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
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

export function useFoodDiaryFoodSearchQuery(query?: string) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const normalizedQuery = query?.trim() ?? "";

    return useQuery({
        queryKey: queryKeys.foodDiary.search(normalizedQuery),
        enabled: Boolean(token && normalizedQuery.length >= 2),
        staleTime: 60_000,
        queryFn: function () {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return searchFoodDiaryFoods(token, normalizedQuery);
        },
    });
}
