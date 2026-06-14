import { createThemedStyles } from "../../styling/theme";
import React, { useCallback, useEffect, useState } from "react";
import {
    View,
    Text,
    TouchableOpacity,
    ActivityIndicator,
    Modal,
    StyleSheet,
    TextInput,
    ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute } from "@react-navigation/native";
import TopToast from "../../components/TopToast";
import { InterstitialAdManager } from "../../components/ads/InterstitialAdManager";
import { WorkoutSplit } from "../../api/workout";
import { useAuthStore } from "../../store/authStore";
import { useWorkoutStore } from "../../store/workoutStore";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import { useAdEligibility } from "../../hooks/useAdEligibility";
import {
    useWorkoutHistoryQuery,
    useWorkoutSessionsQuery,
    useWorkoutSplitQuery,
} from "../../hooks/queries/useWorkoutQuery";
import {
    useCreateWorkoutExerciseMutation,
    useCreateWorkoutSetMutation,
    useDeleteWorkoutExerciseMutation,
    useDeleteWorkoutSetMutation,
    useFinishWorkoutSessionMutation,
    useUpdateWorkoutSetMutation,
} from "../../hooks/mutations/useWorkoutMutation";
import { colors, fonts, radii, spacing, type } from "../../styling/theme";

type RouteParams = {
    splitId: string;
    splitTitle: string;
    mode?: "active" | "view";
};

type SetDraft = {
    previousReps?: string;
    previousWeight?: string;
    reps: string;
    weight: string;
};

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

