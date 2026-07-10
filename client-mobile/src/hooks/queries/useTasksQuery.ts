import NetInfo from "@react-native-community/netinfo";
import { useQuery } from "@tanstack/react-query";

import { getCategories } from "../../api/categories";
import { getTaskLoggedDates, getTasks, TaskLoggedDatesResponse } from "../../api/tasks";
import {
    getLoggedMonthCache,
    saveLoggedMonthCache,
} from "../../db/loggedDatesMonthCache";
import { useAuthStore } from "../../store/authStore";
import { getLocalDateKey } from "../../utils/date";
import { queryKeys } from "./queryKeys";

export type TaskCompletionSummary = {
    total: number;
    completed: number;
};

export type OverallTaskCompletionSummary = TaskCompletionSummary & {
    byCategory: Record<string, TaskCompletionSummary>;
};

const MONTH_KEY_PATTERN = /^\d{4}-\d{2}$/;

export const getTaskLoggedDateScope = (categoryId?: string | null) =>
    `tasks:${categoryId ?? "all"}`;

const getMonthStartDateKey = (monthKey: string) => `${monthKey}-01`;

const getMonthEndDateKey = (monthKey: string) => {
    const [year, month] = monthKey.split("-").map(Number);
    return getLocalDateKey(new Date(year, month, 0));
};

const toLoggedDatesResponse = (
    monthKey: string,
    dates: string[],
    message: string
): TaskLoggedDatesResponse => ({
    success: true,
    message,
    startDate: getMonthStartDateKey(monthKey),
    endDate: getMonthEndDateKey(monthKey),
    dates,
});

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

export function useTaskLoggedDatesMonthQuery(
    categoryId?: string | null,
    monthKey?: string,
    enabled = true
) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const userId = useAuthStore(function (state) {
        return state.user?.id;
    });
    const scopeKey = getTaskLoggedDateScope(categoryId);

    return useQuery({
        queryKey: queryKeys.tasks.loggedDatesMonth(categoryId, monthKey),
        enabled: Boolean(
            enabled &&
            token &&
            userId &&
            categoryId &&
            monthKey &&
            MONTH_KEY_PATTERN.test(monthKey)
        ),
        networkMode: "always",
        queryFn: function () {
            if (!token || !userId || !categoryId || !monthKey || !MONTH_KEY_PATTERN.test(monthKey)) {
                throw new Error("Missing task logged dates query context");
            }

            return NetInfo.fetch().then(async (state) => {
                const completeCache = await getLoggedMonthCache(userId, scopeKey, monthKey, {
                    requireComplete: true,
                });
                if (completeCache) {
                    return toLoggedDatesResponse(
                        monthKey,
                        completeCache.dates,
                        "Fetched cached task dates"
                    );
                }

                const partialCache = await getLoggedMonthCache(userId, scopeKey, monthKey);
                const isOnline =
                    state.isConnected === true && state.isInternetReachable !== false;
                if (!isOnline) {
                    return toLoggedDatesResponse(
                        monthKey,
                        partialCache?.dates ?? [],
                        "Fetched cached task dates"
                    );
                }

                const response = await getTaskLoggedDates(
                    token,
                    getMonthStartDateKey(monthKey),
                    getMonthEndDateKey(monthKey),
                    categoryId
                );
                await saveLoggedMonthCache(userId, scopeKey, monthKey, response.dates, true);

                const savedCache = await getLoggedMonthCache(userId, scopeKey, monthKey);
                return {
                    ...response,
                    dates: savedCache?.dates ?? response.dates,
                };
            });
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
