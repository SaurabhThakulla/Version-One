import { createThemedStyles } from "../../styling/theme";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
    View,
    Text,
    TouchableOpacity,
    ActivityIndicator,
    Modal,
    TextInput,
    ScrollView,
    AppState,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute } from "@react-navigation/native";
import TopToast from "../../components/TopToast";
import { InterstitialAdManager } from "../../components/ads/InterstitialAdManager";
import { updateWorkoutSet, WorkoutSplit } from "../../api/workout";
import { useAuthStore } from "../../store/authStore";
import {
    ActiveWorkoutSetDraft,
    useActiveWorkoutDraftStore,
} from "../../store/activeWorkoutDraftStore";
import { useWorkoutStore } from "../../store/workoutStore";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import { useAdEligibility } from "../../hooks/useAdEligibility";
import {
    useWorkoutHistoryQuery,
    useWorkoutSessionsQuery,
    useWorkoutSplitQuery,
} from "../../hooks/queries/useWorkoutQuery";
import {
    useCreateWorkoutSetMutation,
    useDeleteWorkoutExerciseMutation,
    useDeleteWorkoutSetMutation,
    useFinishWorkoutSessionMutation,
} from "../../hooks/mutations/useWorkoutMutation";
import { colors, fonts, radii, spacing, type } from "../../styling/theme";

type RouteParams = {
    splitId: string;
    splitTitle: string;
    mode?: "active" | "view";
};

type SetDraft = ActiveWorkoutSetDraft;

type PendingDeleteSet = {
    id: string;
    setNumber: number;
};

function formatDuration(seconds: number) {
    const safeSeconds = Math.max(0, Math.floor(seconds));
    if (safeSeconds < 60) {
        return `${safeSeconds}s`;
    }

    const minutes = Math.floor(safeSeconds / 60);
    const remainingSeconds = safeSeconds % 60;
    if (minutes < 60) {
        return `${minutes}m ${remainingSeconds}s`;
    }

    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    return `${hours}h ${remainingMinutes}m`;
}

function getDefaultSetDraft(set: WorkoutSplit["exercises"][number]["sets"][number]): SetDraft {
    return {
        previousReps: String(set.reps),
        previousWeight: String(set.weight),
        reps: String(set.reps),
        weight: String(set.weight),
    };
}

