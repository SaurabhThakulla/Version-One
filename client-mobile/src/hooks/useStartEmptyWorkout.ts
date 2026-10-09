import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useState } from "react";

import { TEMPORARY_WORKOUT_DESCRIPTION } from "../api/workout";
import { useCreateWorkoutSplitMutation } from "./mutations/useWorkoutMutation";
import { useActiveWorkoutDraftStore } from "../store/activeWorkoutDraftStore";
import { useAuthStore } from "../store/authStore";
import { useWorkoutStore } from "../store/workoutStore";
import type { RootStackParamList } from "../types/types";

/**
 * Starts a workout with no routine behind it and opens it -- the same steps as
 * "Start Empty Workout" on the Workout tab -- optionally with the quick-log box
 * already filled in. A workout that is already running is reopened instead of
 * replaced.
 */
export function useStartEmptyWorkout() {
    const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
    const userId = useAuthStore((state) => state.user?.id);
    const { activeWorkout, setActiveWorkout } = useWorkoutStore();
    const activeDraft = useActiveWorkoutDraftStore((state) => state.draft);
    const startWorkoutDraft = useActiveWorkoutDraftStore((state) => state.startWorkoutDraft);
    const createSplitMutation = useCreateWorkoutSplitMutation();
    const [isStarting, setIsStarting] = useState(false);

    const start = async (options: { quickLogPrefill?: string } = {}) => {
        if (!userId || isStarting) return;

        const runningDraft = activeDraft && activeDraft.userId === userId ? activeDraft : null;
        if (runningDraft || activeWorkout.splitId) {
            navigation.navigate("WorkoutLogScreen", {
                splitId: runningDraft?.splitId ?? activeWorkout.splitId!,
                splitTitle: runningDraft?.splitTitle ?? activeWorkout.splitTitle ?? "Workout",
                mode: "active",
                quickLogPrefill: options.quickLogPrefill,
            });
            return;
        }

        setIsStarting(true);
        try {
            const response = await createSplitMutation.mutateAsync({
                title: "Empty Workout",
                description: TEMPORARY_WORKOUT_DESCRIPTION,
            });
            const split = response.split;
            if (!response.success || !split) return;

            const startedAt = new Date().toISOString();
            setActiveWorkout({ splitId: split.id, splitTitle: split.title, sessionId: null, startedAt });
            await startWorkoutDraft({
                userId,
                splitId: split.id,
                splitTitle: split.title,
                sessionId: null,
                startedAt,
                split,
            });
            navigation.navigate("WorkoutLogScreen", {
                splitId: split.id,
                splitTitle: split.title,
                mode: "active",
                quickLogPrefill: options.quickLogPrefill,
            });
        } finally {
            setIsStarting(false);
        }
    };

    return { start, isStarting };
}
