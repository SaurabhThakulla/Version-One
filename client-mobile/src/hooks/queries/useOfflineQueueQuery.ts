import { useQuery } from "@tanstack/react-query";

import { getUnsyncedFoodLogs } from "../../db/offlineFood";
import {
    getCachedCompletedWorkouts,
    getPendingSessionId,
    getUnsyncedWorkoutCompletions,
    type OfflineWorkoutCompletionPayload,
} from "../../db/offlineWorkout";
import { getPendingActivities } from "../../db/offlineActivity";
import { formatDistanceKm } from "../../services/activity/activityMath";
import { useAuthStore } from "../../store/authStore";
import { queryKeys } from "./queryKeys";

/** One thing the device has saved that the server has not accepted yet. */
export type PendingSyncItem = {
    id: string;
    kind: "workout" | "meal" | "activity";
    title: string;
    detail: string;
    /** Failed upload attempts so far. Zero means it has not been tried yet. */
    attemptCount?: number;
};

/** How often the list re-reads itself while something is still waiting, so it
 *  empties as uploads land instead of going stale behind the user. */
const QUEUE_POLL_MS = 4000;

function formatDay(value: string) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        return value;
    }

    return date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function formatMealType(mealType: string) {
    return mealType.charAt(0).toUpperCase() + mealType.slice(1).toLowerCase();
}

function readSnapshotName(nutrientsSnapshot: string) {
    try {
        const parsed = JSON.parse(nutrientsSnapshot) as { name?: string };
        return parsed.name?.trim() || null;
    } catch (error) {
        return null;
    }
}

function readCompletionPayload(payloadJson: string) {
    try {
        return JSON.parse(payloadJson) as OfflineWorkoutCompletionPayload;
    } catch (error) {
        return null;
    }
}

async function buildPendingSyncItems(userId: string): Promise<PendingSyncItem[]> {
    const [workoutCompletions, foodLogs, activities] = await Promise.all([
        getUnsyncedWorkoutCompletions(userId),
        getUnsyncedFoodLogs(userId),
        getPendingActivities(userId),
    ]);

    if (
        workoutCompletions.length === 0 &&
        foodLogs.length === 0 &&
        activities.length === 0
    ) {
        return [];
    }

    // The queue row knows which split was trained but not what it was called,
    // and an empty workout's split is gone from the saved list anyway. The
    // finished workout itself is sitting in the history cache under the id of
    // the upload that is holding it, which is where its name still lives.
    const cachedSessions = workoutCompletions.length > 0
        ? await getCachedCompletedWorkouts(userId)
        : [];
    const titleBySessionId = new Map(
        cachedSessions.map((session) => [session.id, session.snapshot?.title])
    );

    const workoutItems = workoutCompletions.map((completion): PendingSyncItem => {
        const payload = readCompletionPayload(completion.payloadJson);
        const title = titleBySessionId.get(getPendingSessionId(completion.clientMutationId));
        const duration = payload ? `${payload.durationMinutes} min` : null;
        const day = payload ? formatDay(payload.startedAt) : formatDay(completion.createdAt);

        return {
            id: completion.clientMutationId,
            kind: "workout",
            title: title?.trim() || "Workout",
            detail: [duration, day].filter(Boolean).join(" • "),
            // Surfaced so a queue that is stuck looks different from one that
            // is merely waiting. An item retried several times is a signal
            // worth showing rather than hiding behind "waiting to upload".
            attemptCount: completion.attemptCount ?? 0,
        };
    });

    const mealItems = foodLogs.map((log): PendingSyncItem => ({
        id: log.clientMutationId,
        kind: "meal",
        title: readSnapshotName(log.nutrientsSnapshot) || "Meal",
        detail: [formatMealType(log.mealType), formatDay(log.diaryDate)].join(" • "),
    }));

    const activityItems = activities.map((activity): PendingSyncItem => ({
        id: activity.id,
        kind: "activity",
        title: activity.type === "run" ? "Run" : "Ride",
        detail: [
            `${formatDistanceKm(activity.distanceMeters)} km`,
            formatDay(activity.startedAt),
        ].join(" • "),
    }));

    // Grouped by kind, oldest first within each — the queues are read in that
    // order, and a workout or a recorded route is the bigger thing to have gone
    // missing than a single meal.
    return [...workoutItems, ...activityItems, ...mealItems];
}

export function useOfflineQueueQuery(enabled = true) {
    const userId = useAuthStore((state) => state.user?.id);

    // Spelled out because `refetchInterval` reads the query's own data, which
    // TypeScript will not infer and resolve in the same breath.
    return useQuery<PendingSyncItem[]>({
        queryKey: queryKeys.offlineQueue(userId),
        enabled: Boolean(enabled && userId),
        // Local reads only, so nothing here is ever worth serving stale.
        staleTime: 0,
        refetchInterval: (query) => (query.state.data?.length ? QUEUE_POLL_MS : false),
        queryFn: function () {
            if (!userId) throw new Error("Missing user");
            return buildPendingSyncItems(userId);
        },
    });
}