export default function WorkoutLogScreen() {
    const navigation = useNavigation<any>();
    const route = useRoute<any>();
    const params = route.params as RouteParams;
    const isReadOnly = params.mode === "view";
    const token = useAuthStore((state) => state.accessToken);
    const userId = useAuthStore(function getUserId(state) {
        return state.user?.id;
    });
    const { isFreeUser } = useAdEligibility();
    const { activeWorkout, setActiveWorkout, resetActiveWorkout } = useWorkoutStore();
    const activeDraft = useActiveWorkoutDraftStore((state) => state.draft);
    const startWorkoutDraft = useActiveWorkoutDraftStore((state) => state.startWorkoutDraft);
    const updateWorkoutDraft = useActiveWorkoutDraftStore((state) => state.updateWorkoutDraft);
    const clearWorkoutDraft = useActiveWorkoutDraftStore((state) => state.clearWorkoutDraft);
    const [isFinishingSession, setIsFinishingSession] = useState(false);

    const splitQuery = useWorkoutSplitQuery(params.splitId);
    const sessionsQuery = useWorkoutSessionsQuery(false);
    const historyQuery = useWorkoutHistoryQuery(isReadOnly);
    const createSetMutation = useCreateWorkoutSetMutation();
    const deleteExerciseMutation = useDeleteWorkoutExerciseMutation();
    const deleteSetMutation = useDeleteWorkoutSetMutation();
    const finishSessionMutation = useFinishWorkoutSessionMutation();
    const [split, setSplit] = useState<WorkoutSplit | null>(null);
    const [saving, setSaving] = useState(false);
    // Key (`${exerciseId}-${draftIndex}`) of the draft set currently being
    // saved, so its check renders filled the instant it's tapped instead of
    // only after the create round-trip resolves.
    const [savingDraftKey, setSavingDraftKey] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [secondsElapsed, setSecondsElapsed] = useState(0);
    const [setDrafts, setSetDrafts] = useState<Record<string, SetDraft[]>>({});
    const [setEditDrafts, setSetEditDrafts] = useState<Record<string, SetDraft>>({});
    const [checkedSets, setCheckedSets] = useState<Record<string, boolean>>({});
    const [pendingDeleteSet, setPendingDeleteSet] = useState<PendingDeleteSet | null>(null);
    const [pendingEndSession, setPendingEndSession] = useState(false);
    const [pendingDiscardSession, setPendingDiscardSession] = useState(false);
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [mutatingExerciseId, setMutatingExerciseId] = useState<string | null>(null);
    const [exerciseMenuTarget, setExerciseMenuTarget] = useState<WorkoutSplit["exercises"][number] | null>(null);
    const loading = !split && (splitQuery.isLoading || (isReadOnly && historyQuery.isLoading));
    const activeDraftMatchesScreen = Boolean(
        !isReadOnly &&
        activeDraft &&
        activeDraft.userId === userId &&
        activeDraft.splitId === params.splitId
    );
    const activeSessionId = activeWorkout.sessionId
        ?? (activeDraftMatchesScreen ? activeDraft?.sessionId ?? null : null);
    const activeStartedAt = activeWorkout.startedAt
        ?? (activeDraftMatchesScreen ? activeDraft?.startedAt ?? null : null);
    const finishLocked = saving || isFinishingSession || finishSessionMutation.isPending;
    const splitRef = useRef<WorkoutSplit | null>(null);
    const setDraftsRef = useRef<Record<string, SetDraft[]>>({});
    const setEditDraftsRef = useRef<Record<string, SetDraft>>({});
    const checkedSetsRef = useRef<Record<string, boolean>>({});
    const activeWorkoutRef = useRef(activeWorkout);
    const activeDraftRef = useRef(activeDraft);
    const draftAppliedRef = useRef(false);
    const finishInFlightRef = useRef(false);
    const discardInFlightRef = useRef(false);

    useEffect(() => {
        splitRef.current = split;
    }, [split]);

    useEffect(() => {
        setDraftsRef.current = setDrafts;
    }, [setDrafts]);

    useEffect(() => {
        setEditDraftsRef.current = setEditDrafts;
    }, [setEditDrafts]);

    useEffect(() => {
        checkedSetsRef.current = checkedSets;
    }, [checkedSets]);

    useEffect(() => {
        activeWorkoutRef.current = activeWorkout;
    }, [activeWorkout]);

    useEffect(() => {
        activeDraftRef.current = activeDraft;
    }, [activeDraft]);

    useEffect(() => {
        draftAppliedRef.current = false;
    }, [params.splitId, userId]);

    const patchSplit = useCallback((updater: (current: WorkoutSplit) => WorkoutSplit) => {
        setSplit((current) => (current ? updater(current) : current));
    }, []);

    const applySplit = useCallback(function (
        nextSplit: WorkoutSplit | null,
        options?: { preserveLocalDrafts?: boolean }
    ) {
        if (!nextSplit) {
            setSplit(null);
            setSetEditDrafts({});
            setSetDrafts({});
            setCheckedSets({});
            return;
        }

        setSplit(nextSplit);

        const nextSetEdits: Record<string, SetDraft> = {};
        const validSetIds = new Set<string>();
        const validExerciseIds = new Set<string>();
        const existingSetEdits = options?.preserveLocalDrafts ? setEditDraftsRef.current : {};

        nextSplit.exercises.forEach(function (exercise) {
            validExerciseIds.add(exercise.id);
            exercise.sets.forEach(function (set) {
                validSetIds.add(set.id);
                nextSetEdits[set.id] = existingSetEdits[set.id] ?? getDefaultSetDraft(set);
            });
        });
        setSetEditDrafts(nextSetEdits);

        if (options?.preserveLocalDrafts) {
            setSetDrafts((prev) => {
                const nextDrafts: Record<string, SetDraft[]> = {};
                Object.entries(prev).forEach(([exerciseId, drafts]) => {
                    if (validExerciseIds.has(exerciseId)) {
                        nextDrafts[exerciseId] = drafts;
                    }
                });
                return nextDrafts;
            });
            setCheckedSets((prev) => {
                const nextCheckedSets: Record<string, boolean> = {};
                Object.entries(prev).forEach(([setId, isChecked]) => {
                    if (isChecked && validSetIds.has(setId)) {
                        nextCheckedSets[setId] = true;
                    }
                });
                return nextCheckedSets;
            });
        }
    }, []);

    const promptStopWorkout = useCallback(() => {
        if (isReadOnly || !activeSessionId || pendingEndSession || isFinishingSession) {
            navigation.goBack();
            return;
        }

        setPendingEndSession(true);
    }, [activeSessionId, isFinishingSession, isReadOnly, navigation, pendingEndSession]);

    const getSetEditDraft = useCallback((setId: string, fallback: SetDraft) => {
        return setEditDrafts[setId] ?? fallback;
    }, [setEditDrafts]);

    // Resolve the reps/weight a set was logged with from its inline draft,
    // falling back to the set's stored values when the draft is empty/invalid.
    const resolveLoggedSet = useCallback((set: WorkoutSplit["exercises"][number]["sets"][number]) => {
        const draft = getSetEditDraft(set.id, {
            previousReps: String(set.reps),
            previousWeight: String(set.weight),
            reps: String(set.reps),
            weight: String(set.weight),
        });
        const repsValue = Number(draft.reps.trim());
        const weightValue = Number(draft.weight.trim());

        return {
            reps: Number.isFinite(repsValue) ? Math.max(0, Math.round(repsValue)) : set.reps,
            weight: Number.isFinite(weightValue) ? Math.max(0, weightValue) : set.weight,
        };
    }, [getSetEditDraft]);

    const refetchSplit = useCallback(async function () {
        const result = await splitQuery.refetch();
        const response = result.data;

        if (response?.success && response.split) {
            applySplit(response.split, { preserveLocalDrafts: !isReadOnly });
            setError(null);
        } else if (response) {
            applySplit(null);
            setError(response.message || "Failed to load workout");
        }

        return result;
    }, [applySplit, isReadOnly, splitQuery.refetch]);

    useEffect(function () {
        const response = splitQuery.data;

        if (response?.success && response.split) {
            applySplit(response.split, { preserveLocalDrafts: !isReadOnly });
            setError(null);
            return;
        }

        if (response && !splitQuery.isLoading) {
            applySplit(null);
            setError(response.message || "Failed to load workout");
        }
    }, [applySplit, isReadOnly, splitQuery.data, splitQuery.isLoading]);

    useEffect(function () {
        if (splitQuery.isError) {
            applySplit(null);
            setError("Failed to load workout");
        }
    }, [applySplit, splitQuery.isError]);

    useRefreshOnFocus(refetchSplit, Boolean(token && params.splitId));

    useEffect(() => {
        if (!activeDraftMatchesScreen || !activeDraft || draftAppliedRef.current) {
            return;
        }

        draftAppliedRef.current = true;
        if (activeDraft.split) {
            setSplit(activeDraft.split);
        }
        setSetDrafts(activeDraft.setDrafts ?? {});
        setSetEditDrafts(activeDraft.setEditDrafts ?? {});
        setCheckedSets(activeDraft.checkedSets ?? {});
        setActiveWorkout({
            splitId: activeDraft.splitId,
            splitTitle: activeDraft.splitTitle,
            sessionId: activeDraft.sessionId,
            startedAt: activeDraft.startedAt,
        });
        setError(null);
    }, [activeDraft, activeDraftMatchesScreen, setActiveWorkout]);

    const saveDraftSnapshot = useCallback(async (persistImmediately = false) => {
        const currentSplit = splitRef.current;
        if (isReadOnly || !userId || !currentSplit) {
            return;
        }

        const currentActiveWorkout = activeWorkoutRef.current;
        const currentDraft = activeDraftRef.current;
        const sessionId = currentActiveWorkout.sessionId ?? currentDraft?.sessionId ?? null;
        const startedAt = currentActiveWorkout.startedAt ?? currentDraft?.startedAt ?? new Date().toISOString();
        const splitTitle = currentSplit.title || params.splitTitle;
        const routeParams = {
            splitId: currentSplit.id,
            splitTitle,
            mode: "active" as const,
        };

        if (!currentDraft || currentDraft.userId !== userId || currentDraft.splitId !== currentSplit.id) {
            const nextDraft = await startWorkoutDraft({
                userId,
                splitId: currentSplit.id,
                splitTitle,
                sessionId,
                startedAt,
                split: currentSplit,
                setDrafts: setDraftsRef.current,
                setEditDrafts: setEditDraftsRef.current,
                checkedSets: checkedSetsRef.current,
                routeParams,
            });
            activeDraftRef.current = nextDraft;
            return;
        }

        await updateWorkoutDraft({
            activeWorkoutId: sessionId,
            splitId: currentSplit.id,
            splitTitle,
            sessionId,
            startedAt,
            split: currentSplit,
            setDrafts: setDraftsRef.current,
            setEditDrafts: setEditDraftsRef.current,
            checkedSets: checkedSetsRef.current,
            routeParams,
        }, { persistImmediately });
    }, [
        isReadOnly,
        params.splitTitle,
        startWorkoutDraft,
        updateWorkoutDraft,
        userId,
    ]);

    useEffect(() => {
        if (isReadOnly || !userId || !split) {
            return;
        }

        void saveDraftSnapshot(false);
    }, [checkedSets, isReadOnly, saveDraftSnapshot, setDrafts, setEditDrafts, split, userId]);

    useEffect(() => {
        if (isReadOnly) {
            return;
        }

        const subscription = AppState.addEventListener("change", (state) => {
            if (state !== "active") {
                void saveDraftSnapshot(true);
            }
        });

        return () => subscription.remove();
    }, [isReadOnly, saveDraftSnapshot]);

    useEffect(() => {
        const unsubscribe = navigation.addListener("beforeRemove", (event: any) => {
            // discardInFlightRef guards the re-entrant goBack() fired from
            // confirmDiscardWorkout: the workout is already being discarded, so
            // skip the guard instead of re-prompting with the end-session modal.
            if (
                isReadOnly ||
                !activeSessionId ||
                pendingEndSession ||
                isFinishingSession ||
                discardInFlightRef.current
            ) {
                return;
            }

            event.preventDefault();
            setPendingEndSession(true);
        });

        return unsubscribe;
    }, [activeSessionId, isFinishingSession, isReadOnly, navigation, pendingEndSession]);

    useEffect(() => {
        if (isReadOnly) {
            setSecondsElapsed(0);
            return;
        }

        const startedAt = activeStartedAt;
        if (!startedAt) {
            setSecondsElapsed(0);
            return;
        }

        const updateElapsed = () => {
            const diff = Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000);
            setSecondsElapsed(Math.max(0, diff));
        };

        updateElapsed();
        const timer = setInterval(updateElapsed, 1000);
        return () => clearInterval(timer);
    }, [activeStartedAt, isReadOnly]);

    const handleOpenAddExercise = () => {
        if (!token || !split) {
            return;
        }

        navigation.navigate("WorkoutExerciseSelectScreen", {
            splitId: split.id,
            splitTitle: split.title || params.splitTitle,
        });
    };

    const handleAddSet = (exercise: WorkoutSplit["exercises"][number]) => {
        setSetDrafts((prev) => ({
            ...prev,
            [exercise.id]: [...(prev[exercise.id] ?? []), { reps: "0", weight: "0" }],
        }));
    };

    const handleUpdateDraftSet = (
        exerciseId: string,
        draftIndex: number,
        field: "reps" | "weight",
        value: string
    ) => {
        setSetDrafts((prev) => ({
            ...prev,
            [exerciseId]: (prev[exerciseId] ?? []).map((draft, index) =>
                index === draftIndex ? { ...draft, [field]: value } : draft
            ),
        }));
    };

    const handleSaveDraftSet = async (
        exercise: WorkoutSplit["exercises"][number],
        draftIndex: number
    ) => {
        if (isReadOnly || !token) {
            return;
        }

        const draft = setDrafts[exercise.id]?.[draftIndex];
        if (!draft) {
            return;
        }

        const repsInput = draft.reps.trim();
        const weightInput = draft.weight.trim();
        const reps = Number(repsInput);
        const weight = weightInput ? Number(weightInput) : 0;

        if (!repsInput || !Number.isFinite(reps) || reps < 0) {
            setError("Enter valid reps");
            return;
        }

        if (weightInput && (!Number.isFinite(weight) || weight < 0)) {
            setError("Enter valid weight");
            return;
        }

        try {
            setSaving(true);
            setSavingDraftKey(`${exercise.id}-${draftIndex}`);
            const response = await createSetMutation.mutateAsync({
                splitId: params.splitId,
                exerciseId: exercise.id,
                setNumber: exercise.sets.length + 1,
                reps,
                weight,
            });

            if (!response.success) {
                setError(response.message || "Failed to create set");
                return;
            }

            setSetDrafts((prev) => ({
                ...prev,
                [exercise.id]: (prev[exercise.id] ?? []).filter((_, index) => index !== draftIndex),
            }));

            const createdSet = response.set;

            if (createdSet) {
                patchSplit((current) => ({
                    ...current,
                    exercises: current.exercises.map((item) =>
                        item.id === exercise.id
                            ? {
                                  ...item,
                                  sets: [...item.sets, createdSet],
                              }
                            : item
                    ),
                }));

                setSetEditDrafts((prev) => ({
                    ...prev,
                    [createdSet.id]: {
                        previousReps: String(createdSet.reps),
                        previousWeight: String(createdSet.weight),
                        reps: String(createdSet.reps),
                        weight: String(createdSet.weight),
                    },
                }));

                // Tapping a set's check means "mark it done", so keep it checked
                // once the create resolves — the user shouldn't have to tap the
                // box a second time after the set is saved.
                setCheckedSets((prev) => ({ ...prev, [createdSet.id]: true }));
            } else {
                await refetchSplit();
            }
        } catch (createError) {
            console.error("Failed to add set:", createError);
            setError("Failed to create set");
        } finally {
            setSaving(false);
            setSavingDraftKey(null);
        }
    };

    const handleDeleteSet = async () => {
        if (isReadOnly || !token || !pendingDeleteSet) {
            return;
        }

        const setId = pendingDeleteSet.id;
        if (!token) {
            return;
        }

        const previousSplit = split;
        const previousSetEditDrafts = setEditDrafts;
        const previousCheckedSets = checkedSets;

        patchSplit((current) => ({
            ...current,
            exercises: current.exercises.map((exercise) => ({
                ...exercise,
                sets: exercise.sets.filter((set) => set.id !== setId),
            })),
        }));

        setSetEditDrafts((prev) => {
            if (!prev[setId]) {
                return prev;
            }

            const next = { ...prev };
            delete next[setId];
            return next;
        });
        setCheckedSets((prev) => {
            if (!prev[setId]) return prev;
            const next = { ...prev };
            delete next[setId];
            return next;
        });
        try {
            setSaving(true);
            const response = await deleteSetMutation.mutateAsync({
                splitId: params.splitId,
                setId,
            });

            if (!response.success) {
                setSplit(previousSplit);
                setSetEditDrafts(previousSetEditDrafts);
                setCheckedSets(previousCheckedSets);
                setError(response.message || "Failed to delete set");
                return;
            }

            setPendingDeleteSet(null);
        } catch (deleteError) {
            setSplit(previousSplit);
            setSetEditDrafts(previousSetEditDrafts);
            setCheckedSets(previousCheckedSets);
            console.error("Failed to delete set:", deleteError);
            setError("Failed to delete set");
        } finally {
            setSaving(false);
            finishInFlightRef.current = false;
        }
    };

    const handleUpdateSetField = (setId: string, field: keyof SetDraft, value: string) => {
        setSetEditDrafts((prev) => ({
            ...prev,
            [setId]: {
                ...(prev[setId] ?? { previousReps: "0", previousWeight: "0", reps: "0", weight: "0" }),
                [field]: value,
            },
        }));
    };

    const confirmDeleteSet = (setId: string, setNumber: number) => {
        setPendingDeleteSet({ id: setId, setNumber });
    };

    const handleDeleteDraftSet = (exerciseId: string, draftIndex: number) => {
        setSetDrafts((prev) => {
            const drafts = prev[exerciseId] ?? [];
            const nextDrafts = drafts.filter((_, index) => index !== draftIndex);
            if (nextDrafts.length === drafts.length) {
                return prev;
            }

            const next = { ...prev };
            if (nextDrafts.length === 0) {
                delete next[exerciseId];
            } else {
                next[exerciseId] = nextDrafts;
            }
            return next;
        });
    };

    const getExerciseDrafts = (exerciseId: string) => {
        const drafts = setDrafts[exerciseId];
        return Array.isArray(drafts) ? drafts : [];
    };

    const handleDeleteExercise = async (exercise: WorkoutSplit["exercises"][number]) => {
        if (isReadOnly || !token || mutatingExerciseId === exercise.id) {
            return;
        }

        try {
            setMutatingExerciseId(exercise.id);
            setToastMsg(`Deleting ${exercise.title}...`);
            await new Promise((resolve) => setTimeout(resolve, 350));

            const response = await deleteExerciseMutation.mutateAsync({
                splitId: params.splitId,
                exerciseId: exercise.id,
            });
            if (!response.success) {
                setToastMsg(response.message || "Failed to delete exercise");
                return;
            }

            patchSplit((current) => ({
                ...current,
                exercises: current.exercises.filter((item) => item.id !== exercise.id),
            }));
            setSetDrafts((prev) => {
                if (!prev[exercise.id]) {
                    return prev;
                }

                const next = { ...prev };
                delete next[exercise.id];
                return next;
            });
            setSetEditDrafts((prev) => {
                const next = { ...prev };
                exercise.sets.forEach((set) => {
                    delete next[set.id];
                });
                return next;
            });
            setCheckedSets((prev) => {
                const next = { ...prev };
                exercise.sets.forEach((set) => {
                    delete next[set.id];
                });
                return next;
            });
            setToastMsg("Exercise deleted!");
            await refetchSplit();
        } catch (deleteError) {
            console.error("Failed to delete workout exercise:", deleteError);
            setToastMsg("Failed to delete exercise");
        } finally {
            setMutatingExerciseId(null);
        }
    };

    const handleReplaceExercise = (exercise: WorkoutSplit["exercises"][number]) => {
        setExerciseMenuTarget(null);
        navigation.navigate("WorkoutExerciseSelectScreen", {
            splitId: params.splitId,
            splitTitle: split?.title ?? params.splitTitle,
            replaceExerciseId: exercise.id,
            replaceExerciseTitle: exercise.title,
            replaceOrderIndex: exercise.orderIndex,
        });
    };

    // Marking a set done is local-only for instant feedback — the logged
    // reps/weight are persisted in one batch when the workout is finished, so
    // ticking a set never hits the database mid-workout.
    const toggleSetChecked = (set: WorkoutSplit["exercises"][number]["sets"][number]) => {
        setCheckedSets((prev) => {
            const next = { ...prev };
            if (next[set.id]) {
                delete next[set.id];
            } else {
                next[set.id] = true;
            }
            return next;
        });
    };

    const handleFinish = async () => {
        if (finishInFlightRef.current || finishLocked) {
            return;
        }

        finishInFlightRef.current = true;

        const resolveSessionId = async () => {
            const currentActiveWorkout = activeWorkoutRef.current;
            const currentDraft = activeDraftRef.current;

            if (currentActiveWorkout.sessionId) {
                return currentActiveWorkout.sessionId;
            }

            if (currentDraft?.sessionId && currentDraft.userId === userId && currentDraft.splitId === params.splitId) {
                return currentDraft.sessionId;
            }

            if (!token) {
                return null;
            }

            try {
                const result = await sessionsQuery.refetch();
                const response = result.data;
                if (!response?.success) {
                    return null;
                }

                const activeSession = response.sessions.find(
                    (session) => session.splitId === params.splitId && session.status !== "completed"
                );

                if (activeSession) {
                    return activeSession.id;
                }
            } catch (lookupError) {
            }

            return null;
        };

        const sessionId = await resolveSessionId();

        if (!token || !sessionId) {
            finishInFlightRef.current = false;
            setError("Could not find the active workout session. Try again in a moment.");
            return;
        }

        try {
            setSaving(true);
            const durationMinutes = Math.max(0, Math.round(secondsElapsed / 60));

            const completedSets = (split?.exercises ?? []).flatMap((exercise) =>
                exercise.sets.filter((set) => checkedSets[set.id])
            );
            const completedSetIds = completedSets.map((set) => set.id);

            // Persist any reps/weight edited during the workout in one batch
            // right before finishing, so the saved snapshot reflects what was
            // logged. Done here (not on each tick) to keep checking instant and
            // off the database. Failures are non-fatal — finish then records the
            // set's last stored values.
            const setUpdates = completedSets
                .map((set) => ({ set, ...resolveLoggedSet(set) }))
                .filter(({ set, reps, weight }) => reps !== set.reps || weight !== set.weight);

            if (setUpdates.length > 0) {
                const results = await Promise.allSettled(
                    setUpdates.map(({ set, reps, weight }) =>
                        updateWorkoutSet(token, set.id, { reps, weight })
                    )
                );
                if (results.some((result) => result.status === "rejected")) {
                }
            }

            const response = await finishSessionMutation.mutateAsync({
                sessionId,
                durationMinutes,
                completedSetIds,
            });

            if (!response.success) {
                setError(response.message || "Failed to finish workout");
                return;
            }

            await clearWorkoutDraft(userId);
            resetActiveWorkout();
            await InterstitialAdManager.showAfterCompletion(
                "workout",
                isFreeUser,
                userId
            );
            navigation.replace("WorkoutBreakdownScreen");
        } catch (finishError) {
            console.error("Failed to finish workout:", finishError);
            setError("Failed to finish workout");
        } finally {
            setSaving(false);
            finishInFlightRef.current = false;
        }
    };

    const confirmFinishSession = async () => {
        if (finishLocked) {
            return;
        }

        setPendingEndSession(false);
        setIsFinishingSession(true);

        try {
            await handleFinish();
        } finally {
            setIsFinishingSession(false);
        }
    };

    const confirmDiscardWorkout = async () => {
        if (discardInFlightRef.current || saving) {
            return;
        }

        discardInFlightRef.current = true;
        try {
            setSaving(true);
            await clearWorkoutDraft(userId);
            resetActiveWorkout();
            setPendingDiscardSession(false);

            if (navigation.canGoBack()) {
                navigation.goBack();
            } else {
                navigation.navigate("WorkoutScreen");
            }
        } finally {
            setSaving(false);
            discardInFlightRef.current = false;
        }
    };

    const totalSets = split?.exercises.reduce((count, exercise) => count + exercise.sets.length, 0) ?? 0;
    const totalExercises = split?.exercises.length ?? 0;
    const latestCompletedSession = historyQuery.data?.sessions.find(
        (session) => session.splitId === params.splitId
    ) ?? null;
    const completedSetIds = new Set(
        latestCompletedSession?.snapshot?.exercises.flatMap((exercise) =>
            exercise.sets.map((set) => set.id)
        ) ?? []
    );
    const completedSets = split?.exercises.reduce(
        (count, exercise) => count + exercise.sets.filter((set) => completedSetIds.has(set.id)).length,
        0
    ) ?? 0;
    const activeVolume = split?.exercises.reduce((volume, exercise) => {
        return (
            volume +
            exercise.sets.reduce((setVolume, set) => {
                if (!checkedSets[set.id]) {
                    return setVolume;
                }

                const draft = getSetEditDraft(set.id, {
                    previousReps: String(set.reps),
                    previousWeight: String(set.weight),
                    reps: String(set.reps),
                    weight: String(set.weight),
                });
                const reps = Number(draft.reps.trim());
                const weight = Number(draft.weight.trim());

                if (!Number.isFinite(reps) || !Number.isFinite(weight)) {
                    return setVolume;
                }

                return setVolume + Math.max(0, reps) * Math.max(0, weight);
            }, 0)
        );
    }, 0) ?? 0;
    const totalVolume = isReadOnly ? latestCompletedSession?.totalVolume ?? 0 : activeVolume;

    return (
        <SafeAreaView style={styles.container}>
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />
            <View style={styles.header}>
                <TouchableOpacity style={styles.headerIconBtn} onPress={promptStopWorkout}>
                    <Ionicons name="arrow-back-outline" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>{isReadOnly ? "Split Details" : "Log Workout"}</Text>
                {!isReadOnly && (
                    <TouchableOpacity
                        style={[styles.finishBtn, finishLocked && { opacity: 0.75 }]}
                        onPress={promptStopWorkout}
                        disabled={finishLocked}
                    >
                        <Text style={styles.finishBtnText}>Finish</Text>
                    </TouchableOpacity>
                )}
            </View>

            <View style={styles.statsRow}>
                <View style={styles.statCard}>
                    <Text style={styles.statLabel}>{isReadOnly ? "Exercises" : "Duration"}</Text>
                    <Text style={styles.statValue}>
                        {isReadOnly ? totalExercises : formatDuration(secondsElapsed)}
                    </Text>
                </View>
                <View style={styles.statCard}>
                    <Text style={styles.statLabel}>{isReadOnly ? "Last Volume" : "Volume"}</Text>
                    <Text style={styles.statValue}>{totalVolume} kg</Text>
                </View>
                <View style={styles.statCard}>
                    <Text style={styles.statLabel}>{isReadOnly ? "Completed" : "Sets"}</Text>
                    <Text style={styles.statValue}>
                        {isReadOnly ? `${completedSets}/${totalSets}` : totalSets}
                    </Text>
                </View>
            </View>

            {loading ? (
                <ActivityIndicator color={colors.accent} style={{ marginTop: 24 }} />
            ) : error ? (
                <Text style={styles.errorText}>{error}</Text>
            ) : (
                <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
                    <View style={styles.activeBadge}>
                        <Text style={styles.activeBadgeLabel}>
                            {isReadOnly ? "Split Overview" : "Active Split"}
                        </Text>
                        <Text style={styles.activeBadgeTitle}>{split?.title ?? params.splitTitle}</Text>
                        <Text style={styles.activeBadgeSubtitle}>
                            {split?.description ?? (isReadOnly ? "Saved workout plan" : "Workout in progress")}
                        </Text>
                    </View>

                    {isReadOnly && split?.exercises.length === 0 && (
                        <View style={styles.addExerciseCard}>
                            <Text style={styles.addExerciseTitle}>No exercises in this split</Text>
                            <Text style={styles.addExercisepara}>
                                Add exercises from the catalog to build this split.
                            </Text>
                        </View>
                    )}

                    {split?.exercises.map((exercise) => (
                        <View key={exercise.id} style={styles.exerciseCard}>
                            <View style={styles.exerciseTopRow}>
                                <View style={styles.exerciseAvatar}>
                                    <Text style={styles.exerciseAvatarText}>W</Text>
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.addExerciseTitle}>{exercise.title}</Text>
                                    <Text style={styles.addExercisepara}>
                                        {exercise.sets.length > 0 ? `${exercise.sets.length} sets logged` : "No sets yet"}
                                    </Text>
                                </View>
                                {!isReadOnly && (
                                    <TouchableOpacity
                                        style={styles.menuBtn}
                                        onPress={() => {
                                            setExerciseMenuTarget((current) =>
                                                current?.id === exercise.id ? null : exercise
                                            );
                                        }}
                                        disabled={mutatingExerciseId === exercise.id}
                                    >
                                        <Ionicons name="ellipsis-horizontal" size={20} color={colors.textSecondary} />
                                    </TouchableOpacity>
                                )}
                            </View>

                            {!isReadOnly && exerciseMenuTarget?.id === exercise.id && (
                                <View style={styles.exerciseContextMenu}>
                                    <TouchableOpacity
                                        activeOpacity={0.86}
                                        style={styles.contextMenuItem}
                                        onPress={() => handleReplaceExercise(exercise)}
                                    >
                                        <Ionicons name="swap-horizontal-outline" size={17} color={colors.accent} />
                                        <Text style={styles.contextMenuText}>Replace Exercise</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        activeOpacity={0.86}
                                        style={[styles.contextMenuItem, styles.contextMenuDangerItem]}
                                        onPress={() => {
                                            setExerciseMenuTarget(null);
                                            void handleDeleteExercise(exercise);
                                        }}
                                        disabled={mutatingExerciseId === exercise.id}
                                    >
                                        <Ionicons name="trash-outline" size={17} color={colors.danger} />
                                        <Text style={[styles.contextMenuText, styles.contextMenuDangerText]}>
                                            Delete Exercise
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            )}


                            <View style={styles.setHeaderRow}>
                                <Text style={styles.setHeaderCell}>SET</Text>
                                <Text style={styles.setHeaderCell}>PREVIOUS</Text>
                                <Text style={styles.setHeaderCell}>WEIGHT</Text>
                                <Text style={styles.setHeaderCell}>REPS</Text>
                                {!isReadOnly && <View style={styles.setDeleteWrap} />}
                                <View style={styles.setCheckWrap}>
                                    <Text style={styles.setHeaderCheck}>{isReadOnly ? "✔️" : "OK"}</Text>
                                </View>
                            </View>

                            {exercise.sets.map((set, index) => {
                                const draft = getSetEditDraft(set.id, {
                                    previousReps: String(set.reps),
                                    previousWeight: String(set.weight),
                                    reps: "0",
                                    weight: String(set.weight),
                                });

                                const isSetCompleted = isReadOnly
                                    ? completedSetIds.has(set.id)
                                    : Boolean(checkedSets[set.id]);

                                return (
                                    <View
                                        key={set.id}
                                        style={[
                                            styles.setRow,
                                            index % 2 === 1 && styles.setRowAlt,
                                            isSetCompleted && styles.setRowCompleted,
                                        ]}
                                    >
                                        <Text style={styles.setCell}>{set.setNumber}</Text>
                                        <Text style={styles.setCell}>
                                            {(draft.previousReps ?? String(set.reps))} x {draft.previousWeight ?? String(set.weight)}
                                        </Text>
                                        {isReadOnly ? (
                                            <>
                                                <Text style={styles.setCell}>{set.weight}</Text>
                                                <Text style={styles.setCell}>{set.reps}</Text>
                                            </>
                                        ) : (
                                            <>
                                                <View style={styles.setCellInputWrap}>
                                                    <TextInput
                                                        value={draft.weight}
                                                        onChangeText={(text) => handleUpdateSetField(set.id, "weight", text)}
                                                        keyboardType="numeric"
                                                        selectTextOnFocus
                                                        editable={!saving}
                                                        style={styles.setCellInput}
                                                    />
                                                </View>
                                                <View style={styles.setCellInputWrap}>
                                                    <TextInput
                                                        value={draft.reps}
                                                        onChangeText={(text) => handleUpdateSetField(set.id, "reps", text)}
                                                        keyboardType="numeric"
                                                        selectTextOnFocus
                                                        editable={!saving}
                                                        style={styles.setCellInput}
                                                    />
                                                </View>
                                            </>
                                        )}
                                        {!isReadOnly && (
                                            <View style={styles.setDeleteWrap}>
                                                <TouchableOpacity
                                                    activeOpacity={0.82}
                                                    style={styles.setDeleteButton}
                                                    onPress={() => confirmDeleteSet(set.id, set.setNumber)}
                                                    disabled={saving}
                                                >
                                                    <Ionicons name="trash-outline" size={15} color={colors.danger} />
                                                </TouchableOpacity>
                                            </View>
                                        )}
                                        <View style={styles.setCheckWrap}>
                                            {isReadOnly ? (
                                                <Ionicons
                                                    name={completedSetIds.has(set.id) ? "checkmark-circle" : "ellipse-outline"}
                                                    size={22}
                                                    color={completedSetIds.has(set.id) ? colors.accent : colors.textTertiary}
                                                />
                                            ) : (
                                                <TouchableOpacity
                                                    activeOpacity={0.86}
                                                    style={[
                                                        styles.checkCircle,
                                                        checkedSets[set.id] && styles.checkCircleChecked,
                                                    ]}
                                                    onPress={() => toggleSetChecked(set)}
                                                >
                                                    <Ionicons name="checkmark" size={16} color={colors.text} />
                                                </TouchableOpacity>
                                            )}
                                        </View>
                                    </View>
                                );
                            })}

                            {!isReadOnly && getExerciseDrafts(exercise.id).map((draft, draftIndex) => {
                                const setNumber = exercise.sets.length + draftIndex + 1;
                                const isSavingDraft = savingDraftKey === `${exercise.id}-${draftIndex}`;
                                return (
                                    <View
                                        key={`${exercise.id}-draft-${draftIndex}`}
                                        style={[
                                            styles.setRow,
                                            styles.setRowDraft,
                                            (exercise.sets.length + draftIndex) % 2 === 1 && styles.setRowAlt,
                                            isSavingDraft && styles.setRowCompleted,
                                        ]}
                                    >
                                        <Text style={styles.setCell}>{setNumber}</Text>
                                        <Text style={styles.setCell}>New</Text>
                                        <View style={styles.setCellInputWrap}>
                                            <TextInput
                                                value={draft.weight}
                                                onChangeText={(text) => handleUpdateDraftSet(exercise.id, draftIndex, "weight", text)}
                                                keyboardType="numeric"
                                                selectTextOnFocus
                                                style={styles.setCellInput}
                                            />
                                        </View>
                                        <View style={styles.setCellInputWrap}>
                                            <TextInput
                                                value={draft.reps}
                                                onChangeText={(text) => handleUpdateDraftSet(exercise.id, draftIndex, "reps", text)}
                                                keyboardType="numeric"
                                                selectTextOnFocus
                                                style={styles.setCellInput}
                                            />
                                        </View>
                                        <View style={styles.setDeleteWrap}>
                                            <TouchableOpacity
                                                activeOpacity={0.82}
                                                style={styles.setDeleteButton}
                                                onPress={() => handleDeleteDraftSet(exercise.id, draftIndex)}
                                                disabled={saving}
                                            >
                                                <Ionicons name="trash-outline" size={15} color={colors.danger} />
                                            </TouchableOpacity>
                                        </View>
                                        <View style={styles.setCheckWrap}>
                                            <TouchableOpacity
                                                activeOpacity={0.86}
                                                style={[styles.checkCircle, isSavingDraft && styles.checkCircleChecked]}
                                                onPress={() => handleSaveDraftSet(exercise, draftIndex)}
                                                disabled={saving}
                                            >
                                                <Ionicons name="checkmark" size={16} color={colors.text} />
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                );
                            })}

                            {!isReadOnly && (
                                <TouchableOpacity
                                    activeOpacity={0.86}
                                    style={styles.addSetButton}
                                    onPress={() => handleAddSet(exercise)}
                                    disabled={saving}
                                >
                                    <Text style={styles.addSetButtonText}>+ Add Set</Text>
                                </TouchableOpacity>
                            )}
                        </View>
                    ))}

                </ScrollView>
            )}

            {!loading && !error && split && (
                <View style={styles.bottomActionBar}>
                    <TouchableOpacity
                        activeOpacity={0.86}
                        style={styles.bottomAddExerciseButton}
                        onPress={handleOpenAddExercise}
                        disabled={saving}
                    >
                        <Ionicons name="add-circle-outline" size={20} color={colors.onAccent} />
                        <Text style={styles.addExerciseButtonText}>Add Exercise</Text>
                    </TouchableOpacity>
                </View>
            )}

            <Modal
                visible={!isReadOnly && !!pendingDeleteSet}
                transparent
                animationType="fade"
                onRequestClose={() => setPendingDeleteSet(null)}
            >
                <View style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: "center", padding: 20 }}>
                    <View style={{ backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 18 }}>
                        <Text style={{ color: colors.text, fontSize: 16, fontWeight: "700", marginBottom: 8 }}>Delete Set</Text>
                        <Text style={{ color: colors.textSecondary, fontSize: 12, marginBottom: 18 }}>
                            Delete set {pendingDeleteSet?.setNumber}?
                        </Text>
                        <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10 }}>
                            <TouchableOpacity
                                onPress={() => setPendingDeleteSet(null)}
                                style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.card }}
                            >
                                <Text style={{ color: colors.text, fontSize: 13, fontWeight: "600" }}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={handleDeleteSet}
                                style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.danger }}
                            >
                                <Text style={{ color: colors.onDanger, fontSize: 13, fontWeight: "700" }}>Delete</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            <Modal
                visible={!isReadOnly && pendingEndSession}
                transparent
                animationType="fade"
                onRequestClose={() => setPendingEndSession(false)}
            >
                <View style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: "center", padding: 20 }}>
                    <View style={{ backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 18 }}>
                        <Text style={{ color: colors.text, fontSize: 16, fontWeight: "700", marginBottom: 8 }}>Finish Workout</Text>
                        <Text style={{ color: colors.textSecondary, fontSize: 12, marginBottom: 18 }}>
                            Are you sure you want to finish?
                        </Text>
                        <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10 }}>
                            <TouchableOpacity
                                onPress={() => setPendingEndSession(false)}
                                style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.card }}
                            >
                                <Text style={{ color: colors.text, fontSize: 13, fontWeight: "600" }}>Wait</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={() => {
                                    setPendingEndSession(false);
                                    setPendingDiscardSession(true);
                                }}
                                disabled={finishLocked}
                                style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.dangerBorder, opacity: finishLocked ? 0.65 : 1 }}
                            >
                                <Text style={{ color: colors.danger, fontSize: 13, fontWeight: "700" }}>Discard</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={confirmFinishSession}
                                disabled={finishLocked}
                                style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.danger, opacity: finishLocked ? 0.65 : 1 }}
                            >
                                <Text style={{ color: colors.onDanger, fontSize: 13, fontWeight: "700" }}>
                                    {finishLocked ? "Finishing" : "Finish"}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            <Modal
                visible={!isReadOnly && pendingDiscardSession}
                transparent
                animationType="fade"
                onRequestClose={() => setPendingDiscardSession(false)}
            >
                <View style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: "center", padding: 20 }}>
                    <View style={{ backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 18 }}>
                        <Text style={{ color: colors.text, fontSize: 16, fontWeight: "700", marginBottom: 8 }}>Discard Workout</Text>
                        <Text style={{ color: colors.textSecondary, fontSize: 12, marginBottom: 18 }}>
                            Discard this workout? Your unsaved workout progress will be lost.
                        </Text>
                        <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10 }}>
                            <TouchableOpacity
                                onPress={() => setPendingDiscardSession(false)}
                                style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.card }}
                            >
                                <Text style={{ color: colors.text, fontSize: 13, fontWeight: "600" }}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={confirmDiscardWorkout}
                                disabled={saving}
                                style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.danger, opacity: saving ? 0.65 : 1 }}
                            >
                                <Text style={{ color: colors.onDanger, fontSize: 13, fontWeight: "700" }}>Discard</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

        </SafeAreaView>
    );
}

