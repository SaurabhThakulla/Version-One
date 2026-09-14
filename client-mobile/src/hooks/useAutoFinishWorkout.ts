import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";
import { AppState } from "react-native";

import { autoFinishStaleWorkoutDraft } from "../services/workout/autoFinishWorkout";
import { AUTO_FINISH_AFTER_MS } from "../services/workout/workoutCompletion";
import { useActiveWorkoutDraftStore } from "../store/activeWorkoutDraftStore";
import { useAuthStore } from "../store/authStore";
import { useWorkoutStore } from "../store/workoutStore";
import { queryKeys } from "./queries/queryKeys";

/**
 * Finishes a workout the user walked away from.
 *
 * An active workout lives on the device until someone taps finish, so one that
 * is forgotten stays open indefinitely -- the bubble never clears, and the sets
 * that were logged never become a record. After six hours this closes it out
 * with exactly what was ticked.
 *
 * Checked when the app opens and whenever it returns to the foreground, plus on
 * a slow timer for a session that ages out while the app is left open. Those
 * are the only moments the answer can change, and the check itself is a
 * subtraction against one timestamp.
 */

/** Slow on purpose: this only has to notice within a few minutes of the mark. */
const POLL_INTERVAL_MS = 5 * 60 * 1000;

export function useAutoFinishWorkout() {
    const queryClient = useQueryClient();
    const userId = useAuthStore((state) => state.user?.id ?? null);
    const resetActiveWorkout = useWorkoutStore((state) => state.resetActiveWorkout);

    const check = useCallback(async () => {
        const { draft, clearWorkoutDraft } = useActiveWorkoutDraftStore.getState();

        // Read from the store rather than through the hook so the timer does not
        // capture a stale draft between renders.
        if (!draft || !userId || draft.userId !== userId) {
            return;
        }

        try {
            const outcome = await autoFinishStaleWorkoutDraft(draft);
            if (outcome.status === "not-stale") {
                return;
            }

            // Cleared on both outcomes: a workout with nothing ticked has no
            // record to keep, and one that was queued is no longer active. In
            // either case leaving the draft would re-run this every tick.
            await clearWorkoutDraft(userId);
            resetActiveWorkout();

            if (outcome.status === "finished") {
                void queryClient.invalidateQueries({ queryKey: queryKeys.workouts.all });
                void queryClient.invalidateQueries({ queryKey: queryKeys.offlineQueue(userId) });
            }
        } catch (error) {
            // A failed auto-finish leaves the draft exactly as it was, so the
            // workout is still there to be finished by hand or by the next tick.
            console.warn("Auto-finish check failed:", error);
        }
    }, [queryClient, resetActiveWorkout, userId]);

    useEffect(() => {
        if (!userId) {
            return;
        }

        void check();

        const timer = setInterval(() => void check(), POLL_INTERVAL_MS);
        const subscription = AppState.addEventListener("change", (status) => {
            if (status === "active") {
                void check();
            }
        });

        return () => {
            clearInterval(timer);
            subscription.remove();
        };
    }, [check, userId]);

    return { autoFinishWindowMs: AUTO_FINISH_AFTER_MS };
}
