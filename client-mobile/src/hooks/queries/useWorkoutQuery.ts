import { useQuery } from "@tanstack/react-query";
import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";

import {
    type CompletedWorkoutSession,
    getCompletedWorkoutHistory,
    getWorkoutCatalog,
    getWorkoutSessions,
    getWorkoutSplit,
    getWorkoutSplits,
} from "../../api/workout";
import {
    getWorkoutCatalogCache,
    getWorkoutSplitCache,
    getWorkoutSplitsCache,
    saveWorkoutCatalogCache,
    saveWorkoutSplitsCache,
} from "../../db/offlineWorkout";
import { useAuthStore } from "../../store/authStore";
import { queryKeys } from "./queryKeys";

export function useWorkoutSplitsQuery() {
    const token = useAuthStore((state) => state.accessToken);
    const userId = useAuthStore((state) => state.user?.id);

    return useQuery({
        queryKey: queryKeys.workouts.splits,
        enabled: Boolean(token && userId),
        queryFn: async function () {
            if (!token || !userId) throw new Error("Missing auth token");
            try {
                const network = await NetInfo.fetch();
                if (network.isConnected !== true || network.isInternetReachable === false) {
                    throw new Error("Offline");
                }
                const response = await getWorkoutSplits(token);
                await saveWorkoutSplitsCache(userId, response.splits);
                return response;
            } catch (error) {
                const splits = await getWorkoutSplitsCache(userId);
                if (splits.length === 0) throw error;
                return { success: true, message: "Fetched cached workout splits", splits };
            }
        },
    });
}

export function useWorkoutSplitQuery(splitId?: string | null) {
    const token = useAuthStore((state) => state.accessToken);
    const userId = useAuthStore((state) => state.user?.id);

    return useQuery({
        queryKey: queryKeys.workouts.split(splitId),
        enabled: Boolean(token && userId && splitId),
        queryFn: async function () {
            if (!token || !userId || !splitId) throw new Error("Missing workout split input");
            try {
                const network = await NetInfo.fetch();
                if (network.isConnected !== true || network.isInternetReachable === false) {
                    throw new Error("Offline");
                }
                return await getWorkoutSplit(token, splitId);
            } catch (error) {
                const split = await getWorkoutSplitCache(userId, splitId);
                if (!split) throw error;
                return { success: true, message: "Fetched cached workout split", split };
            }
        },
    });
}

export function useWorkoutSessionsQuery(enabled = true) {
    const token = useAuthStore((state) => state.accessToken);
    return useQuery({
        queryKey: queryKeys.workouts.sessions,
        enabled: Boolean(enabled && token),
        queryFn: function () {
            if (!token) throw new Error("Missing auth token");
            return getWorkoutSessions(token);
        },
    });
}

export function useWorkoutHistoryQuery(enabled = true) {
    const token = useAuthStore((state) => state.accessToken);
    const userId = useAuthStore((state) => state.user?.id);
    return useQuery({
        queryKey: queryKeys.workouts.history,
        enabled: Boolean(enabled && token && userId),
        queryFn: async function () {
            if (!token || !userId) throw new Error("Missing auth token");
            const cacheKey = `aura_completed_workouts_${userId}`;
            try {
                const network = await NetInfo.fetch();
                if (network.isConnected !== true || network.isInternetReachable === false) {
                    throw new Error("Offline");
                }
                const response = await getCompletedWorkoutHistory(token);
                await AsyncStorage.setItem(cacheKey, JSON.stringify(response.sessions));
                return response;
            } catch (error) {
                const raw = await AsyncStorage.getItem(cacheKey);
                if (!raw) throw error;
                return {
                    success: true,
                    message: "Fetched cached workout history",
                    sessions: JSON.parse(raw) as CompletedWorkoutSession[],
                };
            }
        },
    });
}

export function useWorkoutCatalogQuery(enabled = true) {
    const token = useAuthStore((state) => state.accessToken);
    const userId = useAuthStore((state) => state.user?.id);

    return useQuery({
        queryKey: queryKeys.workouts.catalog,
        enabled: Boolean(enabled && token && userId),
        queryFn: async function () {
            if (!token || !userId) throw new Error("Missing auth token");
            try {
                const network = await NetInfo.fetch();
                if (network.isConnected !== true || network.isInternetReachable === false) {
                    throw new Error("Offline");
                }
                const response = await getWorkoutCatalog(token);
                await saveWorkoutCatalogCache(userId, response.exercises);
                return response;
            } catch (error) {
                const exercises = await getWorkoutCatalogCache(userId);
                if (exercises.length === 0) throw error;
                return { success: true, message: "Fetched cached exercise catalogue", exercises };
            }
        },
    });
}
