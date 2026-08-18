import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
    createWorkoutExercise,
    createWorkoutSet,
    createWorkoutSplit,
    deleteWorkoutExercise,
    deleteWorkoutSet,
    deleteWorkoutSplit,
    finishWorkoutSession,
    startWorkoutSession,
    updateWorkoutExercise,
    updateWorkoutSet,
} from "../../api/workout";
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
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: { title: string; description?: string }) {
            return createWorkoutSplit(requireToken(token), payload);
        },
        onSuccess: function () {
            invalidateWorkoutData(queryClient);
        },
    });
}

export function useDeleteWorkoutSplitMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (splitId: string) {
            return deleteWorkoutSplit(requireToken(token), splitId);
        },
        onSuccess: function () {
            invalidateWorkoutData(queryClient);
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
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: {
            splitId: string;
            exerciseCatalogId?: string | null;
            title: string;
            targetMuscle?: string;
            orderIndex?: number;
        }) {
            return createWorkoutExercise(requireToken(token), payload.splitId, {
                exerciseCatalogId: payload.exerciseCatalogId,
                title: payload.title,
                targetMuscle: payload.targetMuscle,
                orderIndex: payload.orderIndex,
            });
        },
        onSuccess: function (_response, payload) {
            invalidateWorkoutData(queryClient, payload.splitId);
        },
    });
}

export function useUpdateWorkoutExerciseMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: {
            splitId: string;
            exerciseId: string;
            exerciseCatalogId?: string | null;
            title?: string;
            targetMuscle?: string;
            orderIndex?: number;
        }) {
            return updateWorkoutExercise(requireToken(token), payload.exerciseId, {
                exerciseCatalogId: payload.exerciseCatalogId,
                title: payload.title,
                targetMuscle: payload.targetMuscle,
                orderIndex: payload.orderIndex,
            });
        },
        onSuccess: function (_response, payload) {
            invalidateWorkoutData(queryClient, payload.splitId);
        },
    });
}

export function useCreateWorkoutSetMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: {
            splitId: string;
            exerciseId: string;
            setNumber: number;
            reps?: number;
            weight?: number;
            distanceKm?: number;
            durationMinutes?: number;
        }) {
            return createWorkoutSet(requireToken(token), payload.exerciseId, {
                setNumber: payload.setNumber,
                reps: payload.reps,
                weight: payload.weight,
                distanceKm: payload.distanceKm,
                durationMinutes: payload.durationMinutes,
            });
        },
        onSuccess: function (_response, payload) {
            invalidateWorkoutData(queryClient, payload.splitId);
        },
    });
}

export function useUpdateWorkoutSetMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: {
            splitId: string;
            setId: string;
            setNumber?: number;
            reps?: number;
            weight?: number;
            distanceKm?: number;
            durationMinutes?: number;
        }) {
            return updateWorkoutSet(requireToken(token), payload.setId, {
                setNumber: payload.setNumber,
                reps: payload.reps,
                weight: payload.weight,
                distanceKm: payload.distanceKm,
                durationMinutes: payload.durationMinutes,
            });
        },
        onSuccess: function (_response, payload) {
            invalidateWorkoutData(queryClient, payload.splitId);
        },
    });
}

export function useDeleteWorkoutExerciseMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: { splitId: string; exerciseId: string }) {
            return deleteWorkoutExercise(requireToken(token), payload.exerciseId);
        },
        onSuccess: function (_response, payload) {
            invalidateWorkoutData(queryClient, payload.splitId);
        },
    });
}

export function useDeleteWorkoutSetMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: { splitId: string; setId: string }) {
            return deleteWorkoutSet(requireToken(token), payload.setId);
        },
        onSuccess: function (_response, payload) {
            invalidateWorkoutData(queryClient, payload.splitId);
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
