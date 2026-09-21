import { onlineManager, useQuery } from "@tanstack/react-query";
import AsyncStorage from "@react-native-async-storage/async-storage";

import {
    type CompletedWorkoutSession,
    getCompletedWorkoutHistory,
    getWorkoutSessions,
    getWorkoutSplit,
    getWorkoutSplits,
} from "../../api/workout";
import { syncExerciseCatalog } from "../../services/workout/workoutCatalogSync";
import { countPendingPlanEdits } from "../../db/workoutPlanEdits";
import {
    getCompletedWorkoutsCacheKey,
    getPendingSessionId,
    getUnsyncedWorkoutCompletions,
    getWorkoutCatalogCache,
    getWorkoutSplitCache,
    getWorkoutSplitsCache,
    saveWorkoutSplitCache,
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

/**
 * Pulls the server's plans down onto the device, when that is safe to do.
 *
 * The refresh is a whole-list replace -- the server's answer is the complete
 * set, so a split deleted on another device has to disappear here -- which
 * makes it destructive to anything the device has that the server has not seen
 * yet. So it is skipped entirely while plan edits are queued: those edits *are*
 * the newer copy, and overwriting them with the server's older one would erase
 * an exercise the user added a moment ago in a gym with no signal.
 *
 * Nothing is thrown or reported. A refresh that cannot run leaves the local
 * plan exactly as it was, which is the copy the screens read anyway.
 */
async function refreshSplitsFromServer(token: string, userId: string) {
    if (isOffline()) {
        return;
    }

    try {
        if ((await countPendingPlanEdits(userId)) > 0) {
            return;
        }

        const response = await getWorkoutSplits(token);
        await saveWorkoutSplitsCache(userId, response.splits);
    } catch (error) {
        console.warn("Workout splits refresh failed:", error);
    }
}

/**
 * The user's plans, read from the device.
 *
 * Local-first in the strict sense: the rows on disk are what the screen
 * renders, and the request above only refreshes them. That is what lets a plan
 * be built, edited and used with no connection at all -- and what stops a
 * just-added exercise from disappearing when a refetch lands a second later
 * carrying the server's copy from before the edit.
 */
export function useWorkoutSplitsQuery() {
    const token = useAuthStore((state) => state.accessToken);
    const userId = useAuthStore((state) => state.user?.id);

    return useQuery({
        queryKey: queryKeys.workouts.splits,
        enabled: Boolean(token && userId),
        staleTime: WORKOUT_STALE_TIME,
        retry: (failureCount) => failureCount < 3,
        retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 4000),
        queryFn: async function () {
            if (!token || !userId) throw new Error("Missing auth token");

            // Local-first: if cached splits already exist on disk, return immediately
            // so the user sees their plans with zero cold-start delay, and refresh in background.
            const cachedSplits = await getWorkoutSplitsCache(userId);
            if (cachedSplits && cachedSplits.length > 0) {
                void refreshSplitsFromServer(token, userId);
                return { success: true, message: "Fetched workout splits", splits: cachedSplits };
            }

            await refreshSplitsFromServer(token, userId);
            const splits = await getWorkoutSplitsCache(userId);

            return { success: true, message: "Fetched workout splits", splits };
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
        retry: (failureCount) => failureCount < 3,
        retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 5000),
        queryFn: async function () {
            if (!token || !userId || !splitId) throw new Error("Missing workout split input");

            // 1. Local-first: If local SQLite cache has this split with exercises, return it IMMEDIATELY.
            // This guarantees instant, resilient loading even during cold starts, expired tokens, or offline.
            const cachedSplit = await getWorkoutSplitCache(userId, splitId);
            if (cachedSplit && cachedSplit.exercises?.length > 0) {
                void refreshSplitsFromServer(token, userId);
                return { success: true, message: "Fetched workout split", split: cachedSplit };
            }

            // 2. Cache miss or empty: Attempt server refresh
            try {
                await refreshSplitsFromServer(token, userId);
                const updatedSplit = await getWorkoutSplitCache(userId, splitId);
                if (updatedSplit && updatedSplit.exercises?.length > 0) {
                    return { success: true, message: "Fetched workout split", split: updatedSplit };
                }
            } catch (error) {
                console.warn("Splits refresh failed on split query:", error);
            }

            // 3. Fallback: Direct single-split fetch from the API.
            // If the bulk /workouts/splits call failed or timed out during server cold-start,
            // direct fetch retrieves this exact split and caches it to SQLite.
            try {
                const directResponse = await getWorkoutSplit(token, splitId);
                if (directResponse?.success && directResponse.split) {
                    await saveWorkoutSplitCache(userId, directResponse.split);
                    return { success: true, message: "Fetched workout split", split: directResponse.split };
                }
            } catch (directError) {
                console.warn("Direct split fetch failed:", directError);
            }

            // 4. Final check: return any local copy if available (even if without exercises yet)
            if (cachedSplit) {
                return { success: true, message: "Fetched workout split", split: cachedSplit };
            }

            throw new Error("Workout split not found");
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

            // Local first, always. The device holds the whole catalog, so the
            // rows below are what the screen renders whether or not the sync
            // above them managed to run -- which is what makes browsing work
            // with no connection.
            if (!isOffline()) {
                try {
                    // Compares versions before downloading anything, and asks
                    // only for what changed. An unchanged catalog costs one
                    // small response instead of two hundred exercises.
                    await syncExerciseCatalog(token);
                } catch (error) {
                    console.warn("Exercise catalog refresh failed:", error);
                }
            }

            const exercises = await getWorkoutCatalogCache(userId);
            if (exercises.length === 0) {
                throw new Error("Exercise catalogue is not available offline yet");
            }

            return {
                success: true,
                message: "Fetched exercise catalogue",
                exercises,
            };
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
