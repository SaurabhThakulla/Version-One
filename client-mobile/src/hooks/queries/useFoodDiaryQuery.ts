import NetInfo from "@react-native-community/netinfo";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import {
    getFoodDiaryCustomMeals,
    getFoodDiary,
    getFoodDiaryLoggedDates,
    getMyFoodDiaryFoods,
    getNutritionSummary,
    FoodDiaryLoggedDatesResponse,
    NutritionSummaryResponse,
    searchFoodDiaryFoods,
} from "../../api/foodDiary";
import {
    getFoodDiaryLoggedMonthCache,
    saveFoodDiaryLoggedMonthCache,
} from "../../db/foodDiaryLoggedDates";
import { getLocalFoodDiary, getLocalNutritionSummary } from "../../db/offlineFood";
import { useAuthStore } from "../../store/authStore";
import { syncFoodDiaryLoggedDateCache } from "../../utils/foodDiaryLoggedDatesCache";
import { getLocalDateKey } from "../../utils/date";
import { useAdEligibility } from "../useAdEligibility";
import { queryKeys } from "./queryKeys";

const MONTH_KEY_PATTERN = /^\d{4}-\d{2}$/;

const getMonthStartDateKey = (monthKey: string) => `${monthKey}-01`;

const getMonthEndDateKey = (monthKey: string) => {
    const [year, month] = monthKey.split("-").map(Number);
    return getLocalDateKey(new Date(year, month, 0));
};

const toLoggedDatesResponse = (
    monthKey: string,
    dates: string[],
    message: string
): FoodDiaryLoggedDatesResponse => ({
    success: true,
    message,
    startDate: getMonthStartDateKey(monthKey),
    endDate: getMonthEndDateKey(monthKey),
    dates,
});

export function useFoodDiaryQuery(date?: string) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const userId = useAuthStore(function (state) {
        return state.user?.id;
    });
    const { isPremiumUser } = useAdEligibility();
    const queryClient = useQueryClient();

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
                    const response = await getLocalFoodDiary(userId, date ?? getLocalDateKey());
                    syncFoodDiaryLoggedDateCache(
                        queryClient,
                        userId,
                        response.date,
                        response.meals.length > 0
                    );
                    return response;
                }

                const response = await getFoodDiary(token, date);
                syncFoodDiaryLoggedDateCache(
                    queryClient,
                    userId,
                    response.date,
                    response.meals.length > 0
                );
                return response;
            });
        },
    });
}

export function useFoodDiaryLoggedDatesMonthQuery(monthKey?: string, enabled = true) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const userId = useAuthStore(function (state) {
        return state.user?.id;
    });

    return useQuery({
        queryKey: queryKeys.foodDiary.loggedDatesMonth(monthKey),
        enabled: Boolean(enabled && token && userId && monthKey && MONTH_KEY_PATTERN.test(monthKey)),
        networkMode: "always",
        queryFn: function () {
            if (!token || !userId || !monthKey || !MONTH_KEY_PATTERN.test(monthKey)) {
                throw new Error("Missing logged dates query context");
            }

            return NetInfo.fetch().then(async (state) => {
                const completeCache = await getFoodDiaryLoggedMonthCache(userId, monthKey, {
                    requireComplete: true,
                });
                if (completeCache) {
                    return toLoggedDatesResponse(
                        monthKey,
                        completeCache.dates,
                        "Fetched cached logged diary dates"
                    );
                }

                const partialCache = await getFoodDiaryLoggedMonthCache(userId, monthKey);
                const isOnline =
                    state.isConnected === true && state.isInternetReachable !== false;
                if (!isOnline) {
                    return toLoggedDatesResponse(
                        monthKey,
                        partialCache?.dates ?? [],
                        "Fetched cached logged diary dates"
                    );
                }

                const response = await getFoodDiaryLoggedDates(
                    token,
                    getMonthStartDateKey(monthKey),
                    getMonthEndDateKey(monthKey)
                );
                await saveFoodDiaryLoggedMonthCache(userId, monthKey, response.dates, true);

                const savedCache = await getFoodDiaryLoggedMonthCache(userId, monthKey);
                return {
                    ...response,
                    dates: savedCache?.dates ?? response.dates,
                };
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
