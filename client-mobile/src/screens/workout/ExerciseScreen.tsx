// Imported from their own modules rather than from "expo-notifications".
// The package index re-exports DevicePushTokenAutoRegistration.fx, which calls
// addPushTokenListener at module scope -- and in Expo Go that throws outright,
// taking the whole app down at load with "[runtime not ready]". Reaching past
// the index keeps the push-registration side effect out of the graph entirely.
// Named, not default: these modules export named functions from SDK 57 on.
import { createThemedStyles } from "../../styling/theme";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
    View,
    Text,
    TouchableOpacity,
    ActivityIndicator,
    Modal,
    TextInput,
    ScrollView,
    AppState,
    Image,
    Share,
    type StyleProp,
    type TextStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute } from "@react-navigation/native";
import TopToast from "../../components/TopToast";
import { Image as ExpoImage, type ImageSource } from "expo-image";
import SequencedBottomSheetModal from "../../components/ui/SequencedBottomSheetModal";
import { TEMPORARY_WORKOUT_DESCRIPTION, type CompletedWorkoutSession, WorkoutSplit, WorkoutCatalogExercise } from "../../api/workout";
import { deleteSplitLocal } from "../../db/workoutPlanEdits";
import { useAuthStore } from "../../store/authStore";
import { useThemeStore } from "../../store/themeStore";
import {
    ActiveWorkoutSetDraft,
    useActiveWorkoutDraftStore,
} from "../../store/activeWorkoutDraftStore";
import { useWorkoutStore } from "../../store/workoutStore";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import {
    useWorkoutHistoryQuery,
    useWorkoutSplitQuery,
    useWorkoutCatalogQuery,
} from "../../hooks/queries/useWorkoutQuery";
import {
    useCreateWorkoutExerciseMutation,
    useCreateWorkoutSetMutation,
    useDeleteWorkoutExerciseMutation,
    useDeleteWorkoutSetMutation,
    useUpdateWorkoutExerciseMutation,
    useUpdateWorkoutSetMutation,
} from "../../hooks/mutations/useWorkoutMutation";
import { colors, fonts, radii, spacing, type } from "../../styling/theme";
import { buildWorkoutCompletion } from "../../services/workout/workoutCompletion";
import ExerciseDemoImage from "../../components/workout/ExerciseDemoImage";
import QuickLogBar, { type QuickLogOutcome } from "../../components/workout/QuickLogBar";
import DraggableExerciseList, { COMPACT_ROW_HEIGHT } from "../../components/workout/DraggableExerciseList";
import { GestureHandlerRootView, ScrollView as GestureScrollView } from "react-native-gesture-handler";
import Animated, { useAnimatedRef, useScrollOffset } from "react-native-reanimated";
import type { QuickLogEntry } from "../../services/workout/quickLog/parseQuickLog";
import type {
    ExerciseMatch,
    QuickLogCatalogItem,
    QuickLogRoutineItem,
} from "../../services/workout/quickLog/matchExercise";
import { planQuickLogSets } from "../../services/workout/quickLog/planQuickLogSets";
import { cacheExerciseMedia } from "../../services/workout/exerciseMediaCache";
import {
    enqueueWorkoutCompletion,
    getCompletedWorkoutsCacheKey,
    getPendingSessionId,
    getWorkoutSplitCache,
    requestOfflineWorkoutSync,
} from "../../db/offlineWorkout";
import { getLocalDateKey } from "../../utils/date";
import { queryClient } from "../../lib/queryClient";
import { queryKeys } from "../../hooks/queries/queryKeys";

const logo = require("../../../assets/logo.png");

// Gesture Handler's scroll view, so a held exercise card can take over from
// scrolling, made animated so the drag can read and drive its offset.
const AnimatedScrollView = Animated.createAnimatedComponent(GestureScrollView);

type RouteParams = {
    splitId: string;
    splitTitle: string;
    mode?: "active" | "view";
    quickLogPrefill?: string;
};

type SetDraft = ActiveWorkoutSetDraft;

type PendingDeleteSet = {
    id: string;
    setNumber: number;
};

