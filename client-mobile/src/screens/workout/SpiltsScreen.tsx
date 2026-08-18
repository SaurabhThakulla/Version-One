import React, { useMemo, useState } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator, Modal } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import CreateActionCard from "../../components/ui/CreateActionCard";
import AppCalendarModal from "../../components/ui/AppCalendarModal";
import { useAuthStore } from "../../store/authStore";
import { useActiveWorkoutDraftStore } from "../../store/activeWorkoutDraftStore";
import { useWorkoutStore } from "../../store/workoutStore";
import { styles } from "../../styling/workout/spiltsScreen";
import { CompletedWorkoutSession, TEMPORARY_WORKOUT_DESCRIPTION, WorkoutSplit } from "../../api/workout";
import {
    useWorkoutCatalogQuery,
    useWorkoutHistoryQuery,
    useWorkoutSplitsQuery,
} from "../../hooks/queries/useWorkoutQuery";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import {
    useCreateWorkoutExerciseMutation,
    useCreateWorkoutSetMutation,
    useCreateWorkoutSplitMutation,
    useDeleteWorkoutSplitMutation,
    useUpdateWorkoutSetMutation,
} from "../../hooks/mutations/useWorkoutMutation";
import { colors } from "../../styling/theme";

const SPLIT_DESCRIPTION_OPTIONS = [
    "Chest",
    "Back",
    "Legs",
    "Pull",
    "Push",
    "Upper",
    "Lower",
    "Custom",
] as const;

const SINGLE_LINE_TEXT_PROPS = {
    maxFontSizeMultiplier: 1.2,
    numberOfLines: 1,
    adjustsFontSizeToFit: true,
    minimumFontScale: 0.72,
} as const;

type WorkoutPlanTemplate = {
    id: string;
    title: string;
    description: string;
    level: string;
    days: string;
    exercises: Array<{ title: string; targetMuscle: string; sets: number; reps: number }>;
};

const WORKOUT_PLAN_TEMPLATES: WorkoutPlanTemplate[] = [
    {
        id: "full-body-starter",
        title: "Full Body Starter",
        description: "Full Body, Beginner",
        level: "Beginner",
        days: "3 days/week",
        exercises: [
            { title: "Goblet Squat", targetMuscle: "Legs", sets: 3, reps: 10 },
            { title: "Bench Press", targetMuscle: "Chest", sets: 3, reps: 10 },
            { title: "Lat Pulldown", targetMuscle: "Back", sets: 3, reps: 10 },
            { title: "Dumbbell Shoulder Press", targetMuscle: "Shoulders", sets: 3, reps: 10 },
            { title: "Plank", targetMuscle: "Core", sets: 3, reps: 30 },
        ],
    },
    {
        id: "push-day",
        title: "Push Day",
        description: "Push, Chest, Shoulders, Triceps",
        level: "Intermediate",
        days: "PPL routine",
        exercises: [
            { title: "Bench Press", targetMuscle: "Chest", sets: 4, reps: 8 },
            { title: "Incline Dumbbell Press", targetMuscle: "Upper Chest", sets: 3, reps: 10 },
            { title: "Overhead Press", targetMuscle: "Shoulders", sets: 3, reps: 8 },
            { title: "Lateral Raise", targetMuscle: "Shoulders", sets: 3, reps: 12 },
            { title: "Tricep Pushdown", targetMuscle: "Triceps", sets: 3, reps: 12 },
        ],
    },
    {
        id: "pull-day",
        title: "Pull Day",
        description: "Pull, Back, Biceps",
        level: "Intermediate",
        days: "PPL routine",
        exercises: [
            { title: "Deadlift", targetMuscle: "Back", sets: 3, reps: 5 },
            { title: "Lat Pulldown", targetMuscle: "Lats", sets: 3, reps: 10 },
            { title: "Seated Cable Row", targetMuscle: "Back", sets: 3, reps: 10 },
            { title: "Face Pull", targetMuscle: "Rear Delts", sets: 3, reps: 12 },
            { title: "Bicep Curl", targetMuscle: "Biceps", sets: 3, reps: 12 },
        ],
    },
    {
        id: "legs-core",
        title: "Legs & Core",
        description: "Legs, Glutes, Core",
        level: "All levels",
        days: "1-2 days/week",
        exercises: [
            { title: "Barbell Squat", targetMuscle: "Quads", sets: 4, reps: 8 },
            { title: "Romanian Deadlift", targetMuscle: "Hamstrings", sets: 3, reps: 10 },
            { title: "Walking Lunge", targetMuscle: "Legs", sets: 3, reps: 12 },
            { title: "Calf Raise", targetMuscle: "Calves", sets: 4, reps: 15 },
            { title: "Plank", targetMuscle: "Core", sets: 3, reps: 30 },
        ],
    },
];

