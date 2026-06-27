import { useQuery } from "@tanstack/react-query";

import {
    getCompletedWorkoutHistory,
    getWorkoutCatalog,
    getWorkoutSessions,
    getWorkoutSplit,
    getWorkoutSplits,
} from "../../api/workout";
import { useAuthStore } from "../../store/authStore";
import { queryKeys } from "./queryKeys";

export function useWorkoutSplitsQuery() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });

    return useQuery({
        queryKey: queryKeys.workouts.splits,
        enabled: Boolean(token),
        queryFn: function () {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return getWorkoutSplits(token);
        },
    });
}

export function useWorkoutSplitQuery(splitId?: string | null) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });

    return useQuery({
        queryKey: queryKeys.workouts.split(splitId),
        enabled: Boolean(token && splitId),
        queryFn: function () {
            if (!token || !splitId) {
                throw new Error("Missing workout split input");
            }

            return getWorkoutSplit(token, splitId);
        },
    });
}

export function useWorkoutSessionsQuery(enabled = true) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });

    return useQuery({
        queryKey: queryKeys.workouts.sessions,
        enabled: Boolean(enabled && token),
        queryFn: function () {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return getWorkoutSessions(token);
        },
    });
}

export function useWorkoutHistoryQuery(enabled = true) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });

    return useQuery({
        queryKey: queryKeys.workouts.history,
        enabled: Boolean(enabled && token),
        queryFn: function () {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return getCompletedWorkoutHistory(token);
        },
    });
}

export function useWorkoutCatalogQuery(enabled = true) {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });

    return useQuery({
        queryKey: queryKeys.workouts.catalog,
        enabled: Boolean(enabled && token),
        queryFn: function () {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return getWorkoutCatalog(token);
        },
    });
}
