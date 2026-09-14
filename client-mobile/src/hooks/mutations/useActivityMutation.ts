import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
    deleteActivity,
    type ActivityAchievement,
    type CreateActivityPayload,
} from "../../api/activity";
import {
    enqueueActivityUpload,
    getPendingActivityId,
    isPendingActivityId,
    toPendingActivity,
} from "../../db/offlineActivity";
import { requestOfflineWorkoutSync } from "../../db/offlineWorkout";
import { getActivityUpload } from "../../db/offlineActivity";
import { useAuthStore } from "../../store/authStore";
import { queryKeys } from "../queries/queryKeys";

export type SaveActivityResult = {
    /** Local id until the upload lands; the completion screen opens on this. */
    localActivityId: string;
    clientMutationId: string;
};

/**
 * Saves a finished activity.
 *
 * Local-first, exactly like finishing a workout: the activity is written to the
 * device and queued, then the sync worker uploads it. The user's run is never
 * waiting on a network round trip at the one moment they most expect it to be
 * safe.
 */
export function useSaveActivityMutation() {
    const queryClient = useQueryClient();
    const userId = useAuthStore((state) => state.user?.id ?? null);

    return useMutation({
        mutationFn: async (
            payload: Omit<CreateActivityPayload, "clientMutationId">
        ): Promise<SaveActivityResult> => {
            if (!userId) {
                throw new Error("You need to be signed in to save an activity.");
            }

            const { clientMutationId } = await enqueueActivityUpload({
                userId,
                payload,
            });

            return {
                localActivityId: getPendingActivityId(clientMutationId),
                clientMutationId,
            };
        },
        onSuccess: () => {
            void queryClient.invalidateQueries({
                queryKey: queryKeys.activities.all,
            });
            // The offline worker is mounted with the app shell, so this is a
            // request rather than a call: if it is listening the upload starts
            // now, and if it is not the queue is picked up on the next run.
            setTimeout(requestOfflineWorkoutSync, 0);
        },
    });
}

export function useDeleteActivityMutation() {
    const queryClient = useQueryClient();
    const token = useAuthStore((state) => state.accessToken);

    return useMutation({
        mutationFn: async (activityId: string) => {
            if (isPendingActivityId(activityId)) {
                throw new Error(
                    "This activity is still uploading. Try again once it has synced."
                );
            }

            if (!token) {
                throw new Error("Missing auth token");
            }

            return deleteActivity(token, activityId);
        },
        onSuccess: () => {
            void queryClient.invalidateQueries({
                queryKey: queryKeys.activities.all,
            });
        },
    });
}

/**
 * Reads back a queued activity by its mutation id.
 *
 * The completion screen shows the run the moment it is saved, before any upload
 * has happened, so it reads the queued copy rather than waiting for a server id
 * that may be minutes away on a bad connection.
 */
export async function readQueuedActivity(clientMutationId: string) {
    const row = await getActivityUpload(clientMutationId);
    if (!row) {
        return null;
    }

    try {
        return toPendingActivity(
            row,
            JSON.parse(row.payloadJson) as CreateActivityPayload
        );
    } catch {
        return null;
    }
}

export type { ActivityAchievement };
