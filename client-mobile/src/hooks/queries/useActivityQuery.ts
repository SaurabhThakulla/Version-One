import {
    onlineManager,
    useMutation,
    useQuery,
    useQueryClient,
} from "@tanstack/react-query";

import {
    getActivities,
    getActivity,
    OPEN_ACTIVITY_START_GATE,
    chargeActivityStart,
    createActivityStartKey,
    getActivityStartGate,
    getActivitySummary,
    type Activity,
    type ActivityTypeSummary,
} from "../../api/activity";
import {
    getCachedActivities,
    getPendingActivities,
    isPendingActivityId,
    saveCachedActivities,
} from "../../db/offlineActivity";
import type { ActivityType } from "../../services/activity/activityMath";
import { useAuthStore } from "../../store/authStore";
import { queryKeys } from "./queryKeys";

/** Activities only change through this app's own uploads, which invalidate the
 *  keys directly, so polling on every focus buys nothing but latency. */
const ACTIVITY_STALE_TIME = 5 * 60 * 1000;

const EMPTY_TYPE_SUMMARY: ActivityTypeSummary = {
    count: 0,
    totalDistanceMeters: 0,
    totalMovingSeconds: 0,
    totalCalories: 0,
    longestDistanceMeters: 0,
    bestAverageSpeed: 0,
    bestPaceSecondsPerKm: null,
    lastActivityAt: null,
};

const isOffline = () => !onlineManager.isOnline();

/**
 * Merges what the server has with what is still queued on the device.
 *
 * A run that finished thirty seconds ago has not reached the server yet, and
 * writing the server's list straight over the cache is what would make it
 * vanish from history moments after it was saved.
 */
async function mergePendingActivities(
    userId: string,
    serverActivities: Activity[],
    type?: ActivityType | null
): Promise<Activity[]> {
    try {
        const pending = await getPendingActivities(userId);
        if (pending.length === 0) {
            return serverActivities;
        }

        // The server already applied the type filter to its half. The queued
        // half has to be filtered here too, or asking for runs also returns a
        // ride that happens to be waiting to upload.
        const matching = type
            ? pending.filter((activity) => activity.type === type)
            : pending;

        return [...matching, ...serverActivities];
    } catch {
        return serverActivities;
    }
}

export function useActivitiesQuery(type?: ActivityType | null) {
    const token = useAuthStore((state) => state.accessToken);
    const userId = useAuthStore((state) => state.user?.id);

    return useQuery({
        queryKey: queryKeys.activities.list(type),
        enabled: Boolean(token && userId),
        staleTime: ACTIVITY_STALE_TIME,
        queryFn: async function () {
            if (!token || !userId) throw new Error("Missing auth token");

            try {
                if (isOffline()) {
                    throw new Error("Offline");
                }

                const response = await getActivities(
                    token,
                    type ? { type } : {}
                );
                const merged = await mergePendingActivities(
                    userId,
                    response.activities,
                    type
                );

                // Only the unfiltered list is cached: it is a superset of every
                // filtered view, so caching each filter separately would store
                // the same rows three times and let them drift apart.
                if (!type) {
                    await saveCachedActivities(
                        userId,
                        response.activities
                    );
                }

                return { ...response, activities: merged };
            } catch (error) {
                const cached = await getCachedActivities(userId);
                const pending = await getPendingActivities(userId);
                const combined = [...pending, ...cached].filter(
                    (activity) => !type || activity.type === type
                );

                if (combined.length === 0) throw error;

                return {
                    success: true,
                    message: "Fetched cached activities",
                    activities: combined,
                };
            }
        },
    });
}

export function useActivityQuery(activityId?: string | null) {
    const token = useAuthStore((state) => state.accessToken);
    const userId = useAuthStore((state) => state.user?.id);

    return useQuery({
        queryKey: queryKeys.activities.detail(activityId),
        enabled: Boolean(token && userId && activityId),
        staleTime: ACTIVITY_STALE_TIME,
        queryFn: async function () {
            if (!token || !userId || !activityId) {
                throw new Error("Missing activity id");
            }

            // A queued activity has no server row to fetch. Its full detail is
            // already on the device, so it is read from there rather than
            // requesting an id the server has never seen.
            if (isPendingActivityId(activityId)) {
                const pending = await getPendingActivities(userId);
                const match = pending.find((activity) => activity.id === activityId);
                if (!match) throw new Error("Activity not found");

                return {
                    success: true,
                    message: "Fetched pending activity",
                    activity: match,
                };
            }

            try {
                if (isOffline()) {
                    throw new Error("Offline");
                }
                return await getActivity(token, activityId);
            } catch (error) {
                const cached = await getCachedActivities(userId);
                const match = cached.find((activity) => activity.id === activityId);
                if (!match) throw error;

                return {
                    success: true,
                    message: "Fetched cached activity",
                    activity: match,
                };
            }
        },
    });
}

export function useActivitySummaryQuery(enabled = true) {
    const token = useAuthStore((state) => state.accessToken);

    return useQuery({
        queryKey: queryKeys.activities.summary,
        enabled: Boolean(enabled && token),
        staleTime: ACTIVITY_STALE_TIME,
        queryFn: async function () {
            if (!token) throw new Error("Missing auth token");

            try {
                if (isOffline()) {
                    throw new Error("Offline");
                }
                return await getActivitySummary(token);
            } catch {
                // Totals are a nicety on the dashboard, not the dashboard
                // itself. Zeroes keep the layout intact while offline instead of
                // replacing the whole screen with an error.
                return {
                    success: true,
                    message: "Activity summary unavailable offline",
                    summary: {
                        run: EMPTY_TYPE_SUMMARY,
                        ride: EMPTY_TYPE_SUMMARY,
                    },
                };
            }
        },
    });
}

/**
 * What starting a run or ride costs this account: coins, an ad, or nothing.
 *
 * Fails open: a gate that cannot be read leaves activities startable. A missed
 * ad impression or an uncollected toll is a smaller problem than an app that
 * will not record.
 */
export function useActivityStartGateQuery() {
    const token = useAuthStore((state) => state.accessToken);

    return useQuery({
        queryKey: queryKeys.activities.startGate,
        enabled: Boolean(token),
        staleTime: ACTIVITY_STALE_TIME,
        queryFn: async function () {
            if (!token) throw new Error("Missing auth token");

            try {
                const response = await getActivityStartGate(token);
                return response.data;
            } catch {
                return OPEN_ACTIVITY_START_GATE;
            }
        },
    });
}

/**
 * Pays the coin toll for one start.
 *
 * The gate is written into the cache from the response rather than invalidated,
 * so the balance on screen is the one the server just charged against -- a
 * refetch would race the tap that follows it.
 */
export function useChargeActivityStartMutation() {
    const token = useAuthStore((state) => state.accessToken);
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (activityType: "run" | "ride") => {
            if (!token) throw new Error("Missing auth token");

            return chargeActivityStart(
                token,
                activityType,
                createActivityStartKey(activityType)
            );
        },
        onSuccess: (response) => {
            queryClient.setQueryData(
                queryKeys.activities.startGate,
                response.data.gate
            );
        },
    });
}
