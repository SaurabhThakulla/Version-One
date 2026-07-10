import type { QueryClient, QueryKey } from "@tanstack/react-query";

import { setCachedLoggedDate } from "../db/loggedDatesMonthCache";

export type LoggedDatesResponse = {
    success: boolean;
    message: string;
    startDate: string;
    endDate: string;
    dates: string[];
};

export function syncLoggedDatesMonthCache(
    queryClient: QueryClient,
    queryKey: QueryKey,
    userId: string | undefined,
    scopeKey: string,
    dateKey: string | undefined,
    hasLoggedEntry: boolean
) {
    if (!userId || !dateKey) {
        return;
    }

    queryClient.setQueryData<LoggedDatesResponse | undefined>(
        queryKey,
        (current) => {
            if (!current) {
                return current;
            }

            const dates = new Set(current.dates);
            if (hasLoggedEntry) {
                dates.add(dateKey);
            } else {
                dates.delete(dateKey);
            }

            return {
                ...current,
                dates: Array.from(dates).sort(),
            };
        }
    );

    void setCachedLoggedDate(userId, scopeKey, dateKey, hasLoggedEntry).catch((error) => {
        console.warn("Could not update logged-date cache:", error);
    });
}
