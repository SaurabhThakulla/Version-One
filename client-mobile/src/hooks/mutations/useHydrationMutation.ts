import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
    HydrationAction,
    HydrationResponse,
    setHydrationGoal,
    updateHydration,
} from "../../api/hydration";
import { useAuthStore } from "../../store/authStore";
import { getLocalDateKey } from "../../utils/date";
import { syncLoggedDatesMonthCache } from "../../utils/loggedDatesCache";
import { queryKeys } from "../queries/queryKeys";
import { logAnalyticsEvent } from "../../services/analytics";

const HYDRATION_LOGGED_DATES_SCOPE = "hydration";

function requireToken(token: string | null) {
    if (!token) {
        throw new Error("Missing auth token");
    }

    return token;
}

export function useUpdateHydrationMutation(date?: string) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const userId = useAuthStore(function (state) {
        return state.user?.id;
    });
    const dateKey = date ?? getLocalDateKey();
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (action: HydrationAction) {
            return updateHydration(requireToken(token), action, dateKey);
        },
        onSuccess: function (response: HydrationResponse, action) {
            queryClient.setQueryData(
                queryKeys.hydration.byDate(response.hydration.entryDate),
                response
            );
            syncLoggedDatesMonthCache(
                queryClient,
                queryKeys.hydration.loggedDatesMonth(response.hydration.entryDate.slice(0, 7)),
                userId,
                HYDRATION_LOGGED_DATES_SCOPE,
                response.hydration.entryDate,
                response.hydration.intakeMl > 0
            );
            void queryClient.invalidateQueries({ queryKey: queryKeys.home.all });
            void queryClient.invalidateQueries({ queryKey: queryKeys.hydration.all });
            void logAnalyticsEvent("hydration_logged", {
                action,
                progress_percent: response.hydration.progressPercent,
            });
        },
    });
}

export function useSetHydrationGoalMutation(date?: string) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const userId = useAuthStore(function (state) {
        return state.user?.id;
    });
    const dateKey = date ?? getLocalDateKey();
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (goalMl: number) {
            return setHydrationGoal(requireToken(token), goalMl, dateKey);
        },
        onSuccess: function (response: HydrationResponse) {
            queryClient.setQueryData(
                queryKeys.hydration.byDate(response.hydration.entryDate),
                response
            );
            syncLoggedDatesMonthCache(
                queryClient,
                queryKeys.hydration.loggedDatesMonth(response.hydration.entryDate.slice(0, 7)),
                userId,
                HYDRATION_LOGGED_DATES_SCOPE,
                response.hydration.entryDate,
                response.hydration.intakeMl > 0
            );
            void queryClient.invalidateQueries({ queryKey: queryKeys.home.all });
            void queryClient.invalidateQueries({ queryKey: queryKeys.hydration.all });
        },
    });
}