const getCompletedAt = (session: CompletedWorkoutSession) =>
    new Date(session.finishedAt ?? session.startedAt);

const getDateKey = (date: Date) => {
    const year = date.getFullYear();
    const month = `${date.getMonth() + 1}`.padStart(2, "0");
    const day = `${date.getDate()}`.padStart(2, "0");
    return `${year}-${month}-${day}`;
};

const getMonthStart = (date = new Date()) =>
    new Date(date.getFullYear(), date.getMonth(), 1);

const shiftMonth = (date: Date, offset: number) =>
    new Date(date.getFullYear(), date.getMonth() + offset, 1);

const getLatestWorkoutMonth = (sessions: CompletedWorkoutSession[]) => {
    let latestCompletedAt: Date | null = null;

    sessions.forEach((session) => {
        const completedAt = getCompletedAt(session);

        if (Number.isNaN(completedAt.getTime())) {
            return;
        }

        if (!latestCompletedAt || completedAt.getTime() > latestCompletedAt.getTime()) {
            latestCompletedAt = completedAt;
        }
    });

    return latestCompletedAt ? getMonthStart(latestCompletedAt) : null;
};

const getCompletedWorkoutDayCount = (sessions: CompletedWorkoutSession[]) => {
    const completedDays = new Set<string>();

    sessions.forEach((session) => {
        const completedAt = getCompletedAt(session);

        if (!Number.isNaN(completedAt.getTime())) {
            completedDays.add(getDateKey(completedAt));
        }
    });

    return completedDays.size;
};

const EMPTY_SPLITS: WorkoutSplit[] = [];
const EMPTY_SESSIONS: CompletedWorkoutSession[] = [];

