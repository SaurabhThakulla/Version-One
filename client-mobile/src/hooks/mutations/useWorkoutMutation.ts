import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
    finishWorkoutSession,
    startWorkoutSession,
    TEMPORARY_WORKOUT_DESCRIPTION,
    type WorkoutExercise,
    type WorkoutSet,
} from "../../api/workout";
import {
    getRoutineLimit,
    getRoutineLimitMessage,
    RoutineLimitError,
} from "../../constants/routineLimits";
import { useAdEligibility } from "../useAdEligibility";
import {
    countSavedSplitsLocal,
    createExerciseLocal,
    createSetLocal,
    createSplitLocal,
    deleteExerciseLocal,
    deleteSetLocal,
    deleteSplitLocal,
    updateExerciseLocal,
    updateSetLocal,
    updateSplitLocal,
} from "../../db/workoutPlanEdits";
import { requestOfflineWorkoutSync } from "../../db/offlineWorkout";
import { useAuthStore } from "../../store/authStore";
import { getLocalDateKey } from "../../utils/date";
import { applyXpRewardToProfileCache } from "../../utils/xpReward";
import { queryKeys } from "../queries/queryKeys";
import { logAnalyticsEvent } from "../../services/analytics";

function requireToken(token: string | null) {
    if (!token) {
        throw new Error("Missing auth token");
    }

    return token;
}

function requireUserId(userId: string | undefined | null) {
    if (!userId) {
        throw new Error("You need to be signed in to edit a workout.");
    }

    return userId;
}

/**
 * Editing a plan is local work.
 *
 * Every hook below writes the device's own copy and returns -- there is no
 * request in the path, so nothing to spin on, nothing to fail, and nothing to
 * apologise for on a bad connection. What the server still has to be told is
 * queued by `workoutPlanEdits` and replayed by the sync worker afterwards.
 *
 * The response shape is the API's, unchanged, so the screens that read
 * `response.success` or `response.set` carry on reading them. They now always
 * succeed, because writing a row on the device is not something that fails
 * halfway through a set.
 */
function ok<T extends object>(message: string, body: T) {
    return { success: true as const, message, ...body };
}

/**
 * Asks the sync worker to push what was just queued.
 *
 * A request rather than a call: the worker is mounted with the app shell, so if
 * it is listening the edit goes up now, and if it is not -- or there is no
 * connection -- the queue is drained by the next trigger. Either way the caller
 * does not wait for it.
 */
function pushInBackground() {
    setTimeout(requestOfflineWorkoutSync, 0);
}

/**
 * Invalidate the user's own workout data after a write.
 *
 * Deliberately not `queryKeys.workouts.all`: that prefix also covers the
 * exercise catalog, so every set created, edited or deleted during a workout
 * threw away the whole admin-managed catalog and refetched it mid-session.
 * Nothing the user does here can change it.
 */
function invalidateWorkoutData(
    queryClient: ReturnType<typeof useQueryClient>,
    splitId?: string
) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.workouts.splits });
    void queryClient.invalidateQueries({ queryKey: queryKeys.workouts.sessions });
    void queryClient.invalidateQueries({ queryKey: queryKeys.workouts.history });

    if (splitId) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.workouts.split(splitId) });
    }
}

export function useCreateWorkoutSplitMutation() {
    const userId = useAuthStore(function (state) {
        return state.user?.id ?? null;
    });
    const { isPremiumUser } = useAdEligibility();
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async function (payload: { title: string; description?: string }) {
            // Every saved routine is created here, so this is where the limit
            // holds whatever screen asked. An empty workout is not a routine.
            if (payload.description !== TEMPORARY_WORKOUT_DESCRIPTION) {
                const saved = await countSavedSplitsLocal(requireUserId(userId));
                if (saved >= getRoutineLimit(isPremiumUser)) {
                    throw new RoutineLimitError(getRoutineLimitMessage(isPremiumUser));
                }
            }

            const split = await createSplitLocal({
                userId: requireUserId(userId),
                title: payload.title,
                description: payload.description,
            });

            return ok("Workout split created", {
                split,
                splitId: split.id,
            });
        },
        onSuccess: function () {
            invalidateWorkoutData(queryClient);
            pushInBackground();
        },
    });
}

export function useUpdateWorkoutSplitMutation() {
    const userId = useAuthStore(function (state) {
        return state.user?.id ?? null;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async function (payload: {
            splitId: string;
            title?: string;
            description?: string;
        }) {
            const split = await updateSplitLocal({
                userId: requireUserId(userId),
                splitId: payload.splitId,
                title: payload.title,
                description: payload.description,
            });

            return ok("Routine renamed", { split });
        },
        onSuccess: function (_response, payload) {
            invalidateWorkoutData(queryClient, payload.splitId);
            pushInBackground();
        },
    });
}

export function useDeleteWorkoutSplitMutation() {
    const userId = useAuthStore(function (state) {
        return state.user?.id ?? null;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async function (splitId: string) {
            await deleteSplitLocal(requireUserId(userId), splitId);
            return ok("Workout split deleted", {});
        },
        onSuccess: function () {
            invalidateWorkoutData(queryClient);
            pushInBackground();
        },
    });
}

export function useStartWorkoutSessionMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: { splitId: string; notes?: string }) {
            return startWorkoutSession(requireToken(token), payload.splitId, payload.notes ?? "");
        },
        onSuccess: function () {
            void queryClient.invalidateQueries({ queryKey: queryKeys.workouts.sessions });
            void logAnalyticsEvent("workout_started");
        },
    });
}