export default function WorkoutLogScreen() {
    const navigation = useNavigation<any>();
    const route = useRoute<any>();
    const params = route.params as RouteParams;
    const isReadOnly = params.mode === "view";
    const token = useAuthStore((state) => state.token);
    const userId = useAuthStore(function getUserId(state) {
        return state.user?.id;
    });
    const { isFreeUser } = useAdEligibility();
    const { activeWorkout, resetActiveWorkout } = useWorkoutStore();
    const [isFinishingSession, setIsFinishingSession] = useState(false);

    const exerciseOptions = [
        "Pull Up",
        "Push Up",
        "Bench Press",
        "Squat",
        "Deadlift",
        "Shoulder Press",
        "Barbell Row",
        "Bicep Curl",
        "Lunges",
        "Plank",
    ];

    const splitQuery = useWorkoutSplitQuery(params.splitId);
    const sessionsQuery = useWorkoutSessionsQuery(false);
    const historyQuery = useWorkoutHistoryQuery(isReadOnly);
    const createExerciseMutation = useCreateWorkoutExerciseMutation();
    const createSetMutation = useCreateWorkoutSetMutation();
    const updateSetMutation = useUpdateWorkoutSetMutation();
    const deleteExerciseMutation = useDeleteWorkoutExerciseMutation();
    const deleteSetMutation = useDeleteWorkoutSetMutation();
    const finishSessionMutation = useFinishWorkoutSessionMutation();
    const [split, setSplit] = useState<WorkoutSplit | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [secondsElapsed, setSecondsElapsed] = useState(0);
    const [setDrafts, setSetDrafts] = useState<Record<string, SetDraft[]>>({});
    const [setEditDrafts, setSetEditDrafts] = useState<Record<string, SetDraft>>({});
    const [checkedSets, setCheckedSets] = useState<Record<string, boolean>>({});
    const [pendingDeleteSet, setPendingDeleteSet] = useState<PendingDeleteSet | null>(null);
    const [pendingEndSession, setPendingEndSession] = useState(false);
    const [showExercisePicker, setShowExercisePicker] = useState(false);
    const [selectedExercise, setSelectedExercise] = useState<string | null>(exerciseOptions[0] ?? null);
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [mutatingExerciseId, setMutatingExerciseId] = useState<string | null>(null);
    const loading = splitQuery.isLoading || (isReadOnly && historyQuery.isLoading);

    const patchSplit = useCallback((updater: (current: WorkoutSplit) => WorkoutSplit) => {
        setSplit((current) => (current ? updater(current) : current));
    }, []);

    const applySplit = useCallback(function (nextSplit: WorkoutSplit | null) {
        if (!nextSplit) {
            setSplit(null);
            setSetEditDrafts({});
            return;
        }

        setSplit(nextSplit);

        const nextSetEdits: Record<string, SetDraft> = {};
        nextSplit.exercises.forEach(function (exercise) {
            exercise.sets.forEach(function (set) {
                nextSetEdits[set.id] = {
                    previousReps: String(set.reps),
                    previousWeight: String(set.weight),
                    reps: String(set.reps),
                    weight: String(set.weight),
                };
            });
        });
        setSetEditDrafts(nextSetEdits);
    }, []);

    const promptStopWorkout = useCallback(() => {
        if (isReadOnly || !activeWorkout.sessionId || pendingEndSession || isFinishingSession) {
            navigation.goBack();
            return;
        }

        setPendingEndSession(true);
    }, [activeWorkout.sessionId, isFinishingSession, isReadOnly, navigation, pendingEndSession]);

    const getSetEditDraft = useCallback((setId: string, fallback: SetDraft) => {
        return setEditDrafts[setId] ?? fallback;
    }, [setEditDrafts]);

    const refetchSplit = useCallback(async function () {
        const result = await splitQuery.refetch();
        const response = result.data;

        if (response?.success && response.split) {
            applySplit(response.split);
            setError(null);
        } else if (response) {
            applySplit(null);
            setError(response.message || "Failed to load workout");
        }

        return result;
    }, [applySplit, splitQuery.refetch]);

    useEffect(function () {
        const response = splitQuery.data;

        if (response?.success && response.split) {
            applySplit(response.split);
            setError(null);
            return;
        }

        if (response && !splitQuery.isLoading) {
            applySplit(null);
            setError(response.message || "Failed to load workout");
        }
    }, [applySplit, splitQuery.data, splitQuery.isLoading]);

    useEffect(function () {
        if (splitQuery.isError) {
            applySplit(null);
            setError("Failed to load workout");
        }
    }, [applySplit, splitQuery.isError]);

    useRefreshOnFocus(refetchSplit, Boolean(token && params.splitId));

    useEffect(() => {
        const unsubscribe = navigation.addListener("beforeRemove", (event: any) => {
            if (isReadOnly || !activeWorkout.sessionId || pendingEndSession || isFinishingSession) {
                return;
            }

            event.preventDefault();
            setPendingEndSession(true);
        });

        return unsubscribe;
    }, [activeWorkout.sessionId, isFinishingSession, isReadOnly, navigation, pendingEndSession]);

    useEffect(() => {
        if (isReadOnly) {
            setSecondsElapsed(0);
            return;
        }

        const startedAt = activeWorkout.startedAt;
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
    }, [activeWorkout.startedAt, isReadOnly]);

    const handleAddExercise = async () => {
        if (isReadOnly || !token || !split || !selectedExercise) {
            return;
        }

        try {
            setSaving(true);
            const response = await createExerciseMutation.mutateAsync({
                splitId: split.id,
                title: selectedExercise,
                orderIndex: split.exercises.length,
            });

            if (!response.success) {
                setError(response.message || "Failed to create exercise");
                return;
            }

            const createdExercise = response.exercise;

            if (createdExercise?.id) {
                patchSplit((current) => ({
                    ...current,
                    exercises: [
                        ...current.exercises,
                        {
                            id: createdExercise.id,
                            title: createdExercise.title,
                            targetMuscle: createdExercise.targetMuscle,
                            orderIndex: createdExercise.orderIndex,
                            sets: [],
                        },
                    ],
                }));
            } else {
                await refetchSplit();
            }
        } catch (createError) {
            console.error("Failed to add exercise:", createError);
            setError("Failed to create exercise");
        } finally {
            setSaving(false);
        }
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
                        reps: "0",
                        weight: String(createdSet.weight),
                    },
                }));
            } else {
                await refetchSplit();
            }
        } catch (createError) {
            console.error("Failed to add set:", createError);
            setError("Failed to create set");
        } finally {
            setSaving(false);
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
                setError(response.message || "Failed to delete set");
                return;
            }

            setPendingDeleteSet(null);
        } catch (deleteError) {
            setSplit(previousSplit);
            console.error("Failed to delete set:", deleteError);
            setError("Failed to delete set");
        } finally {
            setSaving(false);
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

    const handleSaveSet = async (set: WorkoutSplit["exercises"][number]["sets"][number]) => {
        if (isReadOnly || !token) {
            return;
        }

        const draft = getSetEditDraft(set.id, {
            previousReps: String(set.reps),
            previousWeight: String(set.weight),
            reps: String(set.reps),
            weight: String(set.weight),
        });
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

        const previousSplit = split;
        const prevChecked = checkedSets[set.id] ?? false;

        try {
            // show checked immediately for instant feedback
            setCheckedSets((prev) => ({ ...prev, [set.id]: true }));
            setSaving(true);
            patchSplit((current) => ({
                ...current,
                exercises: current.exercises.map((exercise) => ({
                    ...exercise,
                    sets: exercise.sets.map((item) =>
                        item.id === set.id
                            ? {
                                  ...item,
                                  reps,
                                  weight,
                              }
                            : item
                    ),
                })),
            }));

            const response = await updateSetMutation.mutateAsync({
                splitId: params.splitId,
                setId: set.id,
                reps,
                weight,
            });

            if (!response.success) {
                setSplit(previousSplit);
                setError(response.message || "Failed to update set");
                return;
            }

            const updatedSet = response.set;

            if (updatedSet) {
                patchSplit((current) => ({
                    ...current,
                    exercises: current.exercises.map((exercise) => ({
                        ...exercise,
                        sets: exercise.sets.map((item) =>
                            item.id === updatedSet.id ? { ...item, ...updatedSet } : item
                        ),
                    })),
                }));
            }
        } catch (updateError) {
            setSplit(previousSplit);
            // rollback checked visual
            setCheckedSets((prev) => {
                const next = { ...prev };
                if (!prevChecked) {
                    delete next[set.id];
                } else {
                    next[set.id] = prevChecked;
                }
                return next;
            });
            console.error("Failed to update set:", updateError);
            setError("Failed to update set");
        } finally {
            setSaving(false);
        }
    };

    const confirmDeleteSet = (setId: string, setNumber: number) => {
        setPendingDeleteSet({ id: setId, setNumber });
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

            setToastMsg("Exercise deleted!");
            await refetchSplit();
        } catch (deleteError) {
            console.error("Failed to delete workout exercise:", deleteError);
            setToastMsg("Failed to delete exercise");
        } finally {
            setMutatingExerciseId(null);
        }
    };

    const toggleSetChecked = async (set: WorkoutSplit["exercises"][number]["sets"][number]) => {
        if (saving) {
            return;
        }

        if (checkedSets[set.id]) {
            setCheckedSets((prev) => {
                const next = { ...prev };
                delete next[set.id];
                return next;
            });
            return;
        }

        await handleSaveSet(set);
    };

    const handleFinish = async () => {
        const resolveSessionId = async () => {
            if (activeWorkout.sessionId) {
                return activeWorkout.sessionId;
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
                console.warn("Failed to recover workout session:", lookupError);
            }

            return null;
        };

        const sessionId = await resolveSessionId();

        if (!token || !sessionId) {
            resetActiveWorkout();
            navigation.goBack();
            return;
        }

        try {
            setSaving(true);
            const durationMinutes = Math.max(0, Math.round(secondsElapsed / 60));
            const completedSetIds = Object.entries(checkedSets)
                .filter(([, isCompleted]) => isCompleted)
                .map(([setId]) => setId);

            const response = await finishSessionMutation.mutateAsync({
                sessionId,
                durationMinutes,
                completedSetIds,
            });

            if (!response.success) {
                setError(response.message || "Failed to finish workout");
                return;
            }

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
        }
    };

    const confirmFinishSession = async () => {
        setPendingEndSession(false);
        setIsFinishingSession(true);

        try {
            await handleFinish();
        } finally {
            setIsFinishingSession(false);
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
                        style={[styles.finishBtn, saving && { opacity: 0.75 }]}
                        onPress={promptStopWorkout}
                        disabled={saving}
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
                                Start the split to add exercises and sets.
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
                                        onPress={() => void handleDeleteExercise(exercise)}
                                        disabled={mutatingExerciseId === exercise.id}
                                    >
                                        <Ionicons name="trash-outline" size={18} color={colors.danger} />
                                    </TouchableOpacity>
                                )}
                            </View>


                            <View style={styles.setHeaderRow}>
                                <Text style={styles.setHeaderCell}>SET</Text>
                                <Text style={styles.setHeaderCell}>PREVIOUS</Text>
                                <Text style={styles.setHeaderCell}>WEIGHT</Text>
                                <Text style={styles.setHeaderCell}>REPS</Text>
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

                                return (
                                    <View key={set.id} style={[styles.setRow, index % 2 === 1 && styles.setRowAlt]}>
                                        {isReadOnly ? (
                                            <Text style={styles.setCell}>{set.setNumber}</Text>
                                        ) : (
                                            <TouchableOpacity
                                                style={styles.setCellButton}
                                                activeOpacity={0.7}
                                                onPress={() => confirmDeleteSet(set.id, set.setNumber)}
                                                disabled={saving}
                                            >
                                                <Text style={styles.setCell}>{set.setNumber}</Text>
                                            </TouchableOpacity>
                                        )}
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
                                                        style={styles.setCellInput}
                                                    />
                                                </View>
                                                <View style={styles.setCellInputWrap}>
                                                    <TextInput
                                                        value={draft.reps}
                                                        onChangeText={(text) => handleUpdateSetField(set.id, "reps", text)}
                                                        keyboardType="numeric"
                                                        selectTextOnFocus
                                                        style={styles.setCellInput}
                                                    />
                                                </View>
                                            </>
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
                                                    onPress={() => void toggleSetChecked(set)}
                                                    disabled={saving}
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
                                return (
                                    <View
                                        key={`${exercise.id}-draft-${draftIndex}`}
                                        style={[styles.setRow, styles.setRowDraft, (exercise.sets.length + draftIndex) % 2 === 1 && styles.setRowAlt]}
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
                                        <View style={styles.setCheckWrap}>
                                            <TouchableOpacity
                                                activeOpacity={0.86}
                                                style={styles.checkCircle}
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

                    {!isReadOnly && <View style={styles.addExerciseCard}>
                        <Text style={styles.addExerciseTitle}>Add Exercise</Text>
                        <TouchableOpacity
                            activeOpacity={0.86}
                            style={styles.exerciseSelectButton}
                            onPress={() => setShowExercisePicker((current) => !current)}
                        >
                            <View>
                                <Text style={styles.exerciseSelectLabel}>Selected exercise</Text>
                                <Text style={styles.exerciseSelectValue}>
                                    {selectedExercise ?? "Choose an exercise"}
                                </Text>
                            </View>
                            <Ionicons
                                name={showExercisePicker ? "chevron-up" : "chevron-down"}
                                size={20}
                                color={colors.accent}
                            />
                        </TouchableOpacity>
                        {showExercisePicker && (
                            <View style={styles.pickerListInline}>
                                {exerciseOptions.map((exerciseName) => {
                                    const isSelected = selectedExercise === exerciseName;
                                    return (
                                        <TouchableOpacity
                                            key={exerciseName}
                                            activeOpacity={0.86}
                                            style={[styles.pickerItem, isSelected && styles.pickerItemSelected]}
                                            onPress={() => {
                                                setSelectedExercise(exerciseName);
                                                setShowExercisePicker(false);
                                            }}
                                        >
                                            <Text
                                                style={[
                                                    styles.pickerItemText,
                                                    isSelected && styles.pickerItemTextSelected,
                                                ]}
                                            >
                                                {exerciseName}
                                            </Text>
                                            {isSelected && (
                                                <Ionicons name="checkmark" size={18} color={colors.onAccent} />
                                            )}
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        )}
                        <TouchableOpacity
                            activeOpacity={0.86}
                            style={styles.addExerciseButton}
                            onPress={handleAddExercise}
                            disabled={saving || !selectedExercise}
                        >
                            <Text style={styles.addExerciseButtonText}>Add Exercise</Text>
                        </TouchableOpacity>
                    </View>}
                </ScrollView>
            )}

            <Modal
                visible={!isReadOnly && !!pendingDeleteSet}
                transparent
                animationType="fade"
                onRequestClose={() => setPendingDeleteSet(null)}
            >
                <View style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: "center", padding: 20 }}>
                    <View style={{ backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 18 }}>
                        <Text style={{ color: colors.text, fontSize: 18, fontWeight: "700", marginBottom: 8 }}>Delete Set</Text>
                        <Text style={{ color: colors.textSecondary, fontSize: 14, marginBottom: 18 }}>
                            Delete set {pendingDeleteSet?.setNumber}?
                        </Text>
                        <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10 }}>
                            <TouchableOpacity
                                onPress={() => setPendingDeleteSet(null)}
                                style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.card }}
                            >
                                <Text style={{ color: colors.text, fontWeight: "600" }}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={handleDeleteSet}
                                style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.danger }}
                            >
                                <Text style={{ color: colors.onDanger, fontWeight: "700" }}>Delete</Text>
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
                        <Text style={{ color: colors.text, fontSize: 18, fontWeight: "700", marginBottom: 8 }}>Finish Workout</Text>
                        <Text style={{ color: colors.textSecondary, fontSize: 14, marginBottom: 18 }}>
                            Are you sure you want to finish?
                        </Text>
                        <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10 }}>
                            <TouchableOpacity
                                onPress={() => setPendingEndSession(false)}
                                style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.card }}
                            >
                                <Text style={{ color: colors.text, fontWeight: "600" }}>Wait</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={confirmFinishSession}
                                style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.danger }}
                            >
                                <Text style={{ color: colors.onDanger, fontWeight: "700" }}>Finish</Text>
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
        fontSize: 20,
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
        fontSize: 15,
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
        fontSize: 11,
        marginBottom: 6,
        textAlign: "center",
    },
    statValue: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 20,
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
        paddingBottom: 28,
    },
    activeBadge: {
        margin: 16,
        marginBottom: 12,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        padding: spacing.lg,
        backgroundColor: colors.card,
    },
    activeBadgeLabel: {
        ...type.label,
        color: colors.textTertiary,
        fontSize: 11,
        marginBottom: 4,
    },
    activeBadgeTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 20,
        marginBottom: 2,
    },
    activeBadgeSubtitle: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 13,
    },
    exerciseCard: {
        marginHorizontal: 10,
        marginBottom: 14,
        backgroundColor: colors.card,
        borderRadius: radii.card,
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
    exerciseSelectButton: {
        borderRadius: 14,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        paddingHorizontal: 14,
        paddingVertical: 14,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    exerciseSelectLabel: {
        color: colors.textSecondary,
        fontSize: 12,
        marginBottom: 4,
    },
    exerciseSelectValue: {
        color: colors.text,
        fontSize: 16,
        fontWeight: "700",
    },
    pickerListInline: {
        gap: 10,
    },
    menuBtn: {
        width: 36,
        height: 36,
        alignItems: "center",
        justifyContent: "center",
    },
    notesText: {
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 14,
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
        fontSize: 16,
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
        fontSize: 11,
        flex: 1,
        textAlign: "center",
    },
    setHeaderCheck: {
        color: colors.text,
        width: "60%",
        fontSize: 11,
        textAlign: "center",
        fontWeight: "400",
    },
    setRow: {
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: 14,
        borderTopWidth: 1,
        borderTopColor: colors.border,
    },
    setRowAlt: {
        backgroundColor: colors.surfaceMuted,
    },
    setRowDraft: {
        backgroundColor: colors.accentSoft,
    },
    setCell: {
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        flex: 1,
        fontSize: 16,
        fontWeight: "700",
        textAlign: "center",
    },
    setCellButton: {
        flex: 1,
    },
    setCellInputWrap: {
        flex: 1,
        paddingHorizontal: 6,
    },
    setCellInput: {
        color: colors.accent,
        fontFamily: fonts.bodyStrong,
        fontSize: 16,
        fontWeight: "700",
        textAlign: "center",
        paddingVertical: 0,
        paddingHorizontal: 0,
        minHeight: 24,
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
    
    },
    addExerciseCard: {
        marginHorizontal: 16,
        marginTop: 6,
        marginBottom: 20,
        backgroundColor: colors.card,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 16,
        gap: 10,
    },
    addExerciseTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
    },
    addExercisepara: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 13,
        fontWeight: "800",
    },
    addExerciseButton: {
        backgroundColor: colors.accent,
        borderRadius: radii.button,
        alignItems: "center",
        justifyContent: "center",
        paddingVertical: 14,
    },
    addExerciseButtonText: {
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 15,
    },
    pickerItem: {
        borderRadius: 14,
        backgroundColor: colors.elevated,
        borderWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: 14,
        paddingVertical: 14,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    pickerItemSelected: {
        backgroundColor: colors.accent,
        borderColor: colors.accent,
    },
    pickerItemText: {
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 15,
        fontWeight: "700",
    },
    pickerItemTextSelected: {
        color: colors.onAccent,
    },
    errorText: {
        color: colors.danger,
        marginHorizontal: 16,
        marginTop: 10,
    },
}));
