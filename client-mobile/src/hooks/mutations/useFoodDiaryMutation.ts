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
    searchAndAddFoodDiaryMeal,
    SearchAddFoodDiaryPayload,
    setCalorieGoal,
    SetCalorieGoalPayload,
} from "../../api/foodDiary";
import { useAuthStore } from "../../store/authStore";
import { queryKeys } from "../queries/queryKeys";

function requireToken(token: string | null) {
    if (!token) {
        throw new Error("Missing auth token");
    }

    return token;
}

function invalidateFoodDiaryData(
    queryClient: ReturnType<typeof useQueryClient>,
    date?: string
) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.foodDiary.byDate(date) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.foodDiary.nutritionSummary(date) });
}

export function useAddFoodDiaryMealMutation(date?: string) {
    const token = useAuthStore(function (state) {
        return state.token;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: FoodDiaryPayload) {
            return addFoodDiaryMeal(requireToken(token), payload);
        },
        onSuccess: function () {
            invalidateFoodDiaryData(queryClient, date);
        },
    });
}

export function useSearchAddFoodDiaryMealMutation(date?: string) {
    const token = useAuthStore(function (state) {
        return state.token;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: SearchAddFoodDiaryPayload) {
            return searchAndAddFoodDiaryMeal(requireToken(token), payload);
        },
        onSuccess: function () {
            invalidateFoodDiaryData(queryClient, date);
        },
    });
}

export function useAddSelectedFoodDiaryMealMutation(date?: string) {
    const token = useAuthStore(function (state) {
        return state.token;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: AddSelectedFoodDiaryPayload) {
            return addSelectedFoodDiaryMeal(requireToken(token), payload);
        },
        onSuccess: function () {
            invalidateFoodDiaryData(queryClient, date);
        },
    });
}

export function useCreateFoodDiaryCustomMealMutation() {
    const token = useAuthStore(function (state) {
        return state.token;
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
        return state.token;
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
        return state.token;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: LogFoodDiaryCustomMealPayload) {
            return logFoodDiaryCustomMeal(requireToken(token), payload);
        },
        onSuccess: function () {
            invalidateFoodDiaryData(queryClient, date);
        },
    });
}

export function useSetCalorieGoalMutation() {
    const token = useAuthStore(function (state) {
        return state.token;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: SetCalorieGoalPayload) {
            return setCalorieGoal(requireToken(token), payload);
        },
        onSuccess: function () {
            void queryClient.invalidateQueries({
                queryKey: queryKeys.foodDiary.nutritionSummaries,
            });
        },
    });
}

export function useDeleteFoodDiaryMealMutation(date?: string) {
    const token = useAuthStore(function (state) {
        return state.token;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (mealId: string) {
            return deleteFoodDiaryMeal(requireToken(token), mealId);
        },
        onSuccess: function () {
            invalidateFoodDiaryData(queryClient, date);
        },
    });
}