export function useCreateWorkoutExerciseMutation() {
    const userId = useAuthStore(function (state) {
        return state.user?.id ?? null;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async function (payload: {
            splitId: string;
            exerciseCatalogId?: string | null;
            title: string;
            targetMuscle?: string;
            orderIndex?: number;
        }) {
            const created = await createExerciseLocal({
                userId: requireUserId(userId),
                splitId: payload.splitId,
                exerciseCatalogId: payload.exerciseCatalogId,
                title: payload.title,
                targetMuscle: payload.targetMuscle,
                orderIndex: payload.orderIndex,
            });

            const exercise: WorkoutExercise = {
                id: created.id,
                exerciseCatalogId: payload.exerciseCatalogId ?? null,
                trackingType: "strength",
                title: payload.title,
                targetMuscle: payload.targetMuscle ?? "",
                orderIndex: created.orderIndex,
                sets: [],
            };

            return ok("Exercise added", { exercise, exerciseId: created.id });
        },
        onSuccess: function (_response, payload) {
            invalidateWorkoutData(queryClient, payload.splitId);
            pushInBackground();
        },
    });
}

export function useUpdateWorkoutExerciseMutation() {
    const userId = useAuthStore(function (state) {
        return state.user?.id ?? null;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async function (payload: {
            splitId: string;
            exerciseId: string;
            exerciseCatalogId?: string | null;
            title?: string;
            targetMuscle?: string;
            orderIndex?: number;
        }) {
            const exercise = await updateExerciseLocal({
                userId: requireUserId(userId),
                exerciseId: payload.exerciseId,
                exerciseCatalogId: payload.exerciseCatalogId,
                title: payload.title,
                targetMuscle: payload.targetMuscle,
                orderIndex: payload.orderIndex,
            });

            return ok("Exercise updated", { exercise });
        },
        onSuccess: function (_response, payload) {
            invalidateWorkoutData(queryClient, payload.splitId);
            pushInBackground();
        },
    });
}

export function useCreateWorkoutSetMutation() {
    const userId = useAuthStore(function (state) {
        return state.user?.id ?? null;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async function (payload: {
            splitId: string;
            exerciseId: string;
            setNumber: number;
            reps?: number;
            weight?: number;
            distanceKm?: number;
            durationMinutes?: number;
        }) {
            const created = await createSetLocal({
                userId: requireUserId(userId),
                splitId: payload.splitId,
                exerciseId: payload.exerciseId,
                setNumber: payload.setNumber,
                reps: payload.reps,
                weight: payload.weight,
                distanceKm: payload.distanceKm,
                durationMinutes: payload.durationMinutes,
            });

            const set: WorkoutSet = {
                id: created.id,
                setNumber: created.setNumber,
                reps: created.reps,
                weight: created.weight,
                distanceKm: created.distanceKm,
                durationMinutes: created.durationMinutes,
            };

            return ok("Set added", { set });
        },
        onSuccess: function (_response, payload) {
            invalidateWorkoutData(queryClient, payload.splitId);
            pushInBackground();
        },
    });
}

export function useUpdateWorkoutSetMutation() {
    const userId = useAuthStore(function (state) {
        return state.user?.id ?? null;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async function (payload: {
            splitId: string;
            setId: string;
            setNumber?: number;
            reps?: number;
            weight?: number;
            distanceKm?: number;
            durationMinutes?: number;
        }) {
            await updateSetLocal({
                userId: requireUserId(userId),
                setId: payload.setId,
                setNumber: payload.setNumber,
                reps: payload.reps,
                weight: payload.weight,
                distanceKm: payload.distanceKm,
                durationMinutes: payload.durationMinutes,
            });

            return ok("Set updated", {});
        },
        onSuccess: function (_response, payload) {
            invalidateWorkoutData(queryClient, payload.splitId);
            pushInBackground();
        },
    });
}

export function useDeleteWorkoutExerciseMutation() {
    const userId = useAuthStore(function (state) {
        return state.user?.id ?? null;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async function (payload: { splitId: string; exerciseId: string }) {
            await deleteExerciseLocal(requireUserId(userId), payload.exerciseId);
            return ok("Exercise removed", {});
        },
        onSuccess: function (_response, payload) {
            invalidateWorkoutData(queryClient, payload.splitId);
            pushInBackground();
        },
    });
}

export function useDeleteWorkoutSetMutation() {
    const userId = useAuthStore(function (state) {
        return state.user?.id ?? null;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async function (payload: { splitId: string; setId: string }) {
            await deleteSetLocal(requireUserId(userId), payload.setId);
            return ok("Set removed", {});
        },
        onSuccess: function (_response, payload) {
            invalidateWorkoutData(queryClient, payload.splitId);
            pushInBackground();
        },
    });
}

export function useFinishWorkoutSessionMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: {
            sessionId: string;
            durationMinutes?: number;
            notes?: string;
            localDate?: string;
            completedSetIds?: string[];
        }) {
            return finishWorkoutSession(requireToken(token), payload.sessionId, {
                durationMinutes: payload.durationMinutes,
                notes: payload.notes,
                localDate: payload.localDate ?? getLocalDateKey(),
                completedSetIds: payload.completedSetIds,
            });
        },
        onSuccess: function (response, payload) {
            applyXpRewardToProfileCache(queryClient, response.xpReward);
            void queryClient.invalidateQueries({ queryKey: queryKeys.workouts.sessions });
            void queryClient.invalidateQueries({ queryKey: queryKeys.workouts.history });
            void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
            void logAnalyticsEvent("workout_completed", {
                duration_minutes: payload.durationMinutes ?? 0,
                completed_sets: payload.completedSetIds?.length ?? 0,
            });
        },
    });
}
