import { useQuery } from "@tanstack/react-query";

import { getCategories } from "../../api/categories";
import { getTasks } from "../../api/tasks";
import { useAuthStore } from "../../store/authStore";
import { queryKeys } from "./queryKeys";

export type TaskCompletionSummary = {
    total: number;
    completed: number;
};

export type OverallTaskCompletionSummary = TaskCompletionSummary & {
    byCategory: Record<string, TaskCompletionSummary>;
};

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

export function useTasksQuery(
    categoryId?: string | null,
    date?: string | null,
    currentDate?: string | null
) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });

    return useQuery({
        queryKey: queryKeys.tasks.byCategory(categoryId, date),
        enabled: Boolean(token && categoryId),
        queryFn: function () {
            if (!token || !categoryId) {
                throw new Error("Missing task query input");
            }

            return getTasks(token, categoryId, date ?? undefined, currentDate ?? undefined);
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
                    byCategory: {},
                } satisfies OverallTaskCompletionSummary;
            }

            const taskLists = await Promise.all(
                categoriesResponse.categories.map(async function (category) {
                    try {
                        const response = await getTasks(token, category.id);
                        return {
                            categoryId: category.id,
                            tasks: response.success ? response.tasks : [],
                        };
                    } catch (error) {
                        console.error(`Failed to fetch tasks for category ${category.id}:`, error);
                        return {
                            categoryId: category.id,
                            tasks: [],
                        };
                    }
                })
            );

            const byCategory = taskLists.reduce<Record<string, TaskCompletionSummary>>(
                function (summary, item) {
                    summary[item.categoryId] = {
                        total: item.tasks.length,
                        completed: item.tasks.filter(function (task) {
                            return task.status;
                        }).length,
                    };

                    return summary;
                },
                {}
            );
            const allTasks = taskLists.flatMap(function (item) {
                return item.tasks;
            });

            return {
                total: allTasks.length,
                completed: allTasks.filter(function (task) {
                    return task.status;
                }).length,
                byCategory,
            } satisfies OverallTaskCompletionSummary;
        },
    });
}
