import NetInfo from "@react-native-community/netinfo";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import {
    getFoodDiaryCustomMeals,
    getFoodDiary,
    getMyFoodDiaryFoods,
    getNutritionSummary,
    NutritionSummaryResponse,
    searchFoodDiaryFoods,
} from "../../api/foodDiary";
import { getLocalFoodDiary, getLocalNutritionSummary } from "../../db/offlineFood";
import { useAuthStore } from "../../store/authStore";
import { getLocalDateKey } from "../../utils/date";
import { useAdEligibility } from "../useAdEligibility";
import { queryKeys } from "./queryKeys";

export function useFoodDiaryQuery(date?: string) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const userId = useAuthStore(function (state) {
        return state.user?.id;
    });
    const { isPremiumUser } = useAdEligibility();

    return useQuery({
        queryKey: queryKeys.foodDiary.byDate(date),
        enabled: Boolean(token),
        networkMode: "always",
        queryFn: function () {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return NetInfo.fetch().then(async (state) => {
                const isOnline =
                    state.isConnected === true && state.isInternetReachable !== false;

                if (!isOnline && isPremiumUser && userId) {
                    return getLocalFoodDiary(userId, date ?? getLocalDateKey());
                }

                return getFoodDiary(token, date);
            });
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
    const userId = useAuthStore(function (state) {
        return state.user?.id;
    });
    const { isPremiumUser } = useAdEligibility();
    const queryClient = useQueryClient();

    return useQuery({
        queryKey: queryKeys.foodDiary.nutritionSummary(date),
        enabled: Boolean(token),
        networkMode: "always",
        queryFn: function () {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return NetInfo.fetch().then(async (state) => {
                const isOnline =
                    state.isConnected === true && state.isInternetReachable !== false;

                if (!isOnline && isPremiumUser && userId) {
                    const previous = queryClient.getQueryData<NutritionSummaryResponse>(
                        queryKeys.foodDiary.nutritionSummary(date)
                    );
                    return getLocalNutritionSummary(
                        userId,
                        date ?? getLocalDateKey(),
                        previous
                    );
                }

                return getNutritionSummary(token, date);
            });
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
