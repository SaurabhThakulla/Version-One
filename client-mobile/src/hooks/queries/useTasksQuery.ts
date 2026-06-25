import { useQuery } from "@tanstack/react-query";

import { getCategories } from "../../api/categories";
import { getTasks } from "../../api/tasks";
import { useAuthStore } from "../../store/authStore";
import { queryKeys } from "./queryKeys";

export function useCategoriesQuery() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });

    return useQuery({
        queryKey: queryKeys.categories,
        enabled: Boolean(token),
        queryFn: function () {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return getCategories(token);
        },
    });
}

export function useTasksQuery(categoryId?: string | null) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });

    return useQuery({
        queryKey: queryKeys.tasks.byCategory(categoryId),
        enabled: Boolean(token && categoryId),
        queryFn: function () {
            if (!token || !categoryId) {
                throw new Error("Missing task query input");
            }

            return getTasks(token, categoryId);
        },
    });
}

export function useOverallTaskCompletionQuery() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });

    return useQuery({
        queryKey: queryKeys.tasks.summary,
        enabled: Boolean(token),
        queryFn: async function () {
            if (!token) {
                throw new Error("Missing auth token");
            }

            const categoriesResponse = await getCategories(token);

            if (!categoriesResponse.success) {
                return {
                    total: 0,
                    completed: 0,
                };
            }

            const taskLists = await Promise.all(
                categoriesResponse.categories.map(async function (category) {
                    try {
                        const response = await getTasks(token, category.id);
                        return response.success ? response.tasks : [];
                    } catch (error) {
                        console.error(`Failed to fetch tasks for category ${category.id}:`, error);
                        return [];
                    }
                })
            );

            const allTasks = taskLists.flat();

            return {
                total: allTasks.length,
                completed: allTasks.filter(function (task) {
                    return task.status;
                }).length,
            };
        },
    });
}