const styles = createThemedStyles((colors) => ({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    header: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: colors.card,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    headerIconBtn: {
        width: 42,
        height: 42,
        borderRadius: radii.button,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.elevated,
    },
    headerTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
        flex: 1,
        marginLeft: 12,
    },
    finishBtn: {
        backgroundColor: colors.accent,
        paddingHorizontal: 18,
        paddingVertical: 12,
        borderRadius: radii.button,
    },
    finishBtnText: {
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 13,
    },
    statsRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        justifyContent: "space-around",
        paddingHorizontal: 16,
        paddingVertical: 18,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    statCard: {
        flex: 1,
        alignItems: "center",
    },
    statLabel: {
        ...type.label,
        color: colors.textTertiary,
        fontSize: 10,
        marginBottom: 6,
        textAlign: "center",
    },
    statValue: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
        textAlign: "center",
    },
    bodiesCard: {
        width: 80,
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
    },
    scroll: {
        flex: 1,
    },
    scrollContent: {
        paddingBottom: 112,
        alignItems: "stretch",
    },
    activeBadge: {
        width: "100%",
        alignSelf: "stretch",
        marginTop: 16,
        marginBottom: 12,
        borderRadius: 0,
        borderWidth: 1,
        borderColor: colors.border,
        padding: spacing.lg,
        backgroundColor: colors.card,
    },
    activeBadgeLabel: {
        ...type.label,
        color: colors.textTertiary,
        fontSize: 10,
        marginBottom: 4,
    },
    activeBadgeTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
        marginBottom: 2,
    },
    activeBadgeSubtitle: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 12,
    },
    exerciseCard: {
        position: "relative",
        width: "100%",
        alignSelf: "stretch",
        marginBottom: 14,
        backgroundColor: colors.card,
        borderRadius: 0,
        borderWidth: 1,
        borderColor: colors.border,
        padding: spacing.lg,
    },
    exerciseTopRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginBottom: 10,
    },
    exerciseAvatar: {
        width: 46,
        height: 46,
        borderRadius: 28,
        backgroundColor: colors.accent,
        alignItems: "center",
        justifyContent: "center",
    },
    exerciseAvatarText: {
        color: colors.onAccent,
        fontWeight: "900",
    },
    menuBtn: {
        width: 36,
        height: 36,
        borderRadius: 10,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.elevated,
    },
    notesText: {
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 12,
        marginBottom: 16,
    },
    restRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginBottom: 16,
    },
    restText: {
        color: colors.text,
        fontSize: 14,
    },
    setHeaderRow: {
        flexDirection: "row",
        marginTop:5,
        alignItems: "center",
        paddingBottom: 10,
    },
    setHeaderCell: {
        ...type.label,
        color: colors.textTertiary,
        fontSize: 10,
        flex: 1,
        textAlign: "center",
    },
    setHeaderCheck: {
        color: colors.text,
        width: "60%",
        fontSize: 10,
        textAlign: "center",
        fontWeight: "400",
    },
    setRow: {
        position: "relative",
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: 14,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        overflow: "visible",
    },
    setRowAlt: {
        backgroundColor: colors.surfaceMuted,
    },
    setRowDraft: {
        backgroundColor: colors.accentSoft,
    },
    setRowCompleted: {
        backgroundColor: colors.accentStrong,
        borderTopColor: colors.accentBorder,
    },
    setCell: {
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        flex: 1,
        fontSize: 14,
        fontWeight: "700",
        textAlign: "center",
    },
    setCellInputWrap: {
        flex: 1,
        paddingHorizontal: 6,
    },
    setCellInput: {
        color: colors.accent,
        fontFamily: fonts.bodyStrong,
        fontSize: 14,
        fontWeight: "700",
        textAlign: "center",
        paddingVertical: 0,
        paddingHorizontal: 0,
        minHeight: 24,
    },
    setDeleteWrap: {
        width: 34,
        alignItems: "center",
        justifyContent: "center",
    },
    setDeleteButton: {
        width: 30,
        height: 30,
        borderRadius: 8,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.elevated,
    },
    setCheckWrap: {
        width: 34,
        alignItems: "center",
        justifyContent: "center",
    },
    checkCircle: {
        width: 30,
        height: 30,
        borderRadius: 6,
        borderWidth: 1.5,
        borderColor: colors.borderStrong,
        backgroundColor: "transparent",
        alignItems: "center",
        justifyContent: "center",
    },
    checkCircleChecked: {
        backgroundColor: colors.accent,
        borderColor: colors.accent,
    },
    addSetButton: {
        marginTop: 14,
        width:"100%",
        backgroundColor: colors.elevated,
        borderRadius: radii.button,
        alignItems: "center",
        paddingHorizontal: 12,
        paddingVertical: 12,
    },
    
    addSetButtonText: {
        color: colors.accent,
        fontFamily: fonts.button,
        fontSize: 13,
    
    },
    addExerciseCard: {
        width: "100%",
        alignSelf: "stretch",
        marginTop: 6,
        marginBottom: 20,
        backgroundColor: colors.card,
        borderRadius: 0,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 16,
        gap: 10,
    },
    addExerciseTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 16,
    },
    addExercisepara: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 12,
        fontWeight: "800",
    },
    bottomActionBar: {
        borderTopWidth: 1,
        borderTopColor: colors.border,
        backgroundColor: colors.card,
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 12,
    },
    bottomAddExerciseButton: {
        backgroundColor: colors.accent,
        borderRadius: radii.button,
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "row",
        gap: 8,
        paddingVertical: 14,
    },
    addExerciseButtonText: {
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 13,
    },
    exerciseContextMenu: {
        position: "absolute",
        top: 58,
        right: 18,
        width: 196,
        borderRadius: radii.button,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        padding: 6,
        gap: 4,
        zIndex: 40,
        elevation: 10,
    },
    contextMenuItem: {
        minHeight: 38,
        borderRadius: 9,
        flexDirection: "row",
        alignItems: "center",
        gap: 9,
        paddingHorizontal: 10,
        backgroundColor: colors.elevated,
    },
    contextMenuDangerItem: {
        backgroundColor: colors.dangerSoft,
    },
    contextMenuText: {
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 12,
    },
    contextMenuDangerText: {
        color: colors.danger,
    },
    errorText: {
        color: colors.danger,
        fontSize: 12,
        marginHorizontal: 16,
        marginTop: 10,
    },
}));
