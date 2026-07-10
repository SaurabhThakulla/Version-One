import NetInfo from "@react-native-community/netinfo";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { getHydration, getHydrationLoggedDates, HydrationLoggedDatesResponse } from "../../api/hydration";
import {
    getLoggedMonthCache,
    saveLoggedMonthCache,
} from "../../db/loggedDatesMonthCache";
import { getLocalHydration, saveHydrationMirror } from "../../db/syncQueue";
import { useAuthStore } from "../../store/authStore";
import { getLocalDateKey } from "../../utils/date";
import { syncLoggedDatesMonthCache } from "../../utils/loggedDatesCache";
import { useAdEligibility } from "../useAdEligibility";
import { queryKeys } from "./queryKeys";

const HYDRATION_LOGGED_DATES_SCOPE = "hydration";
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
): HydrationLoggedDatesResponse => ({
    success: true,
    message,
    startDate: getMonthStartDateKey(monthKey),
    endDate: getMonthEndDateKey(monthKey),
    dates,
});

export function useHydrationQuery(date?: string) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const userId = useAuthStore(function (state) {
        return state.user?.id;
    });
    const { isPremiumUser } = useAdEligibility();
    const queryClient = useQueryClient();
    // Local day key so hydration rolls over at the user's midnight, not UTC's.
    const dateKey = date ?? getLocalDateKey();

    const query = useQuery({
        queryKey: queryKeys.hydration.byDate(dateKey),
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
                    const localHydration = await getLocalHydration(userId, dateKey);
                    if (localHydration) {
                        return {
                            success: true,
                            message: "Fetched offline hydration",
                            hydration: localHydration,
                        };
                    }
                }

                return getHydration(token, dateKey);
            });
        },
    });

    useEffect(() => {
        if (!isPremiumUser || !userId || !query.data?.hydration) {
            return;
        }

        void saveHydrationMirror(userId, query.data.hydration);
    }, [isPremiumUser, query.data?.hydration, userId]);

    useEffect(() => {
        const hydration = query.data?.hydration;
        if (!userId || !hydration) {
            return;
        }

        syncLoggedDatesMonthCache(
            queryClient,
            queryKeys.hydration.loggedDatesMonth(hydration.entryDate.slice(0, 7)),
            userId,
            HYDRATION_LOGGED_DATES_SCOPE,
            hydration.entryDate,
            hydration.intakeMl > 0
        );
    }, [query.data?.hydration, queryClient, userId]);

    return query;
}

export function useHydrationLoggedDatesMonthQuery(monthKey?: string, enabled = true) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const userId = useAuthStore(function (state) {
        return state.user?.id;
    });

    return useQuery({
        queryKey: queryKeys.hydration.loggedDatesMonth(monthKey),
        enabled: Boolean(enabled && token && userId && monthKey && MONTH_KEY_PATTERN.test(monthKey)),
        networkMode: "always",
        queryFn: function () {
            if (!token || !userId || !monthKey || !MONTH_KEY_PATTERN.test(monthKey)) {
                throw new Error("Missing hydration logged dates query context");
            }

            return NetInfo.fetch().then(async (state) => {
                const completeCache = await getLoggedMonthCache(
                    userId,
                    HYDRATION_LOGGED_DATES_SCOPE,
                    monthKey,
                    { requireComplete: true }
                );
                if (completeCache) {
                    return toLoggedDatesResponse(
                        monthKey,
                        completeCache.dates,
                        "Fetched cached hydration dates"
                    );
                }

                const partialCache = await getLoggedMonthCache(
                    userId,
                    HYDRATION_LOGGED_DATES_SCOPE,
                    monthKey
                );
                const isOnline =
                    state.isConnected === true && state.isInternetReachable !== false;
                if (!isOnline) {
                    return toLoggedDatesResponse(
                        monthKey,
                        partialCache?.dates ?? [],
                        "Fetched cached hydration dates"
                    );
                }

                const response = await getHydrationLoggedDates(
                    token,
                    getMonthStartDateKey(monthKey),
                    getMonthEndDateKey(monthKey)
                );
                await saveLoggedMonthCache(
                    userId,
                    HYDRATION_LOGGED_DATES_SCOPE,
                    monthKey,
                    response.dates,
                    true
                );

                const savedCache = await getLoggedMonthCache(
                    userId,
                    HYDRATION_LOGGED_DATES_SCOPE,
                    monthKey
                );
                return {
                    ...response,
                    dates: savedCache?.dates ?? response.dates,
                };
            });
        },
    });
}