const getElapsedSeconds = (startedAt: string | null) => {
    if (!startedAt) {
        return 0;
    }

    const started = new Date(startedAt).getTime();
    if (Number.isNaN(started)) {
        return 0;
    }

    return Math.max(0, Math.floor((Date.now() - started) / 1000));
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

function formatRestTimer(seconds: number) {
    const safeSeconds = Math.max(0, Math.floor(seconds));
    const minutes = Math.floor(safeSeconds / 60);
    const remainingSeconds = safeSeconds % 60;
    return `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
}

function parseTimerPart(value: string) {
    const parsed = Number(value.replace(/[^\d]/g, ""));
    return Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : 0;
}

/**
 * The two clocks own their own ticks.
 *
 * Both used to be state on the screen itself, so every tick re-rendered the
 * whole workout — each exercise, each set row, each input — and re-ran the
 * volume and set-count reductions over the entire split. During a rest that was
 * four full re-renders a second, which is what made logging sets feel stuck.
 * Kept as leaf components, a tick repaints one line of text.
 */
const WorkoutElapsedTime = React.memo(function WorkoutElapsedTime({
    startedAt,
    style,
}: {
    startedAt: string | null;
    style?: StyleProp<TextStyle>;
}) {
    const [secondsElapsed, setSecondsElapsed] = useState(() =>
        getElapsedSeconds(startedAt)
    );

    useEffect(() => {
        setSecondsElapsed(getElapsedSeconds(startedAt));
        if (!startedAt) {
            return;
        }

        const timer = setInterval(
            () => setSecondsElapsed(getElapsedSeconds(startedAt)),
            1000
        );
        return () => clearInterval(timer);
    }, [startedAt]);

    return <Text style={style ?? styles.statValue}>{formatDuration(secondsElapsed)}</Text>;
});

type ExerciseInstruction = {
    overview: string;
    steps: string[];
};

type ExerciseDemoState = "idle" | "loading" | "success" | "unavailable" | "error";

const getExerciseDemoErrorState = (message: string): ExerciseDemoState => {
    if (/\b404\b|not available|not found/i.test(message)) {
        return "unavailable";
    }
    return "error";
};

const getExerciseDemoMessage = (state: ExerciseDemoState) => {
    if (state === "unavailable") {
        return "Demonstration is not available for this exercise.";
    }
    return "Could not load the exercise demonstration.";
};

function formatSlug(slug: string | null) {
    if (!slug) {
        return "";
    }
    return slug
        .split("-")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ");
}

function getExerciseInstruction(exercise: WorkoutCatalogExercise): ExerciseInstruction {
    const instructions = Array.isArray(exercise.instructions)
        ? exercise.instructions.map((step) => typeof step === 'string' ? step.trim() : "").filter(Boolean)
        : [];
    return {
        overview: exercise.description?.trim() ?? "",
        steps: instructions,
    };
}

function getPrimaryTarget(exercise: WorkoutCatalogExercise) {
    const primaryTarget = exercise.targets.reduce<WorkoutCatalogExercise["targets"][number] | null>(
        (bestTarget, target) => {
            if (!bestTarget || target.percentage > bestTarget.percentage) {
                return target;
            }
            return bestTarget;
        },
        null
    );
    return primaryTarget?.muscleGroup.name.trim() || "Unassigned";
}

function getDefaultSetDraft(set: WorkoutSplit["exercises"][number]["sets"][number]): SetDraft {
    return {
        previousReps: String(set.reps),
        previousWeight: String(set.weight),
        previousDistanceKm: String(set.distanceKm ?? 0),
        previousDurationMinutes: String(set.durationMinutes ?? 0),
        reps: String(set.reps),
        weight: String(set.weight),
        distanceKm: String(set.distanceKm ?? 0),
        durationMinutes: String(set.durationMinutes ?? 0),
    };
}

function getEmptySetDraft(): SetDraft {
    return {
        previousReps: "0",
        previousWeight: "0",
        previousDistanceKm: "0",
        previousDurationMinutes: "0",
        reps: "0",
        weight: "0",
        distanceKm: "0",
        durationMinutes: "0",
    };
}

// The weight a quick-logged line ended up with, so a misread shows at a glance:
// "20 kg", "60/65/70 kg", or "no weight" when nothing was given or planned.
function describeQuickLogWeights(weights: number[]) {
    const distinct = [...new Set(weights)];
    if (distinct.length === 1 && distinct[0] === 0) {
        return "no weight";
    }
    const format = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(1));
    return `${distinct.length === 1 ? format(distinct[0]!) : weights.map(format).join("/")} kg`;
}

// Where a quick-logged match lives in the split. An exercise added by an
// earlier line of the same batch is there by now under its catalog id, so it
// is found rather than added twice.
function findQuickLogExercise(current: WorkoutSplit | null, match: ExerciseMatch) {
    return current?.exercises.find((exercise) =>
        match.workoutExerciseId
            ? exercise.id === match.workoutExerciseId
            : Boolean(match.catalogId) && exercise.exerciseCatalogId === match.catalogId
    ) ?? null;
}

function isCardioExercise(exercise: WorkoutSplit["exercises"][number]) {
    return exercise.trackingType === "cardio";
}

export default function WorkoutLogScreen() {
    const navigation = useNavigation<any>();
    const route = useRoute<any>();
    const params = route.params as RouteParams;
    /**
     * "view" means there is no session running — no clock, no rest timer, no
     * checking sets off, nothing to finish. It never meant the split itself was
     * frozen: it is the user's own plan, and the screen already let them add an
     * exercise to it here. Editing the sets is the same act, so the two ideas
     * are separate now and only the session half is gated by the mode.
     */
    const isReadOnly = params.mode === "view";
    const [isEditingView, setIsEditingView] = useState(false);
    const effectiveReadOnly = isReadOnly && !isEditingView;
    const scheme = useThemeStore((state) => state.scheme);
    const canEditSplit = true;
    const token = useAuthStore((state) => state.accessToken);
    const catalogQuery = useWorkoutCatalogQuery(Boolean(token));
    const userId = useAuthStore(function getUserId(state) {
        return state.user?.id;
    });
    const { activeWorkout, setActiveWorkout, resetActiveWorkout } = useWorkoutStore();
    const activeDraft = useActiveWorkoutDraftStore((state) => state.draft);
    const startWorkoutDraft = useActiveWorkoutDraftStore((state) => state.startWorkoutDraft);
    const updateWorkoutDraft = useActiveWorkoutDraftStore((state) => state.updateWorkoutDraft);
    const clearWorkoutDraft = useActiveWorkoutDraftStore((state) => state.clearWorkoutDraft);
    const [isFinishingSession, setIsFinishingSession] = useState(false);

    const splitQuery = useWorkoutSplitQuery(params.splitId);
    const historyQuery = useWorkoutHistoryQuery(isReadOnly);
    const createSetMutation = useCreateWorkoutSetMutation();
    const createExerciseMutation = useCreateWorkoutExerciseMutation();
    const updateExerciseMutation = useUpdateWorkoutExerciseMutation();
    // True while an exercise card is held and being dragged into a new place.
    const [isDraggingExercise, setIsDraggingExercise] = useState(false);
    const scrollRef = useAnimatedRef<any>();
    const scrollY = useScrollOffset(scrollRef);
    const updateSetMutation = useUpdateWorkoutSetMutation();
    const deleteExerciseMutation = useDeleteWorkoutExerciseMutation();
    const deleteSetMutation = useDeleteWorkoutSetMutation();
    const [split, setSplit] = useState<WorkoutSplit | null>(null);
    const [saving, setSaving] = useState(false);
    // Key (`${exerciseId}-${draftIndex}`) of the draft set currently being
    // saved, so its check renders filled the instant it's tapped instead of
    // only after the create round-trip resolves.
    const [savingDraftKey, setSavingDraftKey] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [setDrafts, setSetDrafts] = useState<Record<string, SetDraft[]>>({});
    const [setEditDrafts, setSetEditDrafts] = useState<Record<string, SetDraft>>({});
    const [checkedSets, setCheckedSets] = useState<Record<string, boolean>>({});
    const [pendingDeleteSet, setPendingDeleteSet] = useState<PendingDeleteSet | null>(null);
    const [pendingEndSession, setPendingEndSession] = useState(false);
    const [pendingDiscardSession, setPendingDiscardSession] = useState(false);
    const [restTimerModalVisible, setRestTimerModalVisible] = useState(false);
    const [restDurationSeconds, setRestDurationSeconds] = useState(0);
    const [restTimerEndsAt, setRestTimerEndsAt] = useState<number | null>(null);
    const [restMinutesInput, setRestMinutesInput] = useState("0");
    const [restSecondsInput, setRestSecondsInput] = useState("0");
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [mutatingExerciseId, setMutatingExerciseId] = useState<string | null>(null);
    const [exerciseMenuTarget, setExerciseMenuTarget] = useState<WorkoutSplit["exercises"][number] | null>(null);
    const [exerciseNotes, setExerciseNotes] = useState<Record<string, string>>({});
    
    const [detailExercise, setDetailExercise] = useState<WorkoutCatalogExercise | null>(null);
    const [demoState, setDemoState] = useState<ExerciseDemoState>("idle");
    const [demoSource, setDemoSource] = useState<ImageSource | null>(null);

    const openExerciseDescription = useCallback((exerciseCatalogId: string | null) => {
        if (!exerciseCatalogId) return;
        const catalogExercises = catalogQuery.data?.exercises ?? [];
        const exercise = catalogExercises.find(e => e.id === exerciseCatalogId);
        if (!exercise) return;

        if (exercise.workoutGif) {
            // Opens on the remote URL so an online view never waits on a disk
            // lookup, then swaps to the cached file once one is found. Offline
            // the remote source simply fails and the local one arrives a moment
            // later -- which is the difference between a demo that plays in a
            // basement gym and one that does not.
            setDemoSource({ uri: exercise.workoutGif, isAnimated: true });
            setDemoState("loading");

            // Opening an exercise's detail is a real signal the user means to
            // train it, so this is where an uncached demo is stored for offline
            // use -- as opposed to the list rows, which would cache everything
            // that scrolled past.
            void cacheExerciseMedia(exercise.id, exercise.workoutGif).then((localUri) => {
                if (localUri) {
                    setDemoSource({ uri: localUri, isAnimated: true });
                }
            });
        } else {
            setDemoSource(null);
            setDemoState("unavailable");
        }
        setDetailExercise(exercise);
    }, [catalogQuery.data?.exercises]);

    const cancelExerciseDemo = useCallback(() => {
        setDemoSource(null);
        setDemoState("idle");
    }, []);

    const closeExerciseDescription = useCallback(() => {
        cancelExerciseDemo();
        setDetailExercise(null);
    }, [cancelExerciseDemo]);

    const loading = !split && (splitQuery.isLoading || (isReadOnly && historyQuery.isLoading));
    const activeDraftMatchesScreen = Boolean(
        !isReadOnly &&
        activeDraft &&
        activeDraft.userId === userId &&
        activeDraft.splitId === params.splitId
    );
    const activeStartedAt = activeWorkout.startedAt
        ?? (activeDraftMatchesScreen ? activeDraft?.startedAt ?? null : null);
    const finishLocked = saving || isFinishingSession;
    const splitRef = useRef<WorkoutSplit | null>(null);
    const setDraftsRef = useRef<Record<string, SetDraft[]>>({});
    const setEditDraftsRef = useRef<Record<string, SetDraft>>({});
    const checkedSetsRef = useRef<Record<string, boolean>>({});
    const activeWorkoutRef = useRef(activeWorkout);
    const activeDraftRef = useRef(activeDraft);
    const draftAppliedRef = useRef(false);
    const finishInFlightRef = useRef(false);
    const discardInFlightRef = useRef(false);
    const restDurationRef = useRef(0);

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
        restDurationRef.current = restDurationSeconds;
    }, [restDurationSeconds]);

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

    const getSetEditDraft = useCallback((setId: string, fallback: SetDraft) => {
        return setEditDrafts[setId] ?? fallback;
    }, [setEditDrafts]);

    // A failed load carries its own reason; a successful one that came back
    // without a split does not, and printing its message put "Fetched workout
    // split" on screen where an error belonged.
    const getSplitLoadError = (response: { success: boolean; message?: string }) =>
        (response.success ? null : response.message) || "Failed to load workout";

    // A load that comes back empty must not clear a workout that is already on
    // screen. The session is running, the local draft holds the plan, and the
    // server having nothing to say about it for a moment is no reason to throw
    // that away -- an empty workout was losing its own split three seconds in.
    // The error is only worth showing when there is nothing left behind it.
    const handleFailedLoad = useCallback(async function (message: string) {
        // The running workout's draft is the better answer than either the
        // error or the split already on screen: it is the newest copy of the
        // plan, so an exercise added while the server had nothing to say about
        // this split still shows up here.
        const draft = activeDraftRef.current;
        const draftSplit = !isReadOnly && draft && draft.userId === userId && draft.splitId === params.splitId
            ? draft.split
            : null;

        if (draftSplit) {
            applySplit(draftSplit, { preserveLocalDrafts: true });
            setError(null);
            return;
        }

        if (splitRef.current) {
            return;
        }

        // Before showing an error state, check if the local SQLite database holds the split.
        // During morning cold starts or network recovery, this prevents blanking out a valid plan.
        if (userId && params.splitId) {
            try {
                const localCached = await getWorkoutSplitCache(userId, params.splitId);
                if (localCached && localCached.exercises?.length > 0) {
                    applySplit(localCached, { preserveLocalDrafts: !isReadOnly });
                    setError(null);
                    return;
                }
            } catch (cacheErr) {
                console.warn("Failed checking local split cache on failed load:", cacheErr);
            }
        }

        applySplit(null);
        setError(message);
    }, [applySplit, isReadOnly, params.splitId, userId]);

    const refetchSplit = useCallback(async function () {
        const result = await splitQuery.refetch();
        const response = result.data;

        if (response?.success && response.split) {
            applySplit(response.split, { preserveLocalDrafts: !isReadOnly });
            setError(null);
        } else if (response) {
            handleFailedLoad(getSplitLoadError(response));
        }

        return result;
    }, [applySplit, handleFailedLoad, isReadOnly, splitQuery.refetch]);

    useEffect(function () {
        const response = splitQuery.data;

        if (response?.success && response.split) {
            applySplit(response.split, { preserveLocalDrafts: !isReadOnly });
            setError(null);
            return;
        }

        if (response && !splitQuery.isLoading) {
            handleFailedLoad(getSplitLoadError(response));
        }
    }, [applySplit, handleFailedLoad, isReadOnly, splitQuery.data, splitQuery.isLoading]);

    useEffect(function () {
        if (splitQuery.isError) {
            handleFailedLoad("Failed to load workout");
        }
    }, [handleFailedLoad, splitQuery.isError]);

    useRefreshOnFocus(splitQuery, Boolean(token && params.splitId));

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

    // The exercise picker writes what it added into the draft and comes
    // straight back, so the draft can hold a plan this screen has never
    // rendered. The refetch it triggers does not deliver it either: an empty
    // workout's split comes back as nothing at all, and a response identical to
    // the last one is the same object, which re-runs no effect that reads it.
    // Taking the draft on focus is what makes an added exercise appear at all.
    useEffect(() => {
        const unsubscribe = navigation.addListener("focus", () => {
            if (isReadOnly || !userId) {
                return;
            }

            // Read through the store rather than the render's copy: this fires
            // outside React's own update, after the picker changed the draft.
            const draft = useActiveWorkoutDraftStore.getState().draft;
            if (!draft || draft.userId !== userId || draft.splitId !== params.splitId) {
                return;
            }

            // Snapshots are saved by reference, so the draft only differs from
            // what is on screen when something else has moved it on.
            if (!draft.split || draft.split === splitRef.current) {
                return;
            }

            applySplit(draft.split, { preserveLocalDrafts: true });
            setError(null);
        });

        return unsubscribe;
    }, [applySplit, isReadOnly, navigation, params.splitId, userId]);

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
                !activeStartedAt ||
                pendingEndSession ||
                isFinishingSession ||
                finishInFlightRef.current ||
                discardInFlightRef.current
            ) {
                return;
            }

            event.preventDefault();
            setPendingEndSession(true);
        });

        return unsubscribe;
    }, [activeStartedAt, isFinishingSession, isReadOnly, navigation, pendingEndSession]);

    const startRestTimer = useCallback(() => {
        const duration = restDurationRef.current;
        if (isReadOnly || duration <= 0) {
            return;
        }

        setRestTimerEndsAt(Date.now() + duration * 1000);
    }, [isReadOnly]);

    useEffect(() => {
        if (isReadOnly) {
            setRestTimerEndsAt(null);
        }
    }, [isReadOnly]);

    const openRestTimerModal = useCallback(() => {
        const configuredSeconds = restDurationRef.current;
        setRestMinutesInput(String(Math.floor(configuredSeconds / 60)));
        setRestSecondsInput(String(configuredSeconds % 60));
        setRestTimerModalVisible(true);
    }, []);

    const handleSaveRestTimer = useCallback(() => {
        const minutes = Math.min(parseTimerPart(restMinutesInput), 99);
        const seconds = Math.min(parseTimerPart(restSecondsInput), 59);
        const nextDuration = minutes * 60 + seconds;

        restDurationRef.current = nextDuration;
        setRestDurationSeconds(nextDuration);
        setRestTimerEndsAt(null);
        setRestMinutesInput(String(minutes));
        setRestSecondsInput(String(seconds));
        setRestTimerModalVisible(false);
        setToastMsg(
            nextDuration > 0
                ? `Rest timer set to ${formatRestTimer(nextDuration)}.`
                : "Rest timer cleared."
        );
    }, [restMinutesInput, restSecondsInput]);

    const handleClearRestTimer = useCallback(() => {
        restDurationRef.current = 0;
        setRestDurationSeconds(0);
        setRestTimerEndsAt(null);
        setRestMinutesInput("0");
        setRestSecondsInput("0");
        setRestTimerModalVisible(false);
        setToastMsg("Rest timer cleared.");
    }, []);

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
            [exercise.id]: [...(prev[exercise.id] ?? []), getEmptySetDraft()],
        }));
    };

    // --- Quick log -------------------------------------------------------
    // A typed line ("incline db press 3x10 20kg") is logged as soon as it is
    // sent, exactly as if the sets had been filled in and ticked by hand: the
    // values go into the set drafts, the ticks into checkedSets, and extra sets
    // and exercises are added through the same local mutations as "+ Add Set"
    // and the picker. Each line hands back an undo, which is what makes logging
    // without a confirm step safe.
    const quickLogRoutine = useMemo<QuickLogRoutineItem[]>(
        () => (split?.exercises ?? []).map((exercise) => ({
            id: exercise.id,
            title: exercise.title,
            exerciseCatalogId: exercise.exerciseCatalogId,
            trackingType: exercise.trackingType,
        })),
        [split?.exercises]
    );
    const quickLogCatalog = useMemo<QuickLogCatalogItem[]>(
        () => (catalogQuery.data?.exercises ?? []).map((exercise: WorkoutCatalogExercise) => ({
            id: exercise.id,
            name: exercise.name,
            trackingType: exercise.trackingType,
        })),
        [catalogQuery.data?.exercises]
    );

    // Puts the workout back as it was before one quick-logged line: the sets
    // it filled get their earlier values and lose their tick, and the sets and
    // exercise it added are deleted again.
    const undoQuickLog = useCallback(async (record: {
        splitId: string;
        previousFills: Array<{ setId: string; draft: SetDraft | undefined }>;
        createdSetIds: string[];
        createdExerciseId: string | null;
    }) => {
        const createdSetIds = new Set(record.createdSetIds);
        const nextDrafts = { ...setEditDraftsRef.current };
        const nextChecked = { ...checkedSetsRef.current };

        for (const { setId, draft } of record.previousFills) {
            if (draft) {
                nextDrafts[setId] = draft;
            } else {
                delete nextDrafts[setId];
            }
            // Only unticked sets are ever filled, so unticked is the way back.
            delete nextChecked[setId];
        }
        createdSetIds.forEach((setId) => {
            delete nextDrafts[setId];
            delete nextChecked[setId];
        });

        const currentSplit = splitRef.current;
        const nextSplit = currentSplit
            ? {
                ...currentSplit,
                exercises: currentSplit.exercises
                    .filter((exercise) => exercise.id !== record.createdExerciseId)
                    .map((exercise) => ({
                        ...exercise,
                        sets: exercise.sets.filter((set) => !createdSetIds.has(set.id)),
                    })),
            }
            : currentSplit;

        splitRef.current = nextSplit;
        setEditDraftsRef.current = nextDrafts;
        checkedSetsRef.current = nextChecked;
        setSplit(nextSplit);
        setSetEditDrafts(nextDrafts);
        setCheckedSets(nextChecked);

        try {
            // Deleting the exercise takes its sets with it.
            if (record.createdExerciseId) {
                await deleteExerciseMutation.mutateAsync({
                    splitId: record.splitId,
                    exerciseId: record.createdExerciseId,
                });
            } else {
                for (const setId of record.createdSetIds) {
                    await deleteSetMutation.mutateAsync({ splitId: record.splitId, setId });
                }
            }
        } catch (undoError) {
            console.error("Quick log undo failed:", undoError);
            setToastMsg("Could not fully undo that. Check the sets below.");
        }
    }, [deleteExerciseMutation, deleteSetMutation]);

    const handleQuickLog = useCallback(async (
        entry: QuickLogEntry,
        match: ExerciseMatch
    ): Promise<QuickLogOutcome> => {
        const currentSplit = splitRef.current;
        if (!currentSplit) {
            return { ok: false, error: "This workout has not loaded yet." };
        }

        let exercise = findQuickLogExercise(currentSplit, match);
        const result = planQuickLogSets(
            entry,
            exercise ?? { trackingType: match.trackingType, sets: [] },
            { drafts: setEditDraftsRef.current, checked: checkedSetsRef.current }
        );
        if (!result.ok) {
            return {
                ok: false,
                error: result.reason === "no-cardio"
                    ? `Add a distance or time for ${match.name}, like 2 km 15 min.`
                    : `Add reps for ${match.name}, like 3x10 or 12 10 8.`,
            };
        }

        let createdExerciseId: string | null = null;
        const createdSets: WorkoutSplit["exercises"][number]["sets"] = [];

        try {
            let nextSplit = currentSplit;

            if (!exercise) {
                const catalogExercise = catalogQuery.data?.exercises.find(
                    (item: WorkoutCatalogExercise) => item.id === match.catalogId
                );
                const response = await createExerciseMutation.mutateAsync({
                    splitId: currentSplit.id,
                    exerciseCatalogId: match.catalogId,
                    title: match.name,
                    targetMuscle: catalogExercise ? getPrimaryTarget(catalogExercise) : undefined,
                    orderIndex: currentSplit.exercises.length,
                });
                if (!response.success || !response.exercise) {
                    return { ok: false, error: response.message || `Could not add ${match.name}.` };
                }

                // The local create does not know the catalog's tracking type;
                // a cardio exercise has to be laid out as one straight away.
                exercise = { ...response.exercise, trackingType: match.trackingType };
                createdExerciseId = exercise.id;
                nextSplit = { ...nextSplit, exercises: [...nextSplit.exercises, exercise] };
            }

            const target = exercise;
            const nextDrafts = { ...setEditDraftsRef.current };
            const nextChecked = { ...checkedSetsRef.current };
            const previousFills = result.plan.fills.map((fill) => ({
                setId: fill.setId,
                draft: setEditDraftsRef.current[fill.setId],
            }));

            for (const fill of result.plan.fills) {
                nextDrafts[fill.setId] = {
                    ...(nextDrafts[fill.setId] ?? getEmptySetDraft()),
                    reps: String(fill.values.reps),
                    weight: String(fill.values.weight),
                    distanceKm: String(fill.values.distanceKm),
                    durationMinutes: String(fill.values.durationMinutes),
                };
                nextChecked[fill.setId] = true;
            }

            for (const [index, values] of result.plan.creates.entries()) {
                const response = await createSetMutation.mutateAsync({
                    splitId: currentSplit.id,
                    exerciseId: target.id,
                    setNumber: target.sets.length + index + 1,
                    ...values,
                });
                if (!response.success || !response.set) {
                    throw new Error(response.message || "Failed to add a set");
                }
                createdSets.push(response.set);
                nextDrafts[response.set.id] = getDefaultSetDraft(response.set);
                nextChecked[response.set.id] = true;
            }

            if (createdSets.length > 0) {
                nextSplit = {
                    ...nextSplit,
                    exercises: nextSplit.exercises.map((item) =>
                        item.id === target.id ? { ...item, sets: [...item.sets, ...createdSets] } : item
                    ),
                };
            }

            // Refs first: the next line of a batch reads them before React has
            // re-rendered, and so does a split refetch the creates set off.
            splitRef.current = nextSplit;
            setEditDraftsRef.current = nextDrafts;
            checkedSetsRef.current = nextChecked;
            setSplit(nextSplit);
            setSetEditDrafts(nextDrafts);
            setCheckedSets(nextChecked);
            startRestTimer();

            const loggedCount = result.plan.fills.length + result.plan.creates.length;
            const record = {
                splitId: currentSplit.id,
                previousFills,
                createdSetIds: createdSets.map((set) => set.id),
                createdExerciseId,
            };

            return {
                ok: true,
                summary: target.trackingType === "cardio"
                    ? `Logged ${match.name}`
                    : `Logged ${loggedCount} ${loggedCount === 1 ? "set" : "sets"} · ${match.name} · ${describeQuickLogWeights([
                        ...result.plan.fills.map((fill) => fill.values.weight),
                        ...result.plan.creates.map((values) => values.weight),
                    ])}`,
                undo: () => undoQuickLog(record),
            };
        } catch (quickLogError) {
            console.error("Quick log failed:", quickLogError);
            // A half-applied line is worse than none: take back what was added.
            if (createdExerciseId || createdSets.length > 0) {
                await undoQuickLog({
                    splitId: currentSplit.id,
                    previousFills: [],
                    createdSetIds: createdSets.map((set) => set.id),
                    createdExerciseId,
                });
            }
            return {
                ok: false,
                error: quickLogError instanceof Error ? quickLogError.message : `Could not log ${match.name}.`,
            };
        }
    }, [catalogQuery.data?.exercises, createExerciseMutation, createSetMutation, startRestTimer, undoQuickLog]);

    // --- Reordering exercises -------------------------------------------
    const reorderItems = useMemo<Array<{ id: string; title: string; subtitle: string }>>(
        () => (split?.exercises ?? []).map((exercise) => {
            const cardio = isCardioExercise(exercise);
            const total = exercise.sets.length;
            const done = exercise.sets.filter((set) => checkedSets[set.id]).length;
            const unit = cardio ? (total === 1 ? "interval" : "intervals") : (total === 1 ? "set" : "sets");
            return {
                id: exercise.id,
                title: exercise.title,
                subtitle: isReadOnly || done === 0
                    ? `${total} ${unit}`
                    : `${done} of ${total} ${unit} done`,
            };
        }),
        [checkedSets, isReadOnly, split?.exercises]
    );

    const handleExerciseDragState = useCallback((dragging: boolean) => {
        setIsDraggingExercise(dragging);
        if (dragging) {
            setExerciseMenuTarget(null);
        }
    }, []);

    // The new order shows at once; each exercise that moved has its orderIndex
    // saved through the same local, queued edit the picker uses, which is also
    // what the active-workout draft and the finished record read the order from.
    const handleReorderExercises = async (orderedIds: string[]) => {
        const currentSplit = splitRef.current;
        if (!currentSplit) {
            return;
        }

        const byId = new Map(currentSplit.exercises.map((exercise) => [exercise.id, exercise]));
        const ordered = [
            ...orderedIds.flatMap((id) => {
                const exercise = byId.get(id);
                return exercise ? [exercise] : [];
            }),
            // Anything added while the sheet was open keeps its place at the end.
            ...currentSplit.exercises.filter((exercise) => !orderedIds.includes(exercise.id)),
        ];
        const moved = ordered.filter((exercise, index) => exercise.orderIndex !== index);
        const nextSplit = {
            ...currentSplit,
            exercises: ordered.map((exercise, index) => ({ ...exercise, orderIndex: index })),
        };

        splitRef.current = nextSplit;
        setSplit(nextSplit);

        try {
            for (const exercise of moved) {
                await updateExerciseMutation.mutateAsync({
                    splitId: currentSplit.id,
                    exerciseId: exercise.id,
                    orderIndex: ordered.indexOf(exercise),
                });
            }
        } catch (reorderError) {
            console.error("Failed to save exercise order:", reorderError);
            setToastMsg("Could not save the new order.");
        }
    };

    const handleUpdateDraftSet = (
        exerciseId: string,
        draftIndex: number,
        field: keyof SetDraft,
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
        if (!canEditSplit || !token) {
            return;
        }

        const draft = setDrafts[exercise.id]?.[draftIndex];
        if (!draft) {
            return;
        }

        const cardio = isCardioExercise(exercise);
        const repsInput = draft.reps.trim();
        const weightInput = draft.weight.trim();
        const distanceInput = (draft.distanceKm ?? "").trim();
        const durationInput = (draft.durationMinutes ?? "").trim();
        const reps = Number(repsInput);
        const weight = weightInput ? Number(weightInput) : 0;
        const distanceKm = distanceInput ? Number(distanceInput) : 0;
        const durationMinutes = durationInput ? Number(durationInput) : 0;

        if (!cardio && (!repsInput || !Number.isFinite(reps) || reps < 0)) {
            setError("Enter valid reps");
            return;
        }

        if (!cardio && weightInput && (!Number.isFinite(weight) || weight < 0)) {
            setError("Enter valid weight");
            return;
        }

        if (cardio && (!distanceInput || !Number.isFinite(distanceKm) || distanceKm < 0)) {
            setError("Enter valid distance");
            return;
        }

        if (cardio && (!durationInput || !Number.isFinite(durationMinutes) || durationMinutes < 0)) {
            setError("Enter valid time");
            return;
        }

        try {
            setSaving(true);
            setSavingDraftKey(`${exercise.id}-${draftIndex}`);
            const response = await createSetMutation.mutateAsync({
                splitId: params.splitId,
                exerciseId: exercise.id,
                setNumber: exercise.sets.length + 1,
                reps: cardio ? 0 : reps,
                weight: cardio ? 0 : weight,
                distanceKm: cardio ? distanceKm : 0,
                durationMinutes: cardio ? Math.round(durationMinutes) : 0,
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
                        previousDistanceKm: String(createdSet.distanceKm),
                        previousDurationMinutes: String(createdSet.durationMinutes),
                        reps: String(createdSet.reps),
                        weight: String(createdSet.weight),
                        distanceKm: String(createdSet.distanceKm),
                        durationMinutes: String(createdSet.durationMinutes),
                    },
                }));

                // Tapping a set's check means "mark it done", so keep it checked
                // once the create resolves — the user shouldn't have to tap the
                // box a second time after the set is saved.
                setCheckedSets((prev) => {
                    const nextCheckedSets = { ...prev, [createdSet.id]: true };
                    checkedSetsRef.current = nextCheckedSets;
                    return nextCheckedSets;
                });
                startRestTimer();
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
        if (!canEditSplit || !token || !pendingDeleteSet) {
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
                ...(prev[setId] ?? getEmptySetDraft()),
                [field]: value,
            },
        }));
    };

    /**
     * Persist an edited set value when the field is left.
     *
     * During a session these edits ride along with the completion payload, so
     * they are already saved. Outside one there is no finish step to carry
     * them, and typing into a set would have looked like it worked and then
     * lost the number on the next load — so it is written on blur instead.
     *
     * A blur with nothing changed must not write: leaving a field you only
     * tapped into is the common case, and every write costs a round-trip and
     * invalidates the split.
     */
    const handleCommitSetField = async (
        set: WorkoutSplit["exercises"][number]["sets"][number],
        field: "reps" | "weight" | "distanceKm" | "durationMinutes"
    ) => {
        if (!isReadOnly || !token || saving) {
            return;
        }

        const draft = setEditDrafts[set.id];
        const raw = draft?.[field]?.trim();
        if (!raw) {
            return;
        }

        const parsed = Number(raw);
        if (!Number.isFinite(parsed) || parsed < 0) {
            setError("Enter a valid number");
            return;
        }

        const next = field === "durationMinutes" ? Math.round(parsed) : parsed;
        if (next === set[field]) {
            return;
        }

        try {
            setSaving(true);
            const response = await updateSetMutation.mutateAsync({
                splitId: params.splitId,
                setId: set.id,
                [field]: next,
            });

            if (!response.success) {
                setError(response.message || "Failed to update set");
                return;
            }

            setError(null);
            await refetchSplit();
        } catch (updateError) {
            setError(updateError instanceof Error ? updateError.message : "Failed to update set");
        } finally {
            setSaving(false);
        }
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
        if (!canEditSplit || !token || mutatingExerciseId === exercise.id) {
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
        const wasChecked = Boolean(checkedSetsRef.current[set.id]);
        const nextCheckedSets = { ...checkedSetsRef.current };

        if (nextCheckedSets[set.id]) {
            delete nextCheckedSets[set.id];
        } else {
            nextCheckedSets[set.id] = true;
        }

        checkedSetsRef.current = nextCheckedSets;
        setCheckedSets(nextCheckedSets);

        if (!wasChecked) {
            startRestTimer();
        }
    };

    const handleFinish = async () => {
        if (finishInFlightRef.current || finishLocked) {
            return;
        }

        finishInFlightRef.current = true;

        try {
            setSaving(true);
            const sessionId = (
                activeWorkoutRef.current.sessionId
                ?? activeDraftRef.current?.sessionId
                ?? null
            );
            // Read the clock here rather than mirroring it in state: the elapsed
            // display owns its own tick now, and this is the only other reader.
            const durationMinutes = Math.max(
                0,
                Math.round(getElapsedSeconds(activeStartedAt) / 60)
            );

            const finishOffline = async () => {
                if (!userId || !split) {
                    throw new Error("Workout data is unavailable offline");
                }

                const startedAt = activeStartedAt ?? new Date().toISOString();
                const finishedAt = new Date().toISOString();

                // Built by the shared builder rather than here, so the finish
                // button and the six-hour auto-finish produce byte-identical
                // records. The queued payload carries the workout as performed;
                // until it did, the server read the reps back off the split at
                // upload time, so a split edited while the workout sat in the
                // queue rewrote history and a deleted one erased it.
                const built = buildWorkoutCompletion({
                    split,
                    checkedSets,
                    setEditDrafts,
                    sessionId,
                    startedAt,
                    finishedAt,
                    localDate: getLocalDateKey(),
                    durationMinutes,
                });

                // Derived from the same build as the queued payload rather than
                // recomputed. Two passes over the same sets is how the celebration
                // screen and the upload drifted apart -- and the local pass had
                // its own copy of the blank-field bug that recorded a cleared
                // weight box as zero.
                const exercisesById = new Map(
                    split.exercises.map((exercise) => [exercise.id, exercise] as const)
                );
                const exercises = built.performedExercises.map((performed) => {
                    const source = exercisesById.get(performed.workoutExerciseId ?? "");
                    const sourceSets = (source?.sets ?? []).filter((set) =>
                        built.payload.completedSetIds.includes(set.id)
                    );

                    return {
                        ...(source ?? {
                            id: performed.workoutExerciseId ?? performed.nameSnapshot,
                            exerciseCatalogId: performed.exerciseCatalogId,
                            trackingType: "strength" as const,
                            title: performed.nameSnapshot,
                            targetMuscle: "",
                            orderIndex: performed.orderIndex,
                        }),
                        sets: performed.sets.map((performedSet, index) => {
                            const sourceSet = sourceSets[index];

                            return {
                                id: sourceSet?.id ?? `${performed.nameSnapshot}-${index}`,
                                setNumber: performedSet.setNumber,
                                reps: performedSet.reps,
                                weight: performedSet.weight,
                                distanceKm: performedSet.distanceKm,
                                durationMinutes: performedSet.durationMinutes,
                                completed: true,
                            };
                        }),
                    };
                });

                const clientMutationId = await enqueueWorkoutCompletion({
                    userId,
                    splitId: split.id,
                    payload: built.payload,
                });
                const allSets = exercises.flatMap((exercise) => exercise.sets);
                const totalVolume = allSets.reduce(
                    (sum, set) => sum + set.reps * set.weight,
                    0
                );
                const totalDistanceKm = allSets.reduce(
                    (sum, set) => sum + set.distanceKm,
                    0
                );
                const totalCardioMinutes = allSets.reduce(
                    (sum, set) => sum + set.durationMinutes,
                    0
                );
                const localSession: CompletedWorkoutSession = {
                    id: getPendingSessionId(clientMutationId),
                    splitId: split.id,
                    userId,
                    status: "completed",
                    notes: "",
                    durationMinutes,
                    caloriesBurned: 0,
                    startedAt,
                    finishedAt,
                    activityDate: getLocalDateKey(),
                    snapshot: {
                        splitId: split.id,
                        title: split.title,
                        // An empty workout's description is the marker that
                        // keeps its split out of the saved list, not a category
                        // -- the breakdown was captioning the session with it.
                        category: !split.description || split.description === TEMPORARY_WORKOUT_DESCRIPTION
                            ? "Workout"
                            : split.description,
                        exercises,
                        totalSets: allSets.length,
                        totalReps: allSets.reduce((sum, set) => sum + set.reps, 0),
                        totalVolume,
                        totalDistanceKm,
                        totalCardioMinutes,
                        muscleGroups: [],
                    },
                    totalVolume,
                    totalDistanceKm,
                    totalCardioMinutes,
                };
                const historyKey = getCompletedWorkoutsCacheKey(userId);
                const cached = await AsyncStorage.getItem(historyKey);
                const sessions = cached
                    ? JSON.parse(cached) as CompletedWorkoutSession[]
                    : [];
                await AsyncStorage.setItem(
                    historyKey,
                    JSON.stringify([localSession, ...sessions])
                );
                queryClient.setQueryData(queryKeys.workouts.history, {
                    success: true,
                    message: "Workout finished offline",
                    sessions: [localSession, ...sessions],
                });
                await clearWorkoutDraft(userId);
                resetActiveWorkout();
                // Straight to the celebration rather than the breakdown: the
                // breakdown is an analytics screen and is still one tap away
                // from here, but finishing a workout should land on the result,
                // not on a chart of the last three months.
                navigation.replace("WorkoutCompleteScreen", {
                    sessionId: localSession.id,
                });
                setTimeout(requestOfflineWorkoutSync, 0);
            };

            // Local-first: the completion is persisted before any server work.
            // The offline sync worker uploads it immediately when connectivity exists.
            await finishOffline();
        } catch (finishError) {
            console.error("Failed to finish workout:", finishError);
            try {
                await saveDraftSnapshot(true);
                setError("Could not save the workout offline. Please try again.");
            } catch {
                setError("Failed to finish workout");
            }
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
            if (userId && split?.description === TEMPORARY_WORKOUT_DESCRIPTION) {
                try {
                    // Deleted on the device and queued for the server, like
                    // every other plan edit. Discarding a workout must not need
                    // a connection -- it is the one thing a user does when they
                    // have decided the session is over.
                    await deleteSplitLocal(userId, split.id);
                } catch (cleanupError) {
                    console.error("Failed to clean up temporary workout:", cleanupError);
                }
            }
            await clearWorkoutDraft(userId);
            resetActiveWorkout();
            setPendingDiscardSession(false);

            if (navigation.canGoBack()) {
                navigation.goBack();
            } else {
                navigation.navigate("Main", { initialTab: "Workout" });
            }
        } finally {
            setSaving(false);
            discardInFlightRef.current = false;
        }
    };

    const latestCompletedSession = historyQuery.data?.sessions.find(
        (session) => session.splitId === params.splitId
    ) ?? null;
    const completedSetIds = new Set(
        latestCompletedSession?.snapshot?.exercises.flatMap((exercise) =>
            exercise.sets.map((set) => set.id)
        ) ?? []
    );

    const handleStartFromDetails = async () => {
        if (!token || !userId || !split) return;

        const currentDraft = activeDraftRef.current;
        const currentWorkout = activeWorkoutRef.current;
        const activeSplitId = currentDraft?.userId === userId
            ? currentDraft.splitId
            : currentWorkout.splitId;

        if (activeSplitId && activeSplitId !== split.id) {
            setToastMsg("Finish or discard your active workout before starting this split.");
            return;
        }

        try {
            let sessionId = currentDraft?.splitId === split.id
                ? currentDraft.sessionId
                : currentWorkout.splitId === split.id
                    ? currentWorkout.sessionId
                    : null;
            let startedAt = currentDraft?.splitId === split.id
                ? currentDraft.startedAt
                : currentWorkout.splitId === split.id
                    ? currentWorkout.startedAt
                    : null;

            if (!sessionId || !startedAt) {
                sessionId = null;
                startedAt = new Date().toISOString();
            }

            setActiveWorkout({ splitId: split.id, splitTitle: split.title, sessionId, startedAt });
            await startWorkoutDraft({
                userId,
                splitId: split.id,
                splitTitle: split.title,
                sessionId,
                startedAt,
                split,
            });
            navigation.replace("WorkoutLogScreen", {
                splitId: split.id,
                splitTitle: split.title,
                mode: "active",
            });
        } catch (startError) {
            console.error("Failed to start workout from split details:", startError);
            setToastMsg("Failed to start workout.");
        }
    };

    const handleShareRoutine = async () => {
        if (!split) return;
        try {
            const exerciseList = split.exercises
                .map((ex) => `• ${ex.title}: ${ex.sets.length} sets`)
                .join("\n");
            await Share.share({
                message: `Routine: ${split.title}\n\n${exerciseList}`,
                title: split.title,
            });
        } catch {
            // ignored
        }
    };

    const detailInstruction = detailExercise ? getExerciseInstruction(detailExercise) : null;
    const detailTargets = detailExercise
        ? [...detailExercise.targets].sort((left, right) => right.percentage - left.percentage)
        : [];

    return (
        // Gestures only work under a GestureHandlerRootView, and the app has
        // none at its root -- this screen brings its own for the card drag.
        <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaView style={styles.container}>
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />
            <View style={styles.header}>
                {effectiveReadOnly ? (
                    <>
                        <TouchableOpacity
                            style={styles.viewHeaderBackBtn}
                            onPress={() => navigation.goBack()}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                            <Ionicons name="arrow-back" size={24} color={colors.text} />
                        </TouchableOpacity>
                        <Text style={styles.viewHeaderTitle} numberOfLines={1}>
                            {split?.title ?? params.splitTitle ?? "Routine"}
                        </Text>
                        <View style={styles.viewHeaderRightActions}>
                            <TouchableOpacity
                                style={styles.viewHeaderIconBtn}
                                onPress={handleShareRoutine}
                                activeOpacity={0.7}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            >
                                <Ionicons name="share-outline" size={24} color={colors.text} />
                            </TouchableOpacity>
                        </View>
                    </>
                ) : isReadOnly && isEditingView ? (
                    <>
                        <TouchableOpacity
                            style={styles.viewHeaderBackBtn}
                            onPress={() => setIsEditingView(false)}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                            <Ionicons name="arrow-back" size={24} color={colors.text} />
                        </TouchableOpacity>
                        <Text style={styles.viewHeaderTitle} numberOfLines={1}>
                            Edit Routine
                        </Text>
                        <TouchableOpacity
                            style={styles.viewDoneBtn}
                            onPress={() => setIsEditingView(false)}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.viewDoneBtnText}>Done</Text>
                        </TouchableOpacity>
                    </>
                ) : (
                    <>
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Minimize workout"
                            style={styles.minimizeBtn}
                            onPress={() => navigation.goBack()}
                        >
                            <Ionicons name="chevron-down" size={24} color={colors.text} />
                            <WorkoutElapsedTime startedAt={activeStartedAt} style={styles.headerTimerText} />
                        </TouchableOpacity>

                        <View style={styles.headerRightActions}>
                            <TouchableOpacity
                                activeOpacity={0.84}
                                accessibilityRole="button"
                                accessibilityLabel="Rest timer"
                                style={styles.stopwatchBtn}
                                onPress={openRestTimerModal}
                            >
                                <Ionicons
                                    name={restTimerEndsAt ? "timer" : "timer-outline"}
                                    size={24}
                                    color={restTimerEndsAt ? "#007AFF" : colors.text}
                                />
                            </TouchableOpacity>

                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel="Finish workout"
                                style={[styles.finishBtn, finishLocked && { opacity: 0.75 }]}
                                onPress={confirmFinishSession}
                                disabled={finishLocked}
                            >
                                <Text style={styles.finishBtnText}>Finish</Text>
                            </TouchableOpacity>
                        </View>
                    </>
                )}
            </View>

            {loading ? (
                <ActivityIndicator color={colors.accent} style={{ marginTop: 24 }} />
            ) : error ? (
                <View style={styles.errorState}>
                    <Text style={styles.errorText}>{error}</Text>
                    <TouchableOpacity
                        activeOpacity={0.86}
                        style={styles.errorRetryButton}
                        onPress={() => void refetchSplit()}
                        disabled={splitQuery.isFetching}
                    >
                        {splitQuery.isFetching ? (
                            <ActivityIndicator color={colors.onAccent} size="small" />
                        ) : (
                            <Text style={styles.addExerciseButtonText}>Try again</Text>
                        )}
                    </TouchableOpacity>
                </View>
            ) : (
                <AnimatedScrollView
                    ref={scrollRef}
                    style={styles.scroll}
                    contentContainerStyle={styles.scrollContent}
                    // Lets the quick-log send button and its choices take a tap
                    // while the keyboard is up, instead of only closing it.
                    keyboardShouldPersistTaps="handled"
                    scrollEnabled={!isDraggingExercise}
                >
                    {effectiveReadOnly ? (
                        <>
                            <View style={styles.viewSubheaderRow}>
                                <Text style={styles.viewSubheaderTitle}>Exercises</Text>
                                {canEditSplit && (
                                    <TouchableOpacity onPress={() => setIsEditingView(true)} activeOpacity={0.7}>
                                        <Text style={styles.viewEditRoutineText}>Edit Routine</Text>
                                    </TouchableOpacity>
                                )}
                            </View>

                            {split?.exercises.length === 0 ? (
                                <View style={styles.addExerciseCard}>
                                    <Text style={styles.addExerciseTitle}>No exercises yet</Text>
                                    <Text style={styles.addExercisepara}>This routine has no exercises.</Text>
                                    {canEditSplit && (
                                        <TouchableOpacity
                                            activeOpacity={0.86}
                                            style={styles.emptyAddExerciseButton}
                                            onPress={() => setIsEditingView(true)}
                                        >
                                            <Ionicons name="add-circle-outline" size={18} color={colors.onAccent} />
                                            <Text style={styles.addExerciseButtonText}>Edit Routine</Text>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            ) : (
                                split?.exercises.map((exercise) => {
                                    const catalogEx = catalogQuery.data?.exercises.find((e: WorkoutCatalogExercise) => e.id === exercise.exerciseCatalogId);
                                    const isCardio = isCardioExercise(exercise);
                                    const hasWeight = !isCardio && exercise.sets.some((s) => (s.weight ?? 0) > 0);

                                    return (
                                        <View key={exercise.id} style={styles.viewExerciseBlock}>
                                            <TouchableOpacity
                                                style={styles.viewExerciseHeader}
                                                activeOpacity={0.8}
                                                onPress={() => openExerciseDescription(exercise.exerciseCatalogId)}
                                            >
                                                <View style={styles.viewExerciseAvatar}>
                                                    {catalogEx?.workoutGif ? (
                                                        <ExerciseDemoImage
                                                            exerciseId={catalogEx.id}
                                                            remoteUrl={catalogEx.workoutGif}
                                                            style={styles.viewExerciseAvatarImage}
                                                            contentFit="contain"
                                                        />
                                                    ) : (
                                                        <Ionicons name="barbell-outline" size={28} color="#007AFF" />
                                                    )}
                                                </View>
                                                <Text style={styles.viewExerciseTitle} numberOfLines={2}>
                                                    {exercise.title}
                                                </Text>
                                            </TouchableOpacity>

                                            <View style={styles.viewTableContainer}>
                                                <View style={styles.viewTableHeader}>
                                                    <Text style={[styles.viewThText, styles.viewColSet]}>SET</Text>
                                                    {isCardio ? (
                                                        <>
                                                            <Text style={[styles.viewThText, styles.viewColData]}>KM</Text>
                                                            <Text style={[styles.viewThText, styles.viewColData]}>MIN</Text>
                                                        </>
                                                    ) : hasWeight ? (
                                                        <>
                                                            <Text style={[styles.viewThText, styles.viewColData]}>KG</Text>
                                                            <Text style={[styles.viewThText, styles.viewColData]}>REPS</Text>
                                                        </>
                                                    ) : (
                                                        <Text style={[styles.viewThText, styles.viewColData]}>REPS</Text>
                                                    )}
                                                </View>

                                                {exercise.sets.map((set, setIdx) => {
                                                    const isAlt = setIdx % 2 === 1;
                                                    return (
                                                        <View
                                                            key={set.id ?? `${exercise.id}-${setIdx}`}
                                                            style={[styles.viewSetRow, isAlt && styles.viewSetRowAlt]}
                                                        >
                                                            <Text style={[styles.viewSetNumText, styles.viewColSet]}>
                                                                {setIdx + 1}
                                                            </Text>
                                                            {isCardio ? (
                                                                <>
                                                                    <Text style={[styles.viewSetValText, styles.viewColData]}>
                                                                        {set.distanceKm ? String(set.distanceKm) : "-"}
                                                                    </Text>
                                                                    <Text style={[styles.viewSetValText, styles.viewColData]}>
                                                                        {set.durationMinutes ? String(set.durationMinutes) : "-"}
                                                                    </Text>
                                                                </>
                                                            ) : hasWeight ? (
                                                                <>
                                                                    <Text style={[styles.viewSetValText, styles.viewColData]}>
                                                                        {set.weight ? String(set.weight) : "-"}
                                                                    </Text>
                                                                    <Text style={[styles.viewSetValText, styles.viewColData]}>
                                                                        {String(set.reps ?? 0)}
                                                                    </Text>
                                                                </>
                                                            ) : (
                                                                <Text style={[styles.viewSetValText, styles.viewColData]}>
                                                                    {String(set.reps ?? 0)}
                                                                </Text>
                                                            )}
                                                        </View>
                                                    );
                                                })}
                                            </View>
                                        </View>
                                    );
                                })
                            )}

                            <View style={styles.viewBottomActionWrap}>
                                <TouchableOpacity
                                    style={styles.viewStartRoutineBtn}
                                    onPress={() => void handleStartFromDetails()}
                                    activeOpacity={0.85}
                                    disabled={!split}
                                >
                                    <Text style={styles.viewStartRoutineText}>Start Routine</Text>
                                </TouchableOpacity>
                            </View>
                        </>
                    ) : (
                        <>
                            {!isReadOnly && split && (
                                <QuickLogBar
                                    routine={quickLogRoutine}
                                    catalog={quickLogCatalog}
                                    userId={userId}
                                    disabled={finishLocked}
                                    initialText={params.quickLogPrefill}
                                    onLog={handleQuickLog}
                                />
                            )}

                            {split?.exercises.length === 0 && (
                        <View style={styles.addExerciseCard}>
                            <Text style={styles.addExerciseTitle}>No exercises yet</Text>
                            <Text style={styles.addExercisepara}>
                                {isReadOnly
                                    ? "Add exercises from the catalog to build this split."
                                    : "Pick your first exercise from the catalog and start logging sets."}
                            </Text>
                            <TouchableOpacity
                                activeOpacity={0.86}
                                style={styles.emptyAddExerciseButton}
                                onPress={handleOpenAddExercise}
                                disabled={saving}
                            >
                                <Ionicons name="add-circle-outline" size={18} color={colors.onAccent} />
                                <Text style={styles.addExerciseButtonText}>Add Exercise</Text>
                            </TouchableOpacity>
                        </View>
                    )}

                    {split && split.exercises.length > 0 && (
                    <DraggableExerciseList
                        items={split.exercises}
                        // Hold any card to drag it; one exercise has nowhere to go.
                        enabled={canEditSplit && split.exercises.length > 1}
                        scrollRef={scrollRef}
                        scrollY={scrollY}
                        onDragStateChange={handleExerciseDragState}
                        onReorder={(orderedIds) => void handleReorderExercises(orderedIds)}
                        renderCompact={(exercise) => {
                            const catalogEx = catalogQuery.data?.exercises.find(
                                (item: WorkoutCatalogExercise) => item.id === exercise.exerciseCatalogId
                            );
                            return (
                            <View style={styles.compactRowShell}>
                                <View style={styles.compactRow}>
                                    {/* The same demo as the full card, so the
                                        exercise is recognisable mid-drag. */}
                                    <View style={styles.compactAvatar}>
                                        {catalogEx?.workoutGif ? (
                                            <ExerciseDemoImage
                                                exerciseId={catalogEx.id}
                                                remoteUrl={catalogEx.workoutGif}
                                                style={styles.compactAvatarImage}
                                                contentFit="contain"
                                            />
                                        ) : (
                                            <Ionicons name="barbell-outline" size={20} color={colors.text} />
                                        )}
                                    </View>
                                    <View style={styles.compactCopy}>
                                        <Text style={styles.compactTitle} numberOfLines={1}>
                                            {exercise.title}
                                        </Text>
                                        <Text style={styles.compactSubtitle} numberOfLines={1}>
                                            {reorderItems.find((item) => item.id === exercise.id)?.subtitle ?? ""}
                                        </Text>
                                    </View>
                                    <Ionicons name="reorder-three" size={24} color={colors.textMuted} />
                                </View>
                            </View>
                            );
                        }}
                        renderItem={(exercise) => {
                        const catalogEx = catalogQuery.data?.exercises.find((e: WorkoutCatalogExercise) => e.id === exercise.exerciseCatalogId);
                        const exerciseDrafts = getExerciseDrafts(exercise.id);

                        return (
                            <View style={styles.exerciseBlock}>
                                <View style={styles.exerciseHeader}>
                                    <View style={styles.exerciseAvatar}>
                                        {catalogEx?.workoutGif ? (
                                            <ExerciseDemoImage
                                                exerciseId={catalogEx.id}
                                                remoteUrl={catalogEx.workoutGif}
                                                style={styles.exerciseAvatarImage}
                                                contentFit="contain"
                                            />
                                        ) : (
                                            <Ionicons name="barbell-outline" size={28} color={colors.text} />
                                        )}
                                    </View>
                                    <View style={styles.exerciseTitleWrap}>
                                        <Text style={styles.exerciseTitle} numberOfLines={2}>
                                            {exercise.title}
                                        </Text>
                                    </View>
                                    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                                        <TouchableOpacity
                                            style={styles.exerciseMoreBtn}
                                            onPress={() => openExerciseDescription(exercise.exerciseCatalogId)}
                                        >
                                            <Ionicons name="information-circle-outline" size={20} color={colors.textTertiary} />
                                        </TouchableOpacity>
                                        {canEditSplit && (
                                            <TouchableOpacity
                                                style={styles.exerciseMoreBtn}
                                                onPress={() => {
                                                    setExerciseMenuTarget((current) =>
                                                        current?.id === exercise.id ? null : exercise
                                                    );
                                                }}
                                                disabled={mutatingExerciseId === exercise.id}
                                            >
                                                <Ionicons name="ellipsis-vertical" size={20} color={colors.textTertiary} />
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                </View>

                                {canEditSplit && exerciseMenuTarget?.id === exercise.id && (
                                    <View style={styles.exerciseContextMenu}>
                                        <TouchableOpacity
                                            activeOpacity={0.86}
                                            style={styles.contextMenuItem}
                                            onPress={() => handleReplaceExercise(exercise)}
                                        >
                                            <Ionicons name="swap-horizontal-outline" size={17} color="#007AFF" />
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

                                {!isReadOnly && (
                                    <>
                                        <TextInput
                                            style={styles.exerciseNotesInput}
                                            placeholder="Add notes here..."
                                            placeholderTextColor={colors.textMuted}
                                            value={exerciseNotes[exercise.id] ?? ""}
                                            onChangeText={(text) => {
                                                setExerciseNotes((prev) => ({ ...prev, [exercise.id]: text }));
                                            }}
                                        />

                                        <TouchableOpacity
                                            style={styles.exerciseRestTimerRow}
                                            onPress={openRestTimerModal}
                                            activeOpacity={0.78}
                                        >
                                            <Ionicons name="timer-outline" size={16} color="#007AFF" />
                                            <Text style={styles.exerciseRestTimerText}>
                                                {restDurationSeconds > 0
                                                    ? `Rest Timer: ${formatRestTimer(restDurationSeconds)}`
                                                    : "Rest Timer: OFF"}
                                            </Text>
                                        </TouchableOpacity>
                                    </>
                                )}

                                <View style={styles.tableHeaderRow}>
                                    <Text style={styles.thSet}>SET</Text>
                                    <Text style={styles.thPrevious}>PREVIOUS</Text>
                                    <View style={styles.thWeightWrap}>
                                        <Ionicons name="barbell" size={13} color={colors.textTertiary} />
                                        <Text style={styles.thInputHeader}>{isCardioExercise(exercise) ? "KM" : "KG"}</Text>
                                    </View>
                                    <Text style={styles.thReps}>{isCardioExercise(exercise) ? "MIN" : "REPS"}</Text>
                                    <View style={styles.thCheckWrap}>
                                        <Ionicons name="checkmark" size={16} color={colors.textTertiary} />
                                    </View>
                                </View>

                                {exercise.sets.map((set, index) => {
                                    const cardio = isCardioExercise(exercise);
                                    const draft = getSetEditDraft(
                                        set.id,
                                        isReadOnly
                                            ? getDefaultSetDraft(set)
                                            : { ...getDefaultSetDraft(set), reps: "0" }
                                    );

                                    const isSetCompleted = isReadOnly
                                        ? completedSetIds.has(set.id)
                                        : Boolean(checkedSets[set.id]);

                                    const previousStr = cardio
                                        ? `${draft.previousDistanceKm ?? String(set.distanceKm ?? 0)}km / ${draft.previousDurationMinutes ?? String(set.durationMinutes ?? 0)}m`
                                        : (draft.previousWeight && draft.previousReps && draft.previousWeight !== "0"
                                            ? `${draft.previousWeight}kg x ${draft.previousReps}`
                                            : (set.weight > 0 ? `${set.weight}kg x ${set.reps}` : "—"));

                                    return (
                                        <View key={set.id} style={[styles.setRow, isSetCompleted && styles.setRowCompleted]}>
                                            <TouchableOpacity
                                                style={[styles.setNumberBadge, isSetCompleted && styles.setCellCompleted]}
                                                onLongPress={() => confirmDeleteSet(set.id, set.setNumber)}
                                                accessibilityLabel={`Set ${set.setNumber}`}
                                            >
                                                <Text style={styles.setNumberText}>{set.setNumber}</Text>
                                            </TouchableOpacity>

                                            <Text style={styles.previousText} numberOfLines={1}>
                                                {previousStr}
                                            </Text>

                                            <View style={styles.inputCellWrap}>
                                                <TextInput
                                                    value={cardio ? draft.distanceKm ?? "0" : (draft.weight === "0" ? "" : draft.weight)}
                                                    placeholder={cardio ? "0" : (set.weight > 0 ? String(set.weight) : "0")}
                                                    placeholderTextColor={colors.textMuted}
                                                    onChangeText={(text) =>
                                                        handleUpdateSetField(set.id, cardio ? "distanceKm" : "weight", text)
                                                    }
                                                    onBlur={() =>
                                                        void handleCommitSetField(set, cardio ? "distanceKm" : "weight")
                                                    }
                                                    keyboardType="numeric"
                                                    selectTextOnFocus
                                                    editable={canEditSplit && !saving}
                                                    style={[styles.cellInputField, isSetCompleted && styles.setCellCompleted]}
                                                />
                                            </View>

                                            <View style={styles.inputCellWrap}>
                                                <TextInput
                                                    value={cardio ? draft.durationMinutes ?? "0" : (draft.reps === "0" ? "" : draft.reps)}
                                                    placeholder={cardio ? "0" : (set.reps > 0 ? String(set.reps) : "0")}
                                                    placeholderTextColor={colors.textMuted}
                                                    onChangeText={(text) =>
                                                        handleUpdateSetField(set.id, cardio ? "durationMinutes" : "reps", text)
                                                    }
                                                    onBlur={() =>
                                                        void handleCommitSetField(set, cardio ? "durationMinutes" : "reps")
                                                    }
                                                    keyboardType="numeric"
                                                    selectTextOnFocus
                                                    editable={canEditSplit && !saving}
                                                    style={[styles.cellInputField, isSetCompleted && styles.setCellCompleted]}
                                                />
                                            </View>

                                            <TouchableOpacity
                                                activeOpacity={0.82}
                                                style={[
                                                    styles.checkBtn,
                                                    isSetCompleted && styles.checkBtnCompleted,
                                                ]}
                                                onPress={() => toggleSetChecked(set)}
                                                disabled={isReadOnly || saving}
                                            >
                                                <Ionicons
                                                    name="checkmark"
                                                    size={18}
                                                    color={isSetCompleted ? colors.accent : colors.textMuted}
                                                />
                                            </TouchableOpacity>
                                        </View>
                                    );
                                })}

                                {canEditSplit && exerciseDrafts.map((draft, draftIndex) => {
                                    const cardio = isCardioExercise(exercise);
                                    const setNumber = exercise.sets.length + draftIndex + 1;
                                    const isSavingDraft = savingDraftKey === `${exercise.id}-${draftIndex}`;
                                    return (
                                        <View
                                            key={`${exercise.id}-draft-${draftIndex}`}
                                            style={styles.setRow}
                                        >
                                            <TouchableOpacity
                                                style={styles.setNumberBadge}
                                                onLongPress={() => handleDeleteDraftSet(exercise.id, draftIndex)}
                                                accessibilityLabel={`Draft set ${setNumber}`}
                                            >
                                                <Text style={styles.setNumberText}>{setNumber}</Text>
                                            </TouchableOpacity>

                                            <Text style={styles.previousText} numberOfLines={1}>
                                                —
                                            </Text>

                                            <View style={styles.inputCellWrap}>
                                                <TextInput
                                                    value={cardio ? draft.distanceKm ?? "0" : (draft.weight === "0" ? "" : draft.weight)}
                                                    placeholder="0"
                                                    placeholderTextColor={colors.textMuted}
                                                    onChangeText={(text) =>
                                                        handleUpdateDraftSet(exercise.id, draftIndex, cardio ? "distanceKm" : "weight", text)
                                                    }
                                                    keyboardType="numeric"
                                                    selectTextOnFocus
                                                    style={styles.cellInputField}
                                                />
                                            </View>

                                            <View style={styles.inputCellWrap}>
                                                <TextInput
                                                    value={cardio ? draft.durationMinutes ?? "0" : (draft.reps === "0" ? "" : draft.reps)}
                                                    placeholder="0"
                                                    placeholderTextColor={colors.textMuted}
                                                    onChangeText={(text) =>
                                                        handleUpdateDraftSet(exercise.id, draftIndex, cardio ? "durationMinutes" : "reps", text)
                                                    }
                                                    keyboardType="numeric"
                                                    selectTextOnFocus
                                                    style={styles.cellInputField}
                                                />
                                            </View>

                                            <TouchableOpacity
                                                activeOpacity={0.86}
                                                style={[
                                                    styles.checkBtn,
                                                    isSavingDraft && styles.checkBtnCompleted,
                                                ]}
                                                onPress={() => handleSaveDraftSet(exercise, draftIndex)}
                                                disabled={saving}
                                            >
                                                <Ionicons
                                                    name="checkmark"
                                                    size={18}
                                                    color={isSavingDraft ? colors.accent : colors.textMuted}
                                                />
                                            </TouchableOpacity>
                                        </View>
                                    );
                                })}

                                {canEditSplit && (
                                    <TouchableOpacity
                                        activeOpacity={0.86}
                                        style={styles.addSetBtn}
                                        onPress={() => handleAddSet(exercise)}
                                        disabled={saving}
                                    >
                                        <Text style={styles.addSetBtnText}>
                                            {isCardioExercise(exercise) ? "+ Add Interval" : "+ Add Set"}
                                        </Text>
                                    </TouchableOpacity>
                                )}
                            </View>
                        );
                        }}
                    />
                    )}

                    {!loading && !error && split && canEditSplit && (
                        <View style={styles.workoutFooterActions}>
                            <TouchableOpacity
                                activeOpacity={0.86}
                                style={styles.bigAddExerciseBtn}
                                onPress={handleOpenAddExercise}
                                disabled={saving}
                            >
                                <Ionicons name="add" size={20} color="#FFFFFF" />
                                <Text style={styles.bigAddExerciseBtnText}>Add Exercise</Text>
                            </TouchableOpacity>

                            {!isReadOnly && (
                                <View style={styles.dualFooterRow}>
                                    <TouchableOpacity
                                        style={styles.footerSecondaryBtn}
                                        onPress={() => {
                                            setToastMsg("Workout Settings");
                                        }}
                                    >
                                        <Text style={styles.footerSecondaryBtnText}>Settings</Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        style={styles.footerSecondaryBtn}
                                        onPress={() => setPendingDiscardSession(true)}
                                    >
                                        <Text style={styles.footerDiscardBtnText}>Discard Workout</Text>
                                    </TouchableOpacity>
                                </View>
                            )}
                        </View>
                    )}
                        </>
                    )}

                </AnimatedScrollView>
            )}

            <Modal
                visible={!isReadOnly && restTimerModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setRestTimerModalVisible(false)}
            >
                <View style={styles.restTimerModalBackdrop}>
                    <View style={styles.restTimerModalCard}>
                        <View style={styles.restTimerModalHeader}>
                            <View>
                                <Text style={styles.restTimerModalEyebrow}>Workout</Text>
                                <Text style={styles.restTimerModalTitle}>Rest Timer</Text>
                            </View>
                            <TouchableOpacity
                                activeOpacity={0.82}
                                accessibilityRole="button"
                                accessibilityLabel="Close rest timer"
                                style={styles.restTimerCloseButton}
                                onPress={() => setRestTimerModalVisible(false)}
                            >
                                <Ionicons name="close" size={19} color={colors.textSecondary} />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.restTimerInputRow}>
                            <View style={styles.restTimerInputBlock}>
                                <Text style={styles.restTimerInputLabel}>Min</Text>
                                <TextInput
                                    value={restMinutesInput}
                                    onChangeText={setRestMinutesInput}
                                    keyboardType="number-pad"
                                    selectTextOnFocus
                                    maxLength={2}
                                    style={styles.restTimerInput}
                                />
                            </View>
                            <Text style={styles.restTimerInputSeparator}>:</Text>
                            <View style={styles.restTimerInputBlock}>
                                <Text style={styles.restTimerInputLabel}>Sec</Text>
                                <TextInput
                                    value={restSecondsInput}
                                    onChangeText={setRestSecondsInput}
                                    keyboardType="number-pad"
                                    selectTextOnFocus
                                    maxLength={2}
                                    style={styles.restTimerInput}
                                />
                            </View>
                        </View>

                        <View style={styles.restTimerActions}>
                            <TouchableOpacity
                                activeOpacity={0.86}
                                style={styles.restTimerGhostButton}
                                onPress={handleClearRestTimer}
                            >
                                <Text style={styles.restTimerGhostText}>Clear</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                activeOpacity={0.86}
                                style={styles.restTimerGhostButton}
                                onPress={() => setRestTimerModalVisible(false)}
                            >
                                <Text style={styles.restTimerGhostText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                activeOpacity={0.86}
                                style={styles.restTimerSaveButton}
                                onPress={handleSaveRestTimer}
                            >
                                <Text style={styles.restTimerSaveText}>Set</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            <Modal
                visible={canEditSplit && !!pendingDeleteSet}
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
                        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                            <Text style={{ color: colors.text, fontSize: 16, fontWeight: "700" }}>Finish Workout</Text>
                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel="Close finish workout dialog"
                                onPress={() => setPendingEndSession(false)}
                                style={{ width: 34, height: 34, alignItems: "center", justifyContent: "center", borderRadius: 17, backgroundColor: colors.elevated }}
                            >
                                <Ionicons name="close" size={20} color={colors.textSecondary} />
                            </TouchableOpacity>
                        </View>
                        <Text style={{ color: colors.textSecondary, fontSize: 12, marginBottom: 18 }}>
                            Are you sure you want to finish?
                        </Text>
                        <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10 }}>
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

            <SequencedBottomSheetModal
                visible={Boolean(detailExercise)}
                onClose={closeExerciseDescription}
                sheetStyle={styles.detailSheet}
                backdropColor={colors.overlaySoft}
            >
                {(closeSheet) => detailExercise && (
                    <>
                        <View style={styles.detailHandle} />
                        <View style={styles.detailHeaderRow}>
                            <View style={styles.detailHeaderCopy}>
                                <Text style={styles.detailTitle}>{detailExercise.name}</Text>
                                <Text style={styles.detailSubtitle}>
                                    {getPrimaryTarget(detailExercise)}
                                </Text>
                            </View>
                            <TouchableOpacity
                                activeOpacity={0.82}
                                style={styles.detailCloseButton}
                                onPress={closeSheet}
                            >
                                <Ionicons name="close" size={20} color={colors.text} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView
                            style={styles.detailScroll}
                            contentContainerStyle={styles.detailScrollContent}
                            showsVerticalScrollIndicator={false}
                        >
                            <View style={styles.demoContainer}>
                                {demoSource && (demoState === "loading" || demoState === "success") ? (
                                    <ExpoImage
                                        source={demoSource}
                                        style={styles.demoImage}
                                        contentFit="contain"
                                        cachePolicy="none"
                                        autoplay
                                        accessible
                                        accessibilityLabel={`${detailExercise.name} exercise demonstration`}
                                        onLoad={() => setDemoState("success")}
                                        onError={(event) => {
                                            setDemoSource(null);
                                            setDemoState(getExerciseDemoErrorState(event.error));
                                        }}
                                    />
                                ) : null}

                                {demoState === "loading" ? (
                                    <View style={styles.demoStatusOverlay}>
                                        <ActivityIndicator color={colors.accent} />
                                        <Text style={styles.demoStatusText}>Loading demonstration...</Text>
                                    </View>
                                ) : null}

                                {demoState === "unavailable" || demoState === "error" ? (
                                    <View style={styles.demoStatusOverlay}>
                                        <Ionicons
                                            name="image-outline"
                                            size={26}
                                            color={colors.textTertiary}
                                        />
                                        <Text style={styles.demoStatusText}>
                                            {getExerciseDemoMessage(demoState)}
                                        </Text>
                                    </View>
                                ) : null}

                                <Image source={logo} style={styles.demoLogoOverlay} />
                            </View>

                            {detailInstruction && detailInstruction.overview ? (
                                <Text style={styles.detailOverview}>{detailInstruction.overview}</Text>
                            ) : null}

                            {detailInstruction ? (
                                detailInstruction.steps.length > 0 ? (
                                    <>
                                        <Text style={styles.detailSectionTitle}>Steps</Text>
                                        {detailInstruction.steps.map((step, index) => (
                                            <View key={`${step}-${index}`} style={styles.stepRow}>
                                                <View style={styles.stepNumber}>
                                                    <Text style={styles.stepNumberText}>{index + 1}</Text>
                                                </View>
                                                <Text style={styles.stepText}>{step}</Text>
                                            </View>
                                        ))}
                                    </>
                                ) : (
                                    <Text style={styles.detailEmptyText}>No steps saved yet.</Text>
                                )
                            ) : null}

                            <Text style={styles.detailSectionTitle}>Muscles Trained</Text>
                            {detailTargets.length === 0 ? (
                                <Text style={styles.detailEmptyText}>No muscle targets saved yet.</Text>
                            ) : (
                                detailTargets.map((target) => {
                                    const parentLabel = target.muscleGroup.parentSlug
                                        ? formatSlug(target.muscleGroup.parentSlug)
                                        : "Primary group";
                                    return (
                                        <View key={target.id} style={styles.targetRow}>
                                            <View style={styles.targetCopy}>
                                                <Text style={styles.targetName}>{target.muscleGroup.name}</Text>
                                                <Text style={styles.targetParent}>{parentLabel}</Text>
                                            </View>
                                            <View style={styles.targetPercentPill}>
                                                <Text style={styles.targetPercentText}>{target.percentage}%</Text>
                                            </View>
                                        </View>
                                    );
                                })
                            )}
                        </ScrollView>
                    </>
                )}
            </SequencedBottomSheetModal>

        </SafeAreaView>
        </GestureHandlerRootView>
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
        paddingVertical: 10,
        backgroundColor: colors.background,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    minimizeBtn: {
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: 4,
    },
    headerTimerText: {
        color: "#007AFF",
        fontFamily: fonts.heading,
        fontSize: 17,
        fontWeight: "700",
        marginLeft: 8,
    },
    stopwatchBtn: {
        padding: 4,
        alignItems: "center",
        justifyContent: "center",
    },
    headerIconBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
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
    headerRightActions: {
        flexDirection: "row",
        alignItems: "center",
        gap: 16,
    },
    viewHeaderBackBtn: {
        width: 36,
        height: 36,
        alignItems: "center",
        justifyContent: "center",
    },
    viewHeaderTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
        fontWeight: "700",
        textAlign: "center",
        flex: 1,
    },
    viewHeaderRightActions: {
        flexDirection: "row",
        alignItems: "center",
        gap: 16,
    },
    viewHeaderIconBtn: {
        padding: 4,
        alignItems: "center",
        justifyContent: "center",
    },
    viewDoneBtn: {
        backgroundColor: "#007AFF",
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderRadius: 8,
        alignItems: "center",
        justifyContent: "center",
    },
    viewDoneBtnText: {
        color: "#FFFFFF",
        fontFamily: fonts.labelStrong,
        fontSize: 14,
        fontWeight: "600",
    },
    finishBtn: {
        backgroundColor: "#007AFF",
        paddingHorizontal: 16,
        paddingVertical: 7,
        borderRadius: 8,
        alignItems: "center",
        justifyContent: "center",
    },
    finishBtnText: {
        color: "#FFFFFF",
        fontFamily: fonts.labelStrong,
        fontSize: 14,
        fontWeight: "700",
    },
    restTimerModalBackdrop: {
        flex: 1,
        justifyContent: "center",
        padding: 20,
        backgroundColor: colors.overlay,
    },
    restTimerModalCard: {
        borderRadius: radii.large,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        padding: spacing.lg,
    },
    restTimerModalHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: spacing.md,
        marginBottom: spacing.lg,
    },
    restTimerModalEyebrow: {
        ...type.label,
        color: colors.textTertiary,
        fontSize: 10,
        marginBottom: 3,
    },
    restTimerModalTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 19,
    },
    restTimerCloseButton: {
        width: 38,
        height: 38,
        borderRadius: 13,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.elevated,
        borderWidth: 1,
        borderColor: colors.border,
    },
    restTimerInputRow: {
        flexDirection: "row",
        alignItems: "flex-end",
        gap: spacing.md,
        marginBottom: spacing.lg,
    },
    restTimerInputBlock: {
        flex: 1,
    },
    restTimerInputLabel: {
        ...type.label,
        color: colors.textTertiary,
        fontSize: 10,
        marginBottom: 6,
    },
    restTimerInput: {
        minHeight: 54,
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.elevated,
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 22,
        textAlign: "center",
        paddingHorizontal: spacing.md,
    },
    restTimerInputSeparator: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 26,
        lineHeight: 54,
    },
    restTimerActions: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "flex-end",
        gap: spacing.sm,
    },
    restTimerGhostButton: {
        minHeight: 40,
        borderRadius: radii.button,
        paddingHorizontal: spacing.md,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.elevated,
        borderWidth: 1,
        borderColor: colors.border,
    },
    restTimerGhostText: {
        color: colors.text,
        fontFamily: fonts.button,
        fontSize: 13,
    },
    restTimerSaveButton: {
        minHeight: 40,
        borderRadius: radii.button,
        paddingHorizontal: spacing.lg,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accent,
    },
    restTimerSaveText: {
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 13,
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
    scroll: {
        flex: 1,
    },
    scrollContent: {
        paddingHorizontal: 16,
        paddingTop: 8,
        paddingBottom: 120,
    },
    viewSubheaderRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 8,
        marginBottom: 16,
    },
    viewSubheaderTitle: {
        color: colors.textSecondary,
        fontFamily: fonts.bodyStrong,
        fontSize: 15,
        fontWeight: "600",
    },
    viewEditRoutineText: {
        color: "#007AFF",
        fontFamily: fonts.bodyStrong,
        fontSize: 15,
        fontWeight: "600",
    },
    viewExerciseBlock: {
        marginBottom: 24,
    },
    viewExerciseHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginBottom: 12,
    },
    viewExerciseAvatar: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: "#FFFFFF",
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
    },
    // Slightly larger than the 56px circle: zooms the figure in and lets the
    // circle trim the GIF's empty white margins.
    viewExerciseAvatarImage: {
        width: 64,
        height: 64,
    },
    viewExerciseTitle: {
        color: "#007AFF",
        fontFamily: fonts.heading,
        fontSize: 16,
        fontWeight: "700",
        flex: 1,
    },
    viewTableContainer: {
        width: "100%",
    },
    viewTableHeader: {
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: 6,
        paddingHorizontal: 8,
        marginBottom: 2,
    },
    viewThText: {
        color: colors.textTertiary,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        fontWeight: "700",
        letterSpacing: 0.5,
    },
    viewColSet: {
        width: 60,
        textAlign: "left",
        paddingLeft: 4,
    },
    viewColData: {
        width: 90,
        textAlign: "center",
    },
    viewSetRow: {
        flexDirection: "row",
        alignItems: "center",
        height: 42,
        paddingHorizontal: 8,
        borderRadius: 6,
    },
    viewSetRowAlt: {
        backgroundColor: colors.elevated,
    },
    viewSetNumText: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 15,
        fontWeight: "700",
    },
    viewSetValText: {
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 15,
        fontWeight: "600",
    },
    viewBottomActionWrap: {
        marginTop: 18,
        marginBottom: 40,
    },
    viewStartRoutineBtn: {
        backgroundColor: "#007AFF",
        borderRadius: 26,
        height: 52,
        alignItems: "center",
        justifyContent: "center",
    },
    viewStartRoutineText: {
        color: "#FFFFFF",
        fontFamily: fonts.button,
        fontSize: 16,
        fontWeight: "700",
    },
    exerciseBlock: {
        paddingTop: 12,
        marginBottom: 24,
    },
    compactRowShell: {
        height: COMPACT_ROW_HEIGHT,
        paddingVertical: 4,
    },
    compactRow: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: 12,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
    },
    // A smaller copy of the card's own avatar, to fit the folded row.
    compactAvatar: {
        width: 46,
        height: 46,
        borderRadius: 23,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
    },
    compactAvatarImage: {
        width: 52,
        height: 52,
    },
    compactCopy: {
        flex: 1,
        gap: 2,
    },
    compactTitle: {
        fontFamily: fonts.labelStrong,
        fontSize: 15,
        color: colors.text,
    },
    compactSubtitle: {
        fontFamily: fonts.body,
        fontSize: 12,
        color: colors.textMuted,
    },
    exerciseHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginBottom: 8,
    },
    exerciseAvatar: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
    },
    exerciseAvatarImage: {
        width: 64,
        height: 64,
    },
    exerciseTitleWrap: {
        flex: 1,
    },
    exerciseTitle: {
        color: "#007AFF",
        fontSize: 16,
        fontWeight: "700",
    },
    exerciseMoreBtn: {
        width: 32,
        height: 32,
        alignItems: "center",
        justifyContent: "center",
    },
    exerciseNotesInput: {
        color: colors.textMuted,
        fontSize: 13,
        paddingVertical: 4,
        marginBottom: 6,
    },
    exerciseRestTimerRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        marginBottom: 14,
    },
    exerciseRestTimerText: {
        color: "#007AFF",
        fontSize: 13,
        fontWeight: "600",
    },
    tableHeaderRow: {
        flexDirection: "row",
        alignItems: "center",
        marginBottom: 8,
        paddingHorizontal: 2,
    },
    thSet: {
        width: 36,
        color: colors.textTertiary,
        fontSize: 11,
        fontWeight: "700",
        textAlign: "center",
    },
    thPrevious: {
        flex: 1,
        color: colors.textTertiary,
        fontSize: 11,
        fontWeight: "700",
        paddingLeft: 10,
    },
    thWeightWrap: {
        width: 76,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 4,
    },
    thInputHeader: {
        color: colors.textTertiary,
        fontSize: 11,
        fontWeight: "700",
    },
    thReps: {
        width: 76,
        color: colors.textTertiary,
        fontSize: 11,
        fontWeight: "700",
        textAlign: "center",
    },
    thCheckWrap: {
        width: 36,
        alignItems: "center",
        justifyContent: "center",
    },
    // Padded and rounded on every row, so ticking a set only changes colour
    // instead of nudging the row.
    setRow: {
        flexDirection: "row",
        alignItems: "center",
        marginVertical: 1,
        paddingVertical: 3,
        paddingHorizontal: 4,
        borderRadius: 8,
    },
    // A ticked set reads as one even band of brand blue: the row carries the
    // tint, and the cells inside drop their own fill and border onto it.
    // Theme tokens, so it reads in light and dark alike.
    setRowCompleted: {
        backgroundColor: colors.accentStrong,
    },
    setCellCompleted: {
        backgroundColor: "transparent",
        borderColor: "transparent",
    },
    setNumberBadge: {
        width: 36,
        height: 34,
        borderRadius: 6,
        backgroundColor: colors.surfaceMuted,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: "center",
        justifyContent: "center",
    },
    setNumberText: {
        color: colors.text,
        fontSize: 14,
        fontWeight: "700",
    },
    previousText: {
        flex: 1,
        color: colors.textMuted,
        fontSize: 13,
        paddingLeft: 10,
    },
    inputCellWrap: {
        width: 76,
        paddingHorizontal: 3,
    },
    cellInputField: {
        height: 34,
        backgroundColor: colors.surface,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: colors.border,
        color: colors.text,
        fontSize: 14,
        fontWeight: "600",
        textAlign: "center",
        paddingVertical: 0,
    },
    checkBtn: {
        width: 36,
        height: 34,
        borderRadius: 6,
        backgroundColor: colors.surfaceMuted,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: "center",
        justifyContent: "center",
    },
    checkBtnCompleted: {
        backgroundColor: "transparent",
        borderColor: "transparent",
    },
    addSetBtn: {
        marginTop: 10,
        backgroundColor: colors.surfaceMuted,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 8,
        paddingVertical: 10,
        alignItems: "center",
        justifyContent: "center",
    },
    addSetBtnText: {
        color: colors.text,
        fontSize: 13,
        fontWeight: "700",
    },
    workoutFooterActions: {
        marginTop: 16,
        gap: 12,
    },
    bigAddExerciseBtn: {
        backgroundColor: "#007AFF",
        borderRadius: 10,
        paddingVertical: 14,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
    },
    bigAddExerciseBtnText: {
        color: "#FFFFFF",
        fontSize: 15,
        fontWeight: "700",
    },
    dualFooterRow: {
        flexDirection: "row",
        gap: 12,
    },
    footerSecondaryBtn: {
        flex: 1,
        backgroundColor: colors.surfaceMuted,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 10,
        paddingVertical: 14,
        alignItems: "center",
        justifyContent: "center",
    },
    footerSecondaryBtnText: {
        color: colors.text,
        fontSize: 14,
        fontWeight: "600",
    },
    footerDiscardBtnText: {
        color: "#FF3B30",
        fontSize: 14,
        fontWeight: "600",
    },
    addExerciseCard: {
        width: "100%",
        alignSelf: "stretch",
        marginTop: 16,
        marginBottom: 20,
        backgroundColor: colors.card,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 20,
        gap: 10,
        alignItems: "center",
    },
    addExerciseTitle: {
        color: colors.text,
        fontSize: 17,
        fontWeight: "700",
    },
    addExercisepara: {
        color: colors.textTertiary,
        fontSize: 13,
        textAlign: "center",
    },
    emptyAddExerciseButton: {
        marginTop: 8,
        backgroundColor: "#007AFF",
        borderRadius: 8,
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "row",
        gap: 6,
        paddingHorizontal: 20,
        paddingVertical: 10,
    },
    addExerciseButtonText: {
        color: "#FFFFFF",
        fontSize: 14,
        fontWeight: "700",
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
    errorState: {
        alignItems: "center",
        gap: 12,
        marginTop: 24,
        paddingHorizontal: 16,
    },
    errorText: {
        color: colors.danger,
        fontSize: 12,
        marginHorizontal: 16,
        marginTop: 10,
        textAlign: "center",
    },
    errorRetryButton: {
        backgroundColor: colors.accent,
        borderRadius: radii.button,
        alignItems: "center",
        justifyContent: "center",
        minWidth: 132,
        paddingHorizontal: 20,
        paddingVertical: 12,
    },
    detailSheet: {
        width: "100%",
        maxHeight: "82%",
        backgroundColor: colors.card,
        borderTopLeftRadius: radii.large,
        borderTopRightRadius: radii.large,
        borderWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: 18,
        paddingTop: 10,
        paddingBottom: 18,
    },
    detailHandle: {
        width: 44,
        height: 4,
        borderRadius: 999,
        backgroundColor: colors.borderStrong,
        alignSelf: "center",
        marginBottom: 14,
    },
    detailHeaderRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginBottom: 14,
    },
    detailHeaderCopy: {
        flex: 1,
    },
    detailTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 20,
    },
    detailSubtitle: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 13,
        marginTop: 3,
    },
    detailCloseButton: {
        width: 38,
        height: 38,
        borderRadius: 10,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.elevated,
    },
    detailScroll: {
        maxHeight: "100%",
        width: "100%",
    },
    detailScrollContent: {
        paddingBottom: 12,
        width: "100%",
    },
    demoContainer: {
        width: "100%",
        height: 220,
        overflow: "hidden",
        // Softer than a card: the demo reads as media, not a panel.
        borderRadius: 24,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: "#ffffff",
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 16,
    },
    demoImage: {
        width: "100%",
        height: "100%",
    },
    demoLogoOverlay: {
        position: "absolute",
        bottom: 8,
        right: 8,
        width: 38,
        height: 38,
        opacity: 0.9,
    },
    demoStatusOverlay: {
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        paddingHorizontal: 24,
        backgroundColor: colors.surface,
    },
    demoStatusText: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 13,
        lineHeight: 18,
        textAlign: "center",
    },
    detailOverview: {
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 14,
        lineHeight: 21,
        marginBottom: 16,
    },
    detailSectionTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 16,
        marginBottom: 10,
        marginTop: 4,
    },
    stepRow: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 10,
        marginBottom: 10,
    },
    stepNumber: {
        width: 24,
        height: 24,
        borderRadius: 8,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accent,
    },
    stepNumberText: {
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 12,
    },
    stepText: {
        flex: 1,
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 14,
        lineHeight: 21,
    },
    targetRow: {
        minHeight: 52,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.elevated,
        paddingHorizontal: 12,
        paddingVertical: 10,
        flexDirection: "row",
        alignItems: "center",
        marginBottom: 8,
    },
    targetCopy: {
        flex: 1,
    },
    targetName: {
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 14,
    },
    targetParent: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 12,
        marginTop: 3,
    },
    targetPercentPill: {
        minWidth: 54,
        minHeight: 30,
        borderRadius: 10,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
    },
    targetPercentText: {
        color: colors.accent,
        fontFamily: fonts.button,
        fontSize: 13,
    },
    detailEmptyText: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 13,
    },
}));
