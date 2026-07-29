import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
    addTask,
    deleteTask,
    editTask,
    TaskPayload,
    updateTask,
} from "../../api/tasks";
import { useAuthStore } from "../../store/authStore";
import { queryKeys } from "../queries/queryKeys";
import { logAnalyticsEvent } from "../../services/analytics";

function requireToken(token: string | null) {
    if (!token) {
        throw new Error("Missing auth token");
    }

    return token;
}

function invalidateTaskData(queryClient: ReturnType<typeof useQueryClient>) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.home.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
    void queryClient.invalidateQueries({ queryKey: queryKeys.leaderboard });
}


function invalidateTaskStatusDependents(
    queryClient: ReturnType<typeof useQueryClient>
) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.home.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
    void queryClient.invalidateQueries({ queryKey: queryKeys.leaderboard });
}
export function useAddTaskMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: TaskPayload) {
            return addTask(requireToken(token), payload);
        },
        onSuccess: function () {
            invalidateTaskData(queryClient);
            void logAnalyticsEvent("task_created");
        },
    });
}

export function useUpdateTaskMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: {
            taskId: string;
            status: boolean;
            date?: string;
            currentDate?: string;
            timezoneOffsetMinutes?: number;
        }) {
            return updateTask(
                requireToken(token),
                payload.taskId,
                payload.status,
                payload.date,
                payload.currentDate,
                payload.timezoneOffsetMinutes
            );
        },
        onSuccess: function (_response, payload) {
            invalidateTaskStatusDependents(queryClient);
            void logAnalyticsEvent("task_status_changed", {
                completed: payload.status,
                source: "task_mutation",
            });
        },
    });
}

export function useDeleteTaskMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (taskId: string) {
            return deleteTask(requireToken(token), taskId);
        },
        onSuccess: function () {
            invalidateTaskData(queryClient);
        },
    });
}

export function useEditTaskMutation() {
    const token = useAuthStore((state) => state.accessToken);
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (payload: { taskId: string; title: string }) =>
            editTask(requireToken(token), payload.taskId, {
                title: payload.title,
            }),
        onSuccess: () => invalidateTaskData(queryClient),
    });
}
