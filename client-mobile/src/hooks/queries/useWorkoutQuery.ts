import { onlineManager, useQuery } from "@tanstack/react-query";
import AsyncStorage from "@react-native-async-storage/async-storage";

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

/**
 * The exercise catalog is admin-managed reference data — it does not change
 * between two screens of the same session, and every workout screen reads it.
 * At the 30s global default it was refetched, re-parsed and rewritten to disk
 * on essentially every navigation.
 */
const CATALOG_STALE_TIME = 24 * 60 * 60 * 1000;
/** Splits and history only change through this app's own mutations, which
 *  invalidate their keys directly, so polling them on every focus bought
 *  nothing but latency. */
const WORKOUT_STALE_TIME = 5 * 60 * 1000;

/**
 * Offline check without the native round-trip.
 *
 * These query functions each awaited `NetInfo.fetch()` before their request,
 * which put a bridge call in front of every single workout fetch. The app
 * already feeds NetInfo into react-query's `onlineManager` at startup, so the
 * same answer is available synchronously from the listener's last event.
 */
const isOffline = () => !onlineManager.isOnline();

export function useWorkoutSplitsQuery() {
    const token = useAuthStore((state) => state.accessToken);
    const userId = useAuthStore((state) => state.user?.id);

    return useQuery({
        queryKey: queryKeys.workouts.splits,
        enabled: Boolean(token && userId),
        staleTime: WORKOUT_STALE_TIME,
        queryFn: async function () {
            if (!token || !userId) throw new Error("Missing auth token");
            try {
                if (isOffline()) {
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
        staleTime: WORKOUT_STALE_TIME,
        queryFn: async function () {
            if (!token || !userId || !splitId) throw new Error("Missing workout split input");
            try {
                if (isOffline()) {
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
        staleTime: WORKOUT_STALE_TIME,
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
        staleTime: WORKOUT_STALE_TIME,
        queryFn: async function () {
            if (!token || !userId) throw new Error("Missing auth token");
            const cacheKey = `aura_completed_workouts_${userId}`;
            try {
                if (isOffline()) {
                    throw new Error("Offline");
                }
                const response = await getCompletedWorkoutHistory(token);
                await writeJsonCacheIfChanged(cacheKey, response.sessions);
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
        staleTime: CATALOG_STALE_TIME,
        queryFn: async function () {
            if (!token || !userId) throw new Error("Missing auth token");
            try {
                if (isOffline()) {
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

/** Skips the disk write when the payload is byte-for-byte what is already
 *  stored — a refetch that returns the same history is the common case. */
const lastWrittenByKey = new Map<string, string>();

async function writeJsonCacheIfChanged(key: string, value: unknown) {
    const serialized = JSON.stringify(value);
    if (lastWrittenByKey.get(key) === serialized) {
        return;
    }

    await AsyncStorage.setItem(key, serialized);
    lastWrittenByKey.set(key, serialized);
}