export default function WorkoutScreen() {
    const navigation = useNavigation<any>();
    const token = useAuthStore((state) => state.accessToken);
    const userId = useAuthStore((state) => state.user?.id);
    const { activeWorkout, setActiveWorkout, resetActiveWorkout } = useWorkoutStore();
    const activeDraft = useActiveWorkoutDraftStore((state) => state.draft);
    const startWorkoutDraft = useActiveWorkoutDraftStore((state) => state.startWorkoutDraft);
    const clearWorkoutDraft = useActiveWorkoutDraftStore((state) => state.clearWorkoutDraft);
    const splitsQuery = useWorkoutSplitsQuery();
    const catalogQuery = useWorkoutCatalogQuery(Boolean(token));
    const historyQuery = useWorkoutHistoryQuery(Boolean(token));
    const createSplitMutation = useCreateWorkoutSplitMutation();
    const createExerciseMutation = useCreateWorkoutExerciseMutation();
    const createSetMutation = useCreateWorkoutSetMutation();
    const updateSetMutation = useUpdateWorkoutSetMutation();
    const deleteSplitMutation = useDeleteWorkoutSplitMutation();
    // `?? []` builds a new array on every render, which defeated the memos
    // below — all three recomputed over the whole history each pass.
    const splits = splitsQuery.data?.splits ?? EMPTY_SPLITS;
    const completedSessions = historyQuery.data?.success
        ? historyQuery.data.sessions
        : EMPTY_SESSIONS;
    const latestWorkoutMonth = useMemo(
        () => getLatestWorkoutMonth(completedSessions),
        [completedSessions]
    );
    const completedWorkoutDayCount = useMemo(
        () => getCompletedWorkoutDayCount(completedSessions),
        [completedSessions]
    );
    const completedWorkoutDateKeys = useMemo(() => {
        const dateKeys = new Set<string>();

        completedSessions.forEach((session) => {
            const completedAt = getCompletedAt(session);
            if (!Number.isNaN(completedAt.getTime())) {
                dateKeys.add(getDateKey(completedAt));
            }
        });

        return dateKeys;
    }, [completedSessions]);
    const [visibleWorkoutCalendarMonth, setVisibleWorkoutCalendarMonth] = useState(() => getMonthStart());
    const loading = splitsQuery.isLoading || createSplitMutation.isPending;
    const queryError = splitsQuery.isError ? "Failed to load workouts" : null;
    const [error, setError] = useState<string | null>(null);
    const [calendarVisible, setCalendarVisible] = useState(false);
    const [pendingDeleteSplit, setPendingDeleteSplit] = useState<WorkoutSplit | null>(null);
    const [pendingStartSplit, setPendingStartSplit] = useState<WorkoutSplit | null>(null);
    const [splitMenuTarget, setSplitMenuTarget] = useState<WorkoutSplit | null>(null);
    const [mutatingSplitId, setMutatingSplitId] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<"plans" | "templates" | "breakdown">("templates");
    const [installingTemplateId, setInstallingTemplateId] = useState<string | null>(null);
    const [viewingTemplate, setViewingTemplate] = useState<WorkoutPlanTemplate | null>(null);
    const activeDraftForUser = activeDraft?.userId === userId ? activeDraft : null;
    const hasActiveWorkout = Boolean(activeWorkout.splitId || activeDraftForUser);
    const savedSplits = useMemo(
        () => splits.filter((split) => split.description !== TEMPORARY_WORKOUT_DESCRIPTION),
        [splits]
    );

    useRefreshOnFocus(splitsQuery, Boolean(token));
    useRefreshOnFocus(historyQuery, Boolean(token));

    const handleStartEmptyWorkout = async () => {
        if (!token || !userId || createSplitMutation.isPending) {
            return;
        }

        if (hasActiveWorkout) {
            setError("Finish or discard your active workout first.");
            return;
        }
        try {
            setError(null);
            const response = await createSplitMutation.mutateAsync({
                title: "Empty Workout",
                description: TEMPORARY_WORKOUT_DESCRIPTION,
            });
            const split = response.split;
            if (!response.success || !split) {
                throw new Error(response.message || "Could not start empty workout");
            }
            await handleStartRoutine(split);
        } catch (startError) {
            setError(startError instanceof Error ? startError.message : "Could not start empty workout");
        }
    };

    const handleStartRoutine = async (split: WorkoutSplit) => {
        if (!token || !userId) {
            return false;
        }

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
        });
        return true;
    };

    const openActiveWorkout = () => {
        if (activeDraftForUser) {
            setActiveWorkout({
                splitId: activeDraftForUser.splitId,
                splitTitle: activeDraftForUser.splitTitle,
                sessionId: activeDraftForUser.sessionId,
                startedAt: activeDraftForUser.startedAt,
            });
            navigation.navigate("WorkoutLogScreen", activeDraftForUser.routeParams);
            return;
        }

        if (activeWorkout.splitId) {
            navigation.navigate("WorkoutLogScreen", {
                splitId: activeWorkout.splitId,
                splitTitle: activeWorkout.splitTitle ?? "Workout",
                mode: "active",
            });
        }
    };

    const requestStartRoutine = async (split: WorkoutSplit) => {
        if (hasActiveWorkout) {
            setPendingStartSplit(split);
            return;
        }

        await handleStartRoutine(split);
    };

    const handleDiscardAndStartRoutine = async () => {
        const split = pendingStartSplit;
        if (!split) {
            return;
        }

        if (activeDraftForUser) {
            await clearWorkoutDraft(activeDraftForUser.userId);
        }
        resetActiveWorkout();
        setPendingStartSplit(null);

        await handleStartRoutine(split);
    };

    const handleViewRoutine = (split: WorkoutSplit) => {
        navigation.navigate("WorkoutLogScreen", {
            splitId: split.id,
            splitTitle: split.title,
            mode: "view",
        });
    };

    const handleCreateSplit = async (title: string, description: string) => {
        if (!token) {
            return;
        }

        const splitTitle = title.trim();
        if (!splitTitle) {
            return;
        }

        try {
            const response = await createSplitMutation.mutateAsync({
                title: splitTitle,
                description: description.trim(),
            });

            if (!response.success || (!response.split && !response.splitId)) {
                setError(response.message || "Failed to create split");
                return;
            }

            const createdSplitId = response.split?.id ?? response.splitId;
            const createdSplitTitle = response.split?.title ?? splitTitle;
            if (createdSplitId) {
                requestAnimationFrame(() => {
                    navigation.navigate("WorkoutExerciseSelectScreen", {
                        splitId: createdSplitId,
                        splitTitle: createdSplitTitle,
                    });
                });
            }
        } catch (createError) {
            console.error("Failed to create split:", createError);
            setError("Failed to create split");
        }
    };

    const handleAddTemplate = async (template: WorkoutPlanTemplate) => {
        if (!token || installingTemplateId) return;

        try {
            setError(null);
            setInstallingTemplateId(template.id);
            const splitResponse = await createSplitMutation.mutateAsync({
                title: template.title,
                description: template.description,
            });
            const splitId = splitResponse.split?.id ?? splitResponse.splitId;

            if (!splitResponse.success || !splitId) {
                throw new Error(splitResponse.message || "Could not add workout plan");
            }

            const catalog = catalogQuery.data?.exercises ?? [];
            for (const [exerciseIndex, exercise] of template.exercises.entries()) {
                const catalogExercise = catalog.find(
                    (item) => item.name.trim().toLowerCase() === exercise.title.toLowerCase()
                );
                const exerciseResponse = await createExerciseMutation.mutateAsync({
                    splitId,
                    exerciseCatalogId: catalogExercise?.id ?? null,
                    title: catalogExercise?.name ?? exercise.title,
                    targetMuscle: exercise.targetMuscle,
                    orderIndex: exerciseIndex,
                });

                if (!exerciseResponse.success || !exerciseResponse.exercise) {
                    throw new Error(exerciseResponse.message || `Could not add ${exercise.title}`);
                }

                for (let setNumber = 1; setNumber <= exercise.sets; setNumber += 1) {
                    const starterSet = exerciseResponse.exercise.sets[setNumber - 1];
                    const setResponse = starterSet
                        ? await updateSetMutation.mutateAsync({
                            splitId,
                            setId: starterSet.id,
                            setNumber,
                            reps: exercise.reps,
                            weight: 0,
                            distanceKm: 0,
                            durationMinutes: 0,
                        })
                        : await createSetMutation.mutateAsync({
                            splitId,
                            exerciseId: exerciseResponse.exercise.id,
                            setNumber,
                            reps: exercise.reps,
                            weight: 0,
                        });
                    if (!setResponse.success) {
                        throw new Error(setResponse.message || `Could not add sets for ${exercise.title}`);
                    }
                }
            }

            setActiveTab("plans");
            navigation.navigate("WorkoutLogScreen", {
                splitId,
                splitTitle: template.title,
                mode: "view",
            });
        } catch (templateError) {
            setError(templateError instanceof Error ? templateError.message : "Could not add workout plan");
        } finally {
            setInstallingTemplateId(null);
        }
    };

    const handleDeleteSplit = async () => {
        if (!token || !pendingDeleteSplit) {
            return;
        }

        const splitToDelete = pendingDeleteSplit;

        try {
            setMutatingSplitId(splitToDelete.id);

            const response = await deleteSplitMutation.mutateAsync(splitToDelete.id);
            if (response.success) {
                if (activeWorkout.splitId === splitToDelete.id) {
                    resetActiveWorkout();
                }
                if (activeDraftForUser?.splitId === splitToDelete.id) {
                    await clearWorkoutDraft(activeDraftForUser.userId);
                }
                setPendingDeleteSplit(null);
            } else {
                setError(response.message || "Failed to delete split");
            }
        } catch (deleteError) {
            console.error("Failed to delete split:", deleteError);
            setError("Failed to delete split");
        } finally {
            setMutatingSplitId(null);
        }
    };

    const openAddExerciseForSplit = (split: WorkoutSplit) => {
        setSplitMenuTarget(null);
        navigation.navigate("WorkoutExerciseSelectScreen", {
            splitId: split.id,
            splitTitle: split.title,
        });
    };

    const requestDeleteSplit = (split: WorkoutSplit) => {
        setSplitMenuTarget(null);
        setPendingDeleteSplit(split);
    };

    const openWorkoutCalendar = () => {
        if (latestWorkoutMonth) {
            setVisibleWorkoutCalendarMonth(latestWorkoutMonth);
        }
        setCalendarVisible(true);
    };

    return (
        // Rendered as the Workout tab inside MainShell, which already applies
        // the top inset for TopNavbar and the bottom inset for the navbar.
        // Claiming those edges here would pad the header a second time.
        <SafeAreaView edges={["left", "right"]} style={styles.container}>
            <View style={styles.backgroundGlowTop} />
            <View style={styles.backgroundGlowLeft} />
            <SmoothScrollView contentContainerStyle={styles.scrollContent}>
                <View style={styles.sectionHeader}>
                    <View style={styles.headerTitleRow}>
                        <Text {...SINGLE_LINE_TEXT_PROPS} style={styles.sectionTitle}>Workouts</Text>
                    </View>
                    <View style={styles.headerActions}>
                        {completedWorkoutDayCount > 0 ? (
                            <TouchableOpacity
                                activeOpacity={0.86}
                                accessibilityRole="button"
                                accessibilityLabel="Open workout calendar"
                                style={styles.headerCalendarButton}
                                onPress={openWorkoutCalendar}
                            >
                                <Ionicons name="calendar-outline" size={16} color={colors.accent} />
                            </TouchableOpacity>
                        ) : null}
                    </View>
                </View>

                <View style={styles.tabBar}>
                    {(["plans", "templates", "breakdown"] as const).map((tab) => (
                        <TouchableOpacity
                            key={tab}
                            style={[styles.tabButton, activeTab === tab && styles.tabButtonActive]}
                            onPress={() => {
                                if (tab === "breakdown") {
                                    navigation.navigate("WorkoutBreakdownScreen");
                                    return;
                                }
                                setActiveTab(tab);
                            }}
                        >
                            <Text {...SINGLE_LINE_TEXT_PROPS} style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
                                {tab === "plans" ? "My plans" : tab === "templates" ? "Templates" : "Breakdown"}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </View>
                {activeTab === "plans" && <View style={styles.actionRow}>
                    <CreateActionCard
                        title="Add Split"
                        description="Create a workout split (e.g., Push, Pull, Legs)."
                        eyebrow="Workout Split"
                        modalTitle="New plan"
                        accentColor={colors.accent}
                        submitText="Create"
                        titleLabel="Split Name"
                        titlePlaceholder="Enter split name"
                        descriptionLabel="Split Type"
                        descriptionPlaceholder="Select split type"
                        descriptionOptions={SPLIT_DESCRIPTION_OPTIONS}
                        onCreate={handleCreateSplit}
                        renderTrigger={(openModal) => (
                            <TouchableOpacity style={styles.outlineAction} onPress={openModal}>
                                <Text {...SINGLE_LINE_TEXT_PROPS} style={styles.outlineActionText}>New plan</Text>
                            </TouchableOpacity>
                        )}
                    />
                    <TouchableOpacity style={styles.outlineAction} onPress={() => void handleStartEmptyWorkout()} disabled={createSplitMutation.isPending}>
                        <Ionicons name="options-outline" size={18} color={colors.text} />
                        <Text {...SINGLE_LINE_TEXT_PROPS} style={styles.outlineActionText}>{createSplitMutation.isPending ? "Starting..." : "Empty Workout"}</Text>
                    </TouchableOpacity>
                </View>}
                {activeTab === "templates" ? (
                    <View style={styles.templateList}>
                        {WORKOUT_PLAN_TEMPLATES.map((template) => {
                            const isInstalling = installingTemplateId === template.id;
                            const totalSets = template.exercises.reduce((sum, exercise) => sum + exercise.sets, 0);

                            return (
                                <TouchableOpacity key={template.id} style={styles.templateCard} activeOpacity={0.7} onPress={() => setViewingTemplate(template)}>
                                    <View style={styles.templateHeader}>
                                        <View style={styles.templateIcon}>
                                            <Ionicons name="barbell-outline" size={22} color={colors.accent} />
                                        </View>
                                        <View style={styles.templateTitleWrap}>
                                            <Text {...SINGLE_LINE_TEXT_PROPS} style={styles.templateTitle}>{template.title}</Text>
                                            <Text {...SINGLE_LINE_TEXT_PROPS} style={styles.templateSubtitle}>{template.level} · {template.days}</Text>
                                        </View>
                                    </View>
                                    <View style={styles.templateExerciseList}>
                                        {template.exercises.slice(0, 3).map((exercise) => (
                                            <Text key={`${template.id}-${exercise.title}`} style={styles.templateExercise}>
                                                {exercise.title} | {exercise.sets} sets x {exercise.reps} reps
                                            </Text>
                                        ))}
                                        {template.exercises.length > 3 && (
                                            <Text style={[styles.templateExercise, { color: colors.accent, fontWeight: "600", marginTop: 4 }]}>
                                                + {template.exercises.length - 3} more exercises
                                            </Text>
                                        )}
                                    </View>
                                    <View style={styles.templateFooter}>
                                        <Text style={styles.templateMeta}>
                                            {template.exercises.length} exercises · {totalSets} sets
                                        </Text>
                                        <View style={{ flexDirection: "row", gap: 8 }}>
                                            <View style={[styles.templateAddButton, { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 16 }]}>
                                                <Text style={[styles.templateAddText, { color: colors.text }]}>View</Text>
                                            </View>
                                            <TouchableOpacity
                                                style={[styles.templateAddButton, isInstalling && styles.rowPlayDisabled]}
                                                disabled={Boolean(installingTemplateId)}
                                                onPress={() => void handleAddTemplate(template)}
                                            >
                                                {isInstalling ? (
                                                    <ActivityIndicator size="small" color={colors.onAccent} />
                                                ) : (
                                                    <>
                                                        <Ionicons name="add" size={18} color={colors.onAccent} />
                                                        <Text {...SINGLE_LINE_TEXT_PROPS} style={styles.templateAddText}>Add plan</Text>
                                                    </>
                                                )}
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                ) : loading ? (
                    <ActivityIndicator color={colors.accent} style={{ marginTop: 24 }} />
                ) : error || queryError ? (
                    <Text style={styles.errorText}>{error || queryError}</Text>
                ) : splits.length === 0 ? (
                    <View style={styles.emptyStateCard}>
                        <View style={styles.emptyStateIconWrap}>
                            <Ionicons name="barbell-outline" size={28} color={colors.accent} />
                        </View>
                        <Text {...SINGLE_LINE_TEXT_PROPS} style={styles.emptyStateTitle}>No splits yet</Text>
                        <Text maxFontSizeMultiplier={1.2} style={styles.emptyStateCopy}>
                            Create your first split, then start stacking exercises and sets inside it.
                        </Text>
                        <CreateActionCard
                            title="Add Split"
                            description="Create a workout split (e.g., Push, Pull, Legs)."
                            eyebrow="Workout Split"
                            modalTitle="New plan"
                            accentColor={colors.accent}
                            submitText="Create"
                            titleLabel="Split Name"
                            titlePlaceholder="Enter split name"
                            descriptionLabel="Split Type"
                            descriptionPlaceholder="Select split type"
                            descriptionOptions={SPLIT_DESCRIPTION_OPTIONS}
                            onCreate={handleCreateSplit}
                            renderTrigger={(openModal) => (
                                <TouchableOpacity style={styles.emptyCreateButton} onPress={openModal}>
                                    <Ionicons name="add-circle-outline" size={20} color={colors.onAccent} />
                                    <Text {...SINGLE_LINE_TEXT_PROPS} style={styles.emptyCreateButtonText}>Create your split</Text>
                                </TouchableOpacity>
                            )}
                        />
                    </View>
                ) : (
                    <View style={styles.routineList}>
                        {savedSplits.map((split) => {
                            const exerciseCount = split.exercises.length;
                            const setCount = split.exercises.reduce((count, exercise) => count + exercise.sets.length, 0);
                            const exerciseLabel = exerciseCount === 1 ? "exercise" : "exercises";
                            const setLabel = setCount === 1 ? "set" : "sets";
                            const isTemp = split.id.startsWith("temp-");
                            const isMutating = mutatingSplitId === split.id;

                            return (
                                <View key={split.id} style={styles.routineCardWrap}>
                                    <View style={styles.routineRow}>
                                        <TouchableOpacity
                                            style={styles.routineRowMain}
                                            activeOpacity={0.82}
                                            disabled={isTemp || isMutating}
                                            onPress={() => handleViewRoutine(split)}
                                        >
                                            <View style={styles.rowCopy}>
                                                <Text {...SINGLE_LINE_TEXT_PROPS} style={styles.rowTitle}>{split.title}</Text>
                                                <View style={styles.tagRow}>
                                                    {(split.description || "Workout").split(/[,/]/).slice(0, 3).map((tag) => (
                                                        <View key={`${split.id}-${tag}`} style={styles.tagChip}>
                                                            <Text {...SINGLE_LINE_TEXT_PROPS} style={styles.tagText}>{tag.trim().toUpperCase()}</Text>
                                                        </View>
                                                    ))}
                                                </View>
                                                <Text style={styles.rowMeta} numberOfLines={1}>
                                                    {exerciseCount} {exerciseLabel}
                                                    <Text style={styles.rowMetaDot}>  ·  </Text>
                                                    {setCount} {setLabel}
                                                </Text>
                                            </View>
                                        </TouchableOpacity>

                                        <View style={styles.rowActions}>
                                            <TouchableOpacity
                                                activeOpacity={0.86}
                                                style={[styles.rowPlay, (isTemp || isMutating) && styles.rowPlayDisabled]}
                                                disabled={isTemp || isMutating}
                                                onPress={async () => {
                                                    await requestStartRoutine(split);
                                                }}
                                            >
                                                <Ionicons name="play" size={20} color={colors.onAccent} />
                                            </TouchableOpacity>

                                            <TouchableOpacity
                                                activeOpacity={0.82}
                                                onPress={() => setSplitMenuTarget((current) =>
                                                    current?.id === split.id ? null : split
                                                )}
                                                style={styles.rowMore}
                                                disabled={isMutating}
                                            >
                                                <Ionicons name="ellipsis-vertical" size={20} color={colors.textSecondary} />
                                            </TouchableOpacity>
                                        </View>
                                    </View>

                                    {splitMenuTarget?.id === split.id && (
                                        <View style={styles.inlineMenu}>
                                            <TouchableOpacity
                                                activeOpacity={0.86}
                                                onPress={() => openAddExerciseForSplit(split)}
                                                style={styles.inlineMenuItem}
                                            >
                                                <Ionicons name="add-circle-outline" size={17} color={colors.accent} />
                                                <Text {...SINGLE_LINE_TEXT_PROPS} style={styles.inlineMenuText}>Add Exercises</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                activeOpacity={0.86}
                                                onPress={() => requestDeleteSplit(split)}
                                                style={[styles.inlineMenuItem, styles.inlineMenuDangerItem]}
                                            >
                                                <Ionicons name="trash-outline" size={17} color={colors.danger} />
                                                <Text {...SINGLE_LINE_TEXT_PROPS} style={[styles.inlineMenuText, styles.inlineMenuDangerText]}>
                                                    Delete Split
                                                </Text>
                                            </TouchableOpacity>
                                        </View>
                                    )}
                                </View>
                            );
                        })}
                    </View>
                )}
                <AppCalendarModal
                    visible={calendarVisible && completedWorkoutDayCount > 0}
                    eyebrow="Workout history"
                    visibleMonth={visibleWorkoutCalendarMonth}
                    highlightedDateKeys={completedWorkoutDateKeys}
                    onClose={() => setCalendarVisible(false)}
                    onToday={() => setVisibleWorkoutCalendarMonth(getMonthStart())}
                    onPreviousMonth={() => setVisibleWorkoutCalendarMonth((month) => shiftMonth(month, -1))}
                    onNextMonth={() => setVisibleWorkoutCalendarMonth((month) => shiftMonth(month, 1))}
                />
                <Modal
                    visible={!!pendingStartSplit}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setPendingStartSplit(null)}
                >
                    <View style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: "center", padding: 20 }}>
                        <View style={{ backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 18 }}>
                            <Text {...SINGLE_LINE_TEXT_PROPS} style={{ color: colors.text, fontSize: 18, fontWeight: "700", marginBottom: 8 }}>Workout already active</Text>
                            <Text maxFontSizeMultiplier={1.2} style={{ color: colors.textSecondary, fontSize: 14, marginBottom: 18 }}>
                                Continue "{activeDraftForUser?.splitTitle ?? activeWorkout.splitTitle ?? "your workout"}" or discard it before starting "{pendingStartSplit?.title}"?
                            </Text>
                            <View style={{ gap: 10 }}>
                                <TouchableOpacity
                                    onPress={() => {
                                        setPendingStartSplit(null);
                                        openActiveWorkout();
                                    }}
                                    style={{ paddingHorizontal: 14, paddingVertical: 12, borderRadius: 10, backgroundColor: colors.accent, alignItems: "center" }}
                                >
                                    <Text {...SINGLE_LINE_TEXT_PROPS} style={{ color: colors.onAccent, fontWeight: "700" }}>Continue Workout</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={() => {
                                        void handleDiscardAndStartRoutine();
                                    }}
                                    style={{ paddingHorizontal: 14, paddingVertical: 12, borderRadius: 10, backgroundColor: colors.danger, alignItems: "center" }}
                                >
                                    <Text {...SINGLE_LINE_TEXT_PROPS} style={{ color: colors.onDanger, fontWeight: "700" }}>Discard & Start</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={() => setPendingStartSplit(null)}
                                    style={{ paddingHorizontal: 14, paddingVertical: 12, borderRadius: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.borderStrong, alignItems: "center" }}
                                >
                                    <Text {...SINGLE_LINE_TEXT_PROPS} style={{ color: colors.text, fontWeight: "600" }}>Cancel</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </Modal>
                <Modal
                    visible={!!pendingDeleteSplit}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setPendingDeleteSplit(null)}
                >
                    <View style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: "center", padding: 20 }}>
                        <View style={{ backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 18 }}>
                            <Text {...SINGLE_LINE_TEXT_PROPS} style={{ color: colors.text, fontSize: 18, fontWeight: "700", marginBottom: 8 }}>Delete Split</Text>
                            <Text maxFontSizeMultiplier={1.2} style={{ color: colors.textSecondary, fontSize: 14, marginBottom: 18 }}>
                                Delete "{pendingDeleteSplit?.title}"?
                            </Text>
                            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10 }}>
                                <TouchableOpacity
                                    onPress={() => setPendingDeleteSplit(null)}
                                    style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.card }}
                                >
                                    <Text {...SINGLE_LINE_TEXT_PROPS} style={{ color: colors.text, fontWeight: "600" }}>Cancel</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={handleDeleteSplit}
                                    style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.danger }}
                                >
                                    <Text {...SINGLE_LINE_TEXT_PROPS} style={{ color: colors.onDanger, fontWeight: "700" }}>Delete</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </Modal>
                <Modal
                    visible={!!viewingTemplate}
                    transparent
                    animationType="slide"
                    onRequestClose={() => setViewingTemplate(null)}
                >
                    <View style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" }}>
                        <View style={{ backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '80%' }}>
                            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                                <View>
                                    <Text style={{ color: colors.text, fontSize: 22, fontWeight: "700" }}>{viewingTemplate?.title}</Text>
                                    <Text style={{ color: colors.textSecondary, fontSize: 14, marginTop: 4 }}>
                                        {viewingTemplate?.level} · {viewingTemplate?.days}
                                    </Text>
                                </View>
                                <TouchableOpacity onPress={() => setViewingTemplate(null)} style={{ padding: 4 }}>
                                    <Ionicons name="close" size={24} color={colors.textSecondary} />
                                </TouchableOpacity>
                            </View>
                            
                            <SmoothScrollView style={{ marginBottom: 20 }} showsVerticalScrollIndicator={false}>
                                {viewingTemplate?.description ? (
                                    <Text style={{ color: colors.text, fontSize: 15, marginBottom: 20, lineHeight: 22 }}>
                                        {viewingTemplate.description}
                                    </Text>
                                ) : null}
                                <Text style={{ color: colors.text, fontSize: 16, fontWeight: "600", marginBottom: 12 }}>
                                    Exercises ({viewingTemplate?.exercises.length})
                                </Text>
                                {viewingTemplate?.exercises.map((exercise, idx) => (
                                    <View key={idx} style={{ backgroundColor: colors.surface, padding: 16, borderRadius: 12, marginBottom: 8 }}>
                                        <Text style={{ color: colors.text, fontSize: 16, fontWeight: "600", marginBottom: 4 }}>
                                            {exercise.title}
                                        </Text>
                                        <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
                                            {exercise.sets} sets x {exercise.reps} reps
                                        </Text>
                                    </View>
                                ))}
                            </SmoothScrollView>

                            <TouchableOpacity
                                style={{ backgroundColor: colors.accent, padding: 16, borderRadius: 12, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 8 }}
                                disabled={Boolean(installingTemplateId)}
                                onPress={() => {
                                    if (viewingTemplate) {
                                        void handleAddTemplate(viewingTemplate);
                                        setViewingTemplate(null);
                                    }
                                }}
                            >
                                {installingTemplateId === viewingTemplate?.id ? (
                                    <ActivityIndicator size="small" color={colors.onAccent} />
                                ) : (
                                    <>
                                        <Ionicons name="add" size={20} color={colors.onAccent} />
                                        <Text style={{ color: colors.onAccent, fontSize: 16, fontWeight: "700" }}>Add {viewingTemplate?.title}</Text>
                                    </>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </Modal>
            </SmoothScrollView>
        </SafeAreaView>
    );
}
