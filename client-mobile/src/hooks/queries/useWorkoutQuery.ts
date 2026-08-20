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
    getCompletedWorkoutsCacheKey,
    getPendingSessionId,
    getUnsyncedWorkoutCompletions,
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
            const cacheKey = getCompletedWorkoutsCacheKey(userId);
            try {
                if (isOffline()) {
                    throw new Error("Offline");
                }
                const response = await getCompletedWorkoutHistory(token);
                const sessions = await keepPendingSessions(userId, cacheKey, response.sessions);
                await writeJsonCacheIfChanged(cacheKey, sessions);
                return { ...response, sessions };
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

/**
 * A workout is finished locally and uploaded afterwards, so the server's
 * history is missing every completion still sitting in the sync queue. Writing
 * that list straight over the cache is what made a just-finished workout
 * disappear from the breakdown a moment after it was saved — the local copy was
 * the only copy. Keep it until its upload is marked synced, at which point the
 * server returns the real session and this one drops out on its own.
 */
async function keepPendingSessions(
    userId: string,
    cacheKey: string,
    serverSessions: CompletedWorkoutSession[]
) {
    try {
        const pending = await getUnsyncedWorkoutCompletions(userId);
        if (pending.length === 0) {
            return serverSessions;
        }

        const pendingIds = new Set(pending.map((row) => getPendingSessionId(row.clientMutationId)));
        const raw = await AsyncStorage.getItem(cacheKey);
        const cached = raw ? JSON.parse(raw) as CompletedWorkoutSession[] : [];
        const stillPending = cached.filter((session) => pendingIds.has(session.id));

        return stillPending.length > 0 ? [...stillPending, ...serverSessions] : serverSessions;
    } catch (error) {
        // A local bookkeeping failure is no reason to drop the server's answer.
        return serverSessions;
    }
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
