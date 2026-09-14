import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
    addSelectedFoodDiaryMeal,
    AddSelectedFoodDiaryPayload,
    addFoodDiaryMeal,
    createFoodDiaryCustomMeal,
    CreateFoodDiaryCustomMealPayload,
    createCustomFoodDiaryFood,
    CreateCustomFoodDiaryPayload,
    deleteFoodDiaryMeal,
    FoodDiaryPayload,
    logFoodDiaryCustomMeal,
    LogFoodDiaryCustomMealPayload,
    NutritionSummaryResponse,
    searchAndAddFoodDiaryMeal,
    SearchAddFoodDiaryPayload,
    setCalorieGoal,
    SetCalorieGoalPayload,
    updateFoodDiaryMeal,
    UpdateFoodDiaryMealPayload,
} from "../../api/foodDiary";
import type { DailyXpReward } from "../../api/xp";
import { useAuthStore } from "../../store/authStore";
import { syncFoodDiaryLoggedDateCache } from "../../utils/foodDiaryLoggedDatesCache";
import { applyXpRewardToProfileCache } from "../../utils/xpReward";
import { queryKeys } from "../queries/queryKeys";
import { logAnalyticsEvent } from "../../services/analytics";

function requireToken(token: string | null) {
    if (!token) {
        throw new Error("Missing auth token");
    }

    return token;
}

function invalidateFoodDiaryData(
    queryClient: ReturnType<typeof useQueryClient>,
    date?: string,
    xpReward?: DailyXpReward,
    loggedDate?: {
        userId?: string;
        date?: string;
        hasLoggedMeal: boolean;
    }
) {
    applyXpRewardToProfileCache(queryClient, xpReward);
    if (loggedDate?.date) {
        syncFoodDiaryLoggedDateCache(
            queryClient,
            loggedDate.userId,
            loggedDate.date,
            loggedDate.hasLoggedMeal
        );
    }
    void queryClient.invalidateQueries({ queryKey: queryKeys.home.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
    void queryClient.invalidateQueries({ queryKey: queryKeys.foodDiary.byDate(date) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.foodDiary.nutritionSummary(date) });
}

export function useAddFoodDiaryMealMutation(date?: string) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const userId = useAuthStore(function (state) {
        return state.user?.id;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: FoodDiaryPayload) {
            return addFoodDiaryMeal(requireToken(token), payload);
        },
        onSuccess: function (response) {
            invalidateFoodDiaryData(queryClient, date, response.xpReward, {
                userId,
                date: response.date,
                hasLoggedMeal: response.meals.length > 0,
            });
            void logAnalyticsEvent("meal_logged", { method: "manual" });
        },
    });
}

export function useSearchAddFoodDiaryMealMutation(date?: string) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const userId = useAuthStore(function (state) {
        return state.user?.id;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: SearchAddFoodDiaryPayload) {
            return searchAndAddFoodDiaryMeal(requireToken(token), payload);
        },
        onSuccess: function (response, payload) {
            invalidateFoodDiaryData(queryClient, date, response.xpReward, {
                userId,
                date: payload.diaryDate,
                hasLoggedMeal: true,
            });
            void logAnalyticsEvent("meal_logged", {
                method: "search",
                meal_type: payload.mealType,
            });
        },
    });
}

export function useAddSelectedFoodDiaryMealMutation(date?: string) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const userId = useAuthStore(function (state) {
        return state.user?.id;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: AddSelectedFoodDiaryPayload) {
            return addSelectedFoodDiaryMeal(requireToken(token), payload);
        },
        onSuccess: function (response, payload) {
            invalidateFoodDiaryData(queryClient, date, response.xpReward, {
                userId,
                date: payload.diaryDate,
                hasLoggedMeal: true,
            });
            void logAnalyticsEvent("meal_logged", {
                method: "selected_food",
                meal_type: payload.mealType,
            });
        },
    });
}

export function useCreateFoodDiaryCustomMealMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: CreateFoodDiaryCustomMealPayload) {
            return createFoodDiaryCustomMeal(requireToken(token), payload);
        },
        onSuccess: function () {
            void queryClient.invalidateQueries({
                queryKey: queryKeys.foodDiary.customMeals,
            });
        },
    });
}

export function useCreateCustomFoodDiaryFoodMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: CreateCustomFoodDiaryPayload) {
            return createCustomFoodDiaryFood(requireToken(token), payload);
        },
        onSuccess: function () {
            void queryClient.invalidateQueries({
                queryKey: queryKeys.foodDiary.myFoods,
            });
            void queryClient.invalidateQueries({
                queryKey: ["food-diary-search"],
            });
        },
    });
}

export function useLogFoodDiaryCustomMealMutation(date?: string) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const userId = useAuthStore(function (state) {
        return state.user?.id;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: LogFoodDiaryCustomMealPayload) {
            return logFoodDiaryCustomMeal(requireToken(token), payload);
        },
        onSuccess: function (response) {
            invalidateFoodDiaryData(queryClient, date, response.xpReward, {
                userId,
                date: response.date,
                hasLoggedMeal: response.meals.length > 0,
            });
            void logAnalyticsEvent("meal_logged", { method: "custom_meal" });
        },
    });
}

export function useSetCalorieGoalMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: SetCalorieGoalPayload) {
            return setCalorieGoal(requireToken(token), payload);
        },
        onSuccess: function (response, payload) {
            queryClient.setQueryData<NutritionSummaryResponse | undefined>(
                queryKeys.foodDiary.nutritionSummary(payload.effectiveDate),
                function (current) {
                    if (!current) {
                        return current;
                    }

                    return {
                        ...current,
                        calorieGoal: response.calorieGoal,
                        proteinGoal: response.proteinGoal,
                        carbsGoal: response.carbsGoal,
                        fatGoal: response.fatGoal,
                        ...(response.nutrientTargets
                            ? { nutrientTargets: response.nutrientTargets }
                            : {}),
                    };
                }
            );
            void queryClient.invalidateQueries({
                queryKey: queryKeys.foodDiary.nutritionSummaries,
            });
            void queryClient.invalidateQueries({
                queryKey: queryKeys.home.all,
            });
            void queryClient.invalidateQueries({
                queryKey: queryKeys.profile,
            });
            void queryClient.invalidateQueries({
                queryKey: queryKeys.foodDiary.nutritionSummary(payload.effectiveDate),
            });
        },
    });
}

export function useUpdateFoodDiaryMealMutation(date?: string) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const userId = useAuthStore(function (state) {
        return state.user?.id;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (variables: { mealId: string; payload: UpdateFoodDiaryMealPayload }) {
            return updateFoodDiaryMeal(requireToken(token), variables.mealId, variables.payload);
        },
        onSuccess: function (response) {
            invalidateFoodDiaryData(queryClient, date, undefined, {
                userId,
                date: response.date,
                hasLoggedMeal: response.meals.length > 0,
            });
        },
    });
}

export function useDeleteFoodDiaryMealMutation(date?: string) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const userId = useAuthStore(function (state) {
        return state.user?.id;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (mealId: string) {
            return deleteFoodDiaryMeal(requireToken(token), mealId);
        },
        onSuccess: function (response) {
            invalidateFoodDiaryData(queryClient, date, undefined, {
                userId,
                date: response.date,
                hasLoggedMeal: response.meals.length > 0,
            });
        },
    });
}

