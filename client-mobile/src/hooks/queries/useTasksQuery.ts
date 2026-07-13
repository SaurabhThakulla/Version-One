import NetInfo from "@react-native-community/netinfo";
import { useQuery } from "@tanstack/react-query";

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

const MONTH_KEY_PATTERN = /^\d{4}-\d{2}$/;

export const getTaskLoggedDateScope = () => "tasks:all";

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

export function useTasksQuery(
    date?: string | null,
    currentDate?: string | null
) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });

    return useQuery({
        queryKey: queryKeys.tasks.byDate(date),
        enabled: Boolean(token),
        queryFn: function () {
            if (!token) {
                throw new Error("Missing task query input");
            }

            return getTasks(token, date ?? undefined, currentDate ?? undefined);
        },
    });
}

export function useTaskLoggedDatesMonthQuery(
    monthKey?: string,
    enabled = true
) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const userId = useAuthStore(function (state) {
        return state.user?.id;
    });
    const scopeKey = getTaskLoggedDateScope();

    return useQuery({
        queryKey: queryKeys.tasks.loggedDatesMonth(monthKey),
        enabled: Boolean(
            enabled &&
            token &&
            userId &&
            monthKey &&
            MONTH_KEY_PATTERN.test(monthKey)
        ),
        networkMode: "always",
        queryFn: function () {
            if (!token || !userId || !monthKey || !MONTH_KEY_PATTERN.test(monthKey)) {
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
                    getMonthEndDateKey(monthKey)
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
