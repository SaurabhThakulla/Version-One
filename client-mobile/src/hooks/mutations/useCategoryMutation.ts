import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
    addCategory,
    CategoryPayload,
    deleteCategory,
    updateCategory,
} from "../../api/categories";
import { useAuthStore } from "../../store/authStore";
import { queryKeys } from "../queries/queryKeys";

function requireToken(token: string | null) {
    if (!token) {
        throw new Error("Missing auth token");
    }

    return token;
}

function invalidateCategoryData(queryClient: ReturnType<typeof useQueryClient>) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.home.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.categories });
    void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
}

export function useAddCategoryMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: CategoryPayload) {
            return addCategory(requireToken(token), payload);
        },
        onSuccess: function () {
            invalidateCategoryData(queryClient);
        },
    });
}

export function useDeleteCategoryMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (categoryId: string) {
            return deleteCategory(requireToken(token), categoryId);
        },
        onSuccess: function () {
            invalidateCategoryData(queryClient);
        },
    });
}

export function useUpdateCategoryMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: { categoryId: string; data: CategoryPayload }) {
            return updateCategory(requireToken(token), payload.categoryId, payload.data);
        },
        onSuccess: function () {
            invalidateCategoryData(queryClient);
        },
    });
}
