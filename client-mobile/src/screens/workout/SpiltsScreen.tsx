import React, { useMemo, useRef, useState } from "react";
import TutorialLayer from "../../components/tutorial/TutorialLayer";
import TutorialTarget from "../../components/tutorial/TutorialTarget";
import { completeTutorialTarget, useTutorialStore } from "../../store/tutorialStore";
import {
    ActivityIndicator,
    Animated,
    Easing,
    Modal,
    Pressable,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";

import SmoothScrollView from "../../components/ui/SmoothScrollView";
import AppCalendarModal from "../../components/ui/AppCalendarModal";
import { useAuthStore } from "../../store/authStore";
import { useThemeStore } from "../../store/themeStore";
import { useActiveWorkoutDraftStore } from "../../store/activeWorkoutDraftStore";
import { useWorkoutStore } from "../../store/workoutStore";
import { styles } from "../../styling/workout/spiltsScreen";
import {
    CompletedWorkoutSession,
    SPLIT_TITLE_MAX_LENGTH,
    SPLIT_TITLE_MIN_LENGTH,
    TEMPORARY_WORKOUT_DESCRIPTION,
    WorkoutSplit,
} from "../../api/workout";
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
    useUpdateWorkoutSplitMutation,
    useUpdateWorkoutSetMutation,
} from "../../hooks/mutations/useWorkoutMutation";
import { useRevenueCat } from "../../hooks/useRevenueCat";
import { colors } from "../../styling/theme";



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
    const scheme = useThemeStore((state) => state.scheme);
    const insets = useSafeAreaInsets();
    const sheetBottomPad = { paddingBottom: 36 + insets.bottom };
    const token = useAuthStore((state) => state.accessToken);
    const userId = useAuthStore((state) => state.user?.id);
    const { activeWorkout, setActiveWorkout, resetActiveWorkout } = useWorkoutStore();
    const activeDraft = useActiveWorkoutDraftStore((state) => state.draft);
    const startWorkoutDraft = useActiveWorkoutDraftStore((state) => state.startWorkoutDraft);
    const clearWorkoutDraft = useActiveWorkoutDraftStore((state) => state.clearWorkoutDraft);
    const { presentPaywall } = useRevenueCat();

    const splitsQuery = useWorkoutSplitsQuery();
    const catalogQuery = useWorkoutCatalogQuery(Boolean(token));
    const historyQuery = useWorkoutHistoryQuery(Boolean(token));

    const createSplitMutation = useCreateWorkoutSplitMutation();
    const createExerciseMutation = useCreateWorkoutExerciseMutation();
    const createSetMutation = useCreateWorkoutSetMutation();
    const updateSetMutation = useUpdateWorkoutSetMutation();
    const updateSplitMutation = useUpdateWorkoutSplitMutation();
    const deleteSplitMutation = useDeleteWorkoutSplitMutation();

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
    const loading = splitsQuery.isLoading;
    const queryError = splitsQuery.isError ? "Failed to load workouts" : null;
    const [error, setError] = useState<string | null>(null);

    // Modals & Sheets
    const [dropdownVisible, setDropdownVisible] = useState(false);
    const [calendarVisible, setCalendarVisible] = useState(false);
    const [exploreModalVisible, setExploreModalVisible] = useState(false);
    const [activeMenuSplit, setActiveMenuSplit] = useState<WorkoutSplit | null>(null);
    const [pendingDeleteSplit, setPendingDeleteSplit] = useState<WorkoutSplit | null>(null);
    const [pendingRenameSplit, setPendingRenameSplit] = useState<WorkoutSplit | null>(null);
    const [renameValue, setRenameValue] = useState("");
    const [pendingStartSplit, setPendingStartSplit] = useState<WorkoutSplit | null>(null);
    const [viewingTemplate, setViewingTemplate] = useState<WorkoutPlanTemplate | null>(null);
    const [installingTemplateId, setInstallingTemplateId] = useState<string | null>(null);
    const [isRoutinesExpanded, setIsRoutinesExpanded] = useState(true);

    // Refresh animation
    const spinAnim = useRef(new Animated.Value(0)).current;
    const [isRefreshing, setIsRefreshing] = useState(false);

    const activeDraftForUser = activeDraft?.userId === userId ? activeDraft : null;
    const hasActiveWorkout = Boolean(activeWorkout.splitId || activeDraftForUser);

    const tutorialSplitId = useTutorialStore((state) => state.meta.splitId ?? null);
    const savedSplits = useMemo(
        () => splits.filter((split) => split.description !== TEMPORARY_WORKOUT_DESCRIPTION),
        [splits]
    );

    useRefreshOnFocus(splitsQuery, Boolean(token));
    useRefreshOnFocus(historyQuery, Boolean(token));

    const handleRefresh = async () => {
        if (isRefreshing) return;
        setIsRefreshing(true);

        Animated.timing(spinAnim, {
            toValue: 1,
            duration: 700,
            easing: Easing.linear,
            useNativeDriver: true,
        }).start(() => {
            spinAnim.setValue(0);
            setIsRefreshing(false);
        });

        await Promise.all([splitsQuery.refetch(), historyQuery.refetch()]);
    };

    const spinInterpolate = spinAnim.interpolate({
        inputRange: [0, 1],
        outputRange: ["0deg", "360deg"],
    });

    const handleOpenPro = async () => {
        try {
            await presentPaywall();
        } catch {
            navigation.navigate("SubscriptionPaywall");
        }
    };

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
        if (!split) return;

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

    const handleAddTemplate = async (template: WorkoutPlanTemplate, autoStart = false) => {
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

            setExploreModalVisible(false);
            setViewingTemplate(null);

            if (autoStart && splitResponse.split) {
                await requestStartRoutine(splitResponse.split);
            } else {
                navigation.navigate("WorkoutLogScreen", {
                    splitId,
                    splitTitle: template.title,
                    mode: "view",
                });
            }
        } catch (templateError) {
            setError(templateError instanceof Error ? templateError.message : "Could not add workout plan");
        } finally {
            setInstallingTemplateId(null);
        }
    };

    const handleDeleteSplit = async () => {
        if (!token || !pendingDeleteSplit) return;
        const splitToDelete = pendingDeleteSplit;

        try {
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
        }
    };

    const openRenameSplit = (split: WorkoutSplit) => {
        setActiveMenuSplit(null);
        setRenameValue(split.title ?? "");
        setPendingRenameSplit(split);
    };

    const handleRenameSplit = async () => {
        const splitToRename = pendingRenameSplit;
        const nextTitle = renameValue.trim();

        if (!splitToRename) return;
        // Unchanged is not an edit: sending it would queue a pointless write and
        // invalidate every workout query for a title that reads the same.
        if (!nextTitle || nextTitle === splitToRename.title) {
            setPendingRenameSplit(null);
            return;
        }
        // Too short for the server, which would reject the rename. Save stays
        // greyed out until the name is long enough.
        if (nextTitle.length < SPLIT_TITLE_MIN_LENGTH) {
            return;
        }

        try {
            await updateSplitMutation.mutateAsync({
                splitId: splitToRename.id,
                title: nextTitle,
            });
            setPendingRenameSplit(null);
        } catch (renameError) {
            console.error("Failed to rename split:", renameError);
            setError("Failed to rename routine");
        }
    };

    const openAddExerciseForSplit = (split: WorkoutSplit) => {
        setActiveMenuSplit(null);
        navigation.navigate("WorkoutExerciseSelectScreen", {
            splitId: split.id,
            splitTitle: split.title,
        });
    };

    const openWorkoutCalendar = () => {
        if (latestWorkoutMonth) {
            setVisibleWorkoutCalendarMonth(latestWorkoutMonth);
        }
        setCalendarVisible(true);
    };

    return (
        <SafeAreaView edges={["top", "left", "right"]} style={styles.container}>
            <SmoothScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {/* ── Top Header matching Screenshot 1 ── */}
                <View style={styles.headerContainer}>
                    <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => setDropdownVisible(true)}
                        style={styles.headerTitleRow}
                    >
                        <Text style={styles.headerTitle}>Workout</Text>
                        <Ionicons name="chevron-down" size={20} color="#8E8E93" />
                    </TouchableOpacity>

                    <View style={styles.headerRightActions}>
                        <TouchableOpacity
                            activeOpacity={0.8}
                            accessibilityRole="button"
                            accessibilityLabel="Open workout calendar"
                            style={styles.headerCalendarButton}
                            onPress={openWorkoutCalendar}
                        >
                            <Ionicons name="calendar-outline" size={19} color={colors.text} />
                        </TouchableOpacity>
                    </View>
                </View>

                {/* ── Active Workout Alert Banner ── */}
                {hasActiveWorkout ? (
                    <TouchableOpacity
                        activeOpacity={0.88}
                        style={styles.activeWorkoutBanner}
                        onPress={openActiveWorkout}
                    >
                        <View style={styles.activeWorkoutLeft}>
                            <View style={styles.activeWorkoutPulseDot} />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.activeWorkoutTitle} numberOfLines={1}>
                                    {activeDraftForUser?.splitTitle ?? activeWorkout.splitTitle ?? "Workout in progress"}
                                </Text>
                                <Text style={styles.activeWorkoutSubtitle}>
                                    Tap to resume active session
                                </Text>
                            </View>
                        </View>
                        <View style={styles.activeWorkoutResumeBtn}>
                            <Text style={styles.activeWorkoutResumeText}>Resume</Text>
                            <Ionicons name="chevron-forward" size={14} color={colors.onAccent} />
                        </View>
                    </TouchableOpacity>
                ) : null}

                {/* ── Start Empty Workout Button ── */}
                <TouchableOpacity
                    activeOpacity={0.8}
                    style={styles.startEmptyCard}
                    onPress={() => void handleStartEmptyWorkout()}
                    disabled={createSplitMutation.isPending}
                >
                    {createSplitMutation.isPending ? (
                        <ActivityIndicator size="small" color={colors.text} />
                    ) : (
                        <Ionicons name="add" size={22} color={colors.text} />
                    )}
                    <Text style={styles.startEmptyText}>
                        {createSplitMutation.isPending ? "Starting Empty Workout..." : "Start Empty Workout"}
                    </Text>
                </TouchableOpacity>

                {/* ── Routines Section Header ── */}
                <View style={styles.routinesSectionHeader}>
                    <Text style={styles.routinesTitle}>Routines</Text>
                    <TouchableOpacity
                        activeOpacity={0.7}
                        accessibilityRole="button"
                        accessibilityLabel="Open workout breakdown"
                        style={styles.routinesFolderBtn}
                        onPress={() => navigation.navigate("WorkoutBreakdownScreen")}
                    >
                        <Ionicons name="pie-chart-outline" size={22} color={colors.text} />
                    </TouchableOpacity>
                </View>

                {/* ── Dual Buttons: New Routine & Explore ── */}
                <View style={styles.dualActionRow}>
                    <TutorialTarget id="workout.newRoutine" style={styles.tutorialPillTarget}>
                        <TouchableOpacity
                            activeOpacity={0.8}
                            style={[styles.actionPill, styles.tutorialPillFill]}
                            onPress={() => {
                                completeTutorialTarget("workout.newRoutine");
                                navigation.navigate("WorkoutExerciseSelectScreen", { newRoutine: true });
                            }}
                        >
                            <Ionicons name="clipboard-outline" size={18} color={colors.text} />
                            <Text style={styles.actionPillText}>New Routine</Text>
                        </TouchableOpacity>
                    </TutorialTarget>

                    <TouchableOpacity
                        activeOpacity={0.8}
                        style={styles.actionPill}
                        onPress={() => setExploreModalVisible(true)}
                    >
                        <Ionicons name="search-outline" size={18} color={colors.text} />
                        <Text style={styles.actionPillText}>Explore</Text>
                    </TouchableOpacity>
                </View>

                {/* ── My Routines Accordion Header ── */}
                <TouchableOpacity
                    activeOpacity={0.7}
                    style={styles.accordionHeader}
                    onPress={() => setIsRoutinesExpanded((prev) => !prev)}
                >
                    <Ionicons
                        name={isRoutinesExpanded ? "chevron-down" : "chevron-forward"}
                        size={15}
                        color={colors.textMuted}
                    />
                    <Text style={styles.accordionTitle}>
                        My Routines ({savedSplits.length})
                    </Text>
                </TouchableOpacity>

                {/* ── Routines List ── */}
                {isRoutinesExpanded && (
                    <>
                        {loading ? (
                            <ActivityIndicator color={colors.accent} style={{ marginTop: 24 }} />
                        ) : error || queryError ? (
                            <Text style={styles.errorText}>{error || queryError}</Text>
                        ) : savedSplits.length === 0 ? (
                            <View style={styles.emptyRoutinesNotice}>
                                <Text style={styles.emptyRoutinesText}>
                                    No routines created yet.
                                </Text>
                            </View>
                        ) : (
                            <View style={styles.routineList}>
                                {savedSplits.map((split, splitIndex) => {
                                    // The routine the tutorial just made, or the
                                    // first one when it cannot tell.
                                    const isTutorialRoutine = tutorialSplitId
                                        ? split.id === tutorialSplitId
                                        : splitIndex === 0;
                                    const exercisesList = split.exercises.length > 0
                                        ? split.exercises.map((e) => e.title).join(", ")
                                        : "No exercises added yet";

                                    return (
                                        <View key={split.id} style={styles.routineCard}>
                                            <TouchableOpacity
                                                activeOpacity={0.82}
                                                onPress={() => handleViewRoutine(split)}
                                            >
                                                <View style={styles.routineCardHeader}>
                                                    <Text {...SINGLE_LINE_TEXT_PROPS} style={styles.routineCardTitle}>
                                                        {split.title}
                                                    </Text>
                                                    <TouchableOpacity
                                                        activeOpacity={0.7}
                                                        style={styles.routineCardMoreBtn}
                                                        onPress={() => setActiveMenuSplit(split)}
                                                    >
                                                        <Ionicons name="ellipsis-horizontal" size={20} color={colors.textMuted} />
                                                    </TouchableOpacity>
                                                </View>

                                                <Text
                                                    style={styles.routineCardExercises}
                                                    numberOfLines={2}
                                                    ellipsizeMode="tail"
                                                >
                                                    {exercisesList}
                                                </Text>
                                            </TouchableOpacity>

                                            <TutorialTarget
                                                id="workout.startRoutine"
                                                disabled={!isTutorialRoutine}
                                            >
                                                <TouchableOpacity
                                                    activeOpacity={0.85}
                                                    style={styles.startRoutineBtn}
                                                    onPress={() => {
                                                        completeTutorialTarget("workout.startRoutine");
                                                        void requestStartRoutine(split);
                                                    }}
                                                >
                                                    <Text style={styles.startRoutineBtnText}>Start Routine</Text>
                                                </TouchableOpacity>
                                            </TutorialTarget>
                                        </View>
                                    );
                                })}
                            </View>
                        )}
                    </>
                )}

                {/* ── Dropdown Popover Modal ── */}
                <Modal
                    visible={dropdownVisible}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setDropdownVisible(false)}
                >
                    <Pressable
                        style={styles.dropdownOverlay}
                        onPress={() => setDropdownVisible(false)}
                    >
                        <View style={styles.dropdownContent}>
                            <TouchableOpacity
                                style={[styles.dropdownItem, styles.dropdownItemActive]}
                                onPress={() => setDropdownVisible(false)}
                            >
                                <Ionicons name="barbell-outline" size={18} color="#007AFF" />
                                <Text style={[styles.dropdownItemText, styles.dropdownItemTextActive]}>
                                    Routines
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.dropdownItem}
                                onPress={() => {
                                    setDropdownVisible(false);
                                    openWorkoutCalendar();
                                }}
                            >
                                <Ionicons name="calendar-outline" size={18} color="#FFFFFF" />
                                <Text style={styles.dropdownItemText}>Workout Calendar</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.dropdownItem}
                                onPress={() => {
                                    setDropdownVisible(false);
                                    navigation.navigate("WorkoutBreakdownScreen");
                                }}
                            >
                                <Ionicons name="pie-chart-outline" size={18} color="#FFFFFF" />
                                <Text style={styles.dropdownItemText}>Workout Breakdown</Text>
                            </TouchableOpacity>
                        </View>
                    </Pressable>
                </Modal>

                {/* ── Routine Options Bottom Sheet (3 Dots) ── */}
                <Modal
                    visible={!!activeMenuSplit}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setActiveMenuSplit(null)}
                >
                    <Pressable
                        style={styles.sheetOverlay}
                        onPress={() => setActiveMenuSplit(null)}
                    >
                        <View style={[styles.sheetContent, sheetBottomPad]}>
                            <View style={styles.sheetHeader}>
                                <Text style={styles.sheetTitle} numberOfLines={1}>
                                    {activeMenuSplit?.title}
                                </Text>
                                <TouchableOpacity onPress={() => setActiveMenuSplit(null)}>
                                    <Ionicons name="close" size={22} color="#8E8E93" />
                                </TouchableOpacity>
                            </View>

                            <TouchableOpacity
                                style={styles.sheetItem}
                                onPress={() => {
                                    if (activeMenuSplit) openAddExerciseForSplit(activeMenuSplit);
                                }}
                            >
                                <Ionicons name="add-circle-outline" size={20} color="#007AFF" />
                                <Text style={styles.sheetItemText}>Add Exercises</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.sheetItem}
                                onPress={() => {
                                    if (activeMenuSplit) {
                                        const target = activeMenuSplit;
                                        setActiveMenuSplit(null);
                                        handleViewRoutine(target);
                                    }
                                }}
                            >
                                <Ionicons name="eye-outline" size={20} color="#FFFFFF" />
                                <Text style={styles.sheetItemText}>View Routine Details</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.sheetItem}
                                onPress={() => {
                                    if (activeMenuSplit) openRenameSplit(activeMenuSplit);
                                }}
                            >
                                <Ionicons name="create-outline" size={20} color="#FFFFFF" />
                                <Text style={styles.sheetItemText}>Rename Routine</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.sheetItem, styles.sheetItemLast]}
                                onPress={() => {
                                    if (activeMenuSplit) {
                                        const target = activeMenuSplit;
                                        setActiveMenuSplit(null);
                                        setPendingDeleteSplit(target);
                                    }
                                }}
                            >
                                <Ionicons name="trash-outline" size={20} color={colors.danger} />
                                <Text style={styles.sheetItemDangerText}>Delete Routine</Text>
                            </TouchableOpacity>
                        </View>
                    </Pressable>
                </Modal>

                {/* ── Explore Routines Modal ── */}
                <Modal
                    visible={exploreModalVisible}
                    transparent
                    animationType="slide"
                    onRequestClose={() => setExploreModalVisible(false)}
                >
                    <View style={styles.sheetOverlay}>
                        <View style={[styles.sheetContent, sheetBottomPad, { maxHeight: "85%" }]}>
                            <View style={styles.sheetHeader}>
                                <View>
                                    <Text style={styles.sheetTitle}>Explore Routines</Text>
                                    <Text style={{ color: "#8E8E93", fontSize: 13, marginTop: 2 }}>
                                        Curated workout plans ready to perform
                                    </Text>
                                </View>
                                <TouchableOpacity onPress={() => setExploreModalVisible(false)}>
                                    <Ionicons name="close" size={24} color="#8E8E93" />
                                </TouchableOpacity>
                            </View>

                            <SmoothScrollView showsVerticalScrollIndicator={false} style={{ marginBottom: 12 }}>
                                {WORKOUT_PLAN_TEMPLATES.map((template) => {
                                    const isInstalling = installingTemplateId === template.id;
                                    const totalSets = template.exercises.reduce((acc, e) => acc + e.sets, 0);

                                    return (
                                        <View key={template.id} style={styles.exploreCard}>
                                            <View style={styles.exploreCardHeader}>
                                                <View style={styles.exploreCardIcon}>
                                                    <Ionicons name="barbell-outline" size={20} color="#007AFF" />
                                                </View>
                                                <View style={{ flex: 1 }}>
                                                    <Text style={styles.exploreCardTitle}>{template.title}</Text>
                                                    <Text style={styles.exploreCardSubtitle}>
                                                        {template.level} · {template.days}
                                                    </Text>
                                                </View>
                                            </View>

                                            <View style={styles.exploreExercisesList}>
                                                {template.exercises.slice(0, 3).map((e, idx) => (
                                                    <Text key={idx} style={styles.exploreExerciseRow}>
                                                        {e.title} ({e.sets} sets × {e.reps} reps)
                                                    </Text>
                                                ))}
                                                {template.exercises.length > 3 && (
                                                    <Text style={{ color: "#007AFF", fontSize: 12, fontWeight: "600", marginTop: 2 }}>
                                                        + {template.exercises.length - 3} more exercises
                                                    </Text>
                                                )}
                                            </View>

                                            <View style={styles.exploreFooter}>
                                                <Text style={styles.exploreMeta}>
                                                    {template.exercises.length} exercises · {totalSets} sets
                                                </Text>
                                                <View style={styles.exploreActions}>
                                                    <TouchableOpacity
                                                        style={styles.explorePreviewBtn}
                                                        onPress={() => setViewingTemplate(template)}
                                                    >
                                                        <Text style={styles.explorePreviewBtnText}>Preview</Text>
                                                    </TouchableOpacity>
                                                    <TouchableOpacity
                                                        style={styles.exploreAddBtn}
                                                        disabled={Boolean(installingTemplateId)}
                                                        onPress={() => void handleAddTemplate(template)}
                                                    >
                                                        {isInstalling ? (
                                                            <ActivityIndicator size="small" color="#FFFFFF" />
                                                        ) : (
                                                            <>
                                                                <Ionicons name="add" size={16} color="#FFFFFF" />
                                                                <Text style={styles.exploreAddBtnText}>Add</Text>
                                                            </>
                                                        )}
                                                    </TouchableOpacity>
                                                </View>
                                            </View>
                                        </View>
                                    );
                                })}
                            </SmoothScrollView>
                        </View>
                    </View>
                </Modal>

                {/* ── Template Details Modal (Preview) ── */}
                <Modal
                    visible={!!viewingTemplate}
                    transparent
                    animationType="slide"
                    onRequestClose={() => setViewingTemplate(null)}
                >
                    <View style={styles.sheetOverlay}>
                        <View style={[styles.sheetContent, sheetBottomPad, { maxHeight: "80%" }]}>
                            <View style={styles.sheetHeader}>
                                <View>
                                    <Text style={styles.sheetTitle}>{viewingTemplate?.title}</Text>
                                    <Text style={{ color: "#8E8E93", fontSize: 13, marginTop: 2 }}>
                                        {viewingTemplate?.level} · {viewingTemplate?.days}
                                    </Text>
                                </View>
                                <TouchableOpacity onPress={() => setViewingTemplate(null)}>
                                    <Ionicons name="close" size={24} color="#8E8E93" />
                                </TouchableOpacity>
                            </View>

                            <SmoothScrollView style={{ marginBottom: 16 }} showsVerticalScrollIndicator={false}>
                                <Text style={{ color: "#FFFFFF", fontSize: 15, fontWeight: "600", marginBottom: 10 }}>
                                    Exercises ({viewingTemplate?.exercises.length})
                                </Text>
                                {viewingTemplate?.exercises.map((exercise, idx) => (
                                    <View
                                        key={idx}
                                        style={{
                                            backgroundColor: "#121214",
                                            borderWidth: 1,
                                            borderColor: "#27272A",
                                            padding: 14,
                                            borderRadius: 12,
                                            marginBottom: 8,
                                        }}
                                    >
                                        <Text style={{ color: "#FFFFFF", fontSize: 15, fontWeight: "600", marginBottom: 3 }}>
                                            {exercise.title}
                                        </Text>
                                        <Text style={{ color: "#8E8E93", fontSize: 13 }}>
                                            {exercise.targetMuscle} · {exercise.sets} sets × {exercise.reps} reps
                                        </Text>
                                    </View>
                                ))}
                            </SmoothScrollView>

                            <TouchableOpacity
                                style={[
                                    styles.createModalButton,
                                    Boolean(installingTemplateId) && styles.btnDisabled,
                                ]}
                                disabled={Boolean(installingTemplateId)}
                                onPress={() => {
                                    if (viewingTemplate) void handleAddTemplate(viewingTemplate);
                                }}
                            >
                                {installingTemplateId === viewingTemplate?.id ? (
                                    <ActivityIndicator size="small" color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.createModalButtonText}>Add to My Routines</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </Modal>

                {/* ── Active Workout Conflict Modal ── */}
                <Modal
                    visible={!!pendingStartSplit}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setPendingStartSplit(null)}
                >
                    <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "center", padding: 20 }}>
                        <View style={{ backgroundColor: "#1C1C1E", borderRadius: 18, borderWidth: 1, borderColor: "#2C2C2E", padding: 20 }}>
                            <Text style={{ color: "#FFFFFF", fontSize: 18, fontWeight: "700", marginBottom: 8 }}>
                                Workout already active
                            </Text>
                            <Text style={{ color: "#8E8E93", fontSize: 14, marginBottom: 20, lineHeight: 20 }}>
                                Continue "{activeDraftForUser?.splitTitle ?? activeWorkout.splitTitle ?? "your workout"}" or discard it before starting "{pendingStartSplit?.title}"?
                            </Text>
                            <View style={{ gap: 10 }}>
                                <TouchableOpacity
                                    onPress={() => {
                                        setPendingStartSplit(null);
                                        openActiveWorkout();
                                    }}
                                    style={{ paddingVertical: 13, borderRadius: 10, backgroundColor: "#007AFF", alignItems: "center" }}
                                >
                                    <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>Continue Workout</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={() => void handleDiscardAndStartRoutine()}
                                    style={{ paddingVertical: 13, borderRadius: 10, backgroundColor: colors.danger, alignItems: "center" }}
                                >
                                    <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>Discard & Start</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={() => setPendingStartSplit(null)}
                                    style={{ paddingVertical: 13, borderRadius: 10, backgroundColor: "#27272A", alignItems: "center" }}
                                >
                                    <Text style={{ color: "#FFFFFF", fontWeight: "600" }}>Cancel</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </Modal>

                {/* ── Delete Confirmation Modal ── */}
                <Modal
                    visible={!!pendingDeleteSplit}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setPendingDeleteSplit(null)}
                >
                    <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "center", padding: 20 }}>
                        <View style={{ backgroundColor: "#1C1C1E", borderRadius: 18, borderWidth: 1, borderColor: "#2C2C2E", padding: 20 }}>
                            <Text style={{ color: "#FFFFFF", fontSize: 18, fontWeight: "700", marginBottom: 8 }}>
                                Delete Routine
                            </Text>
                            <Text style={{ color: "#8E8E93", fontSize: 14, marginBottom: 20 }}>
                                Are you sure you want to delete "{pendingDeleteSplit?.title}"?
                            </Text>
                            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10 }}>
                                <TouchableOpacity
                                    onPress={() => setPendingDeleteSplit(null)}
                                    style={{ paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, backgroundColor: "#27272A" }}
                                >
                                    <Text style={{ color: "#FFFFFF", fontWeight: "600" }}>Cancel</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={() => void handleDeleteSplit()}
                                    style={{ paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.danger }}
                                >
                                    <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>Delete</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </Modal>

                {/* ── Rename Routine Modal ── */}
                <Modal
                    visible={!!pendingRenameSplit}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setPendingRenameSplit(null)}
                >
                    <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "center", padding: 20 }}>
                        <View style={{ backgroundColor: "#1C1C1E", borderRadius: 18, borderWidth: 1, borderColor: "#2C2C2E", padding: 20 }}>
                            <Text style={{ color: "#FFFFFF", fontSize: 18, fontWeight: "700", marginBottom: 16 }}>
                                Rename Routine
                            </Text>
                            <TextInput
                                value={renameValue}
                                onChangeText={setRenameValue}
                                placeholder="Routine name"
                                placeholderTextColor="#8E8E93"
                                autoFocus
                                selectTextOnFocus
                                maxLength={SPLIT_TITLE_MAX_LENGTH}
                                returnKeyType="done"
                                onSubmitEditing={() => void handleRenameSplit()}
                                style={{
                                    backgroundColor: "#27272A",
                                    borderRadius: 10,
                                    paddingHorizontal: 14,
                                    paddingVertical: 12,
                                    color: "#FFFFFF",
                                    fontSize: 16,
                                    marginBottom: 20,
                                }}
                            />
                            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10 }}>
                                <TouchableOpacity
                                    onPress={() => setPendingRenameSplit(null)}
                                    style={{ paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, backgroundColor: "#27272A" }}
                                >
                                    <Text style={{ color: "#FFFFFF", fontWeight: "600" }}>Cancel</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={() => void handleRenameSplit()}
                                    disabled={updateSplitMutation.isPending}
                                    style={{
                                        paddingHorizontal: 16,
                                        paddingVertical: 10,
                                        borderRadius: 10,
                                        backgroundColor: renameValue.trim().length >= SPLIT_TITLE_MIN_LENGTH
                                            ? colors.accent
                                            : "#3A3A3C",
                                    }}
                                >
                                    <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>Save</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </Modal>

                {/* ── Workout Calendar History Modal ── */}
                <AppCalendarModal
                    visible={calendarVisible}
                    eyebrow="Workout history"
                    visibleMonth={visibleWorkoutCalendarMonth}
                    highlightedDateKeys={completedWorkoutDateKeys}
                    onClose={() => setCalendarVisible(false)}
                    onToday={() => setVisibleWorkoutCalendarMonth(getMonthStart())}
                    onPreviousMonth={() => setVisibleWorkoutCalendarMonth((month) => shiftMonth(month, -1))}
                    onNextMonth={() => setVisibleWorkoutCalendarMonth((month) => shiftMonth(month, 1))}
                />
            </SmoothScrollView>
            <TutorialLayer targets={["workout.newRoutine", "workout.startRoutine"]} />
        </SafeAreaView>
    );
}
