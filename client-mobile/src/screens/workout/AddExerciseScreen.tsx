import React, { useCallback, useEffect, useMemo, useState } from "react";
import TutorialLayer from "../../components/tutorial/TutorialLayer";
import TutorialTarget from "../../components/tutorial/TutorialTarget";
import { completeTutorialTarget } from "../../store/tutorialStore";
import {
    ActivityIndicator,
    FlatList,
    Image,
    ScrollView,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Image as ExpoImage, type ImageSource } from "expo-image";

import ExerciseDemoImage from "../../components/workout/ExerciseDemoImage";
import { cacheExerciseMedia } from "../../services/workout/exerciseMediaCache";
import { useNavigation, useRoute } from "@react-navigation/native";

import TopToast from "../../components/TopToast";
import SequencedBottomSheetModal from "../../components/ui/SequencedBottomSheetModal";
import { SPLIT_TITLE_MIN_LENGTH, WorkoutCatalogExercise, WorkoutExercise, WorkoutSplit } from "../../api/workout";
import {
    useCreateWorkoutExerciseMutation,
    useCreateWorkoutSplitMutation,
    useUpdateWorkoutExerciseMutation,
} from "../../hooks/mutations/useWorkoutMutation";
import { useActiveWorkoutDraftStore } from "../../store/activeWorkoutDraftStore";
import { useDebounce } from "../../hooks/useDebounce";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import {
    useWorkoutCatalogQuery,
    useWorkoutSplitQuery,
} from "../../hooks/queries/useWorkoutQuery";
import { useAuthStore } from "../../store/authStore";
import { createThemedStyles, colors, fonts, radii } from "../../styling/theme";

// The catalog endpoint returns every exercise at once, so we render it in
// windows of this size and grow as the user scrolls (client-side infinite
// scroll) instead of mounting the whole list up front.
const PAGE_SIZE = 10;

const logo = require("../../../assets/logo.png");

// "New Routine" arrives with no split: the routine is named here and only
// created once exercises are added, so backing out leaves nothing behind.
type RouteParams = {
    splitId?: string;
    splitTitle?: string;
    newRoutine?: boolean;
    replaceExerciseId?: string;
    replaceExerciseTitle?: string;
    replaceOrderIndex?: number;
};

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

function getExerciseMeta(exercise: WorkoutCatalogExercise) {
    const target = getPrimaryTarget(exercise);
    return exercise.equipment ? `${target} - ${exercise.equipment}` : target;
}

function getExerciseInstruction(exercise: WorkoutCatalogExercise): ExerciseInstruction {
    const instructions = Array.isArray(exercise.instructions)
        ? exercise.instructions.map((step) => step.trim()).filter(Boolean)
        : [];

    return {
        overview: exercise.description?.trim() ?? "",
        steps: instructions,
    };
}

function formatSlug(slug: string | null) {
    if (!slug) {
        return "";
    }

    return slug
        .split("-")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ");
}

function getSetEditDraft(set: WorkoutExercise["sets"][number]) {
    return {
        previousReps: String(set.reps),
        previousWeight: String(set.weight),
        previousDistanceKm: String(set.distanceKm),
        previousDurationMinutes: String(set.durationMinutes),
        reps: String(set.reps),
        weight: String(set.weight),
        distanceKm: String(set.distanceKm),
        durationMinutes: String(set.durationMinutes),
    };
}

function createTempExercise(
    exercise: WorkoutCatalogExercise,
    orderIndex: number
): WorkoutExercise {
    return {
        id: `temp-exercise-${exercise.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        exerciseCatalogId: exercise.id,
        trackingType: exercise.trackingType,
        title: exercise.name,
        targetMuscle: getPrimaryTarget(exercise),
        orderIndex,
        sets: [],
    };
}

export default function AddExerciseScreen() {
    const navigation = useNavigation<any>();
    const route = useRoute<any>();
    const params = route.params as RouteParams;
    const token = useAuthStore((state) => state.accessToken);
    const userId = useAuthStore((state) => state.user?.id);
    const catalogQuery = useWorkoutCatalogQuery();
    const splitQuery = useWorkoutSplitQuery(params.splitId);
    const createExerciseMutation = useCreateWorkoutExerciseMutation();
    const updateExerciseMutation = useUpdateWorkoutExerciseMutation();
    const createSplitMutation = useCreateWorkoutSplitMutation();
    const isNewRoutine = Boolean(params.newRoutine && !params.splitId);
    const [routineTitle, setRoutineTitle] = useState("");
    const [createdSplit, setCreatedSplit] = useState<WorkoutSplit | null>(null);
    const activeDraft = useActiveWorkoutDraftStore((state) => state.draft);
    const updateWorkoutDraft = useActiveWorkoutDraftStore((state) => state.updateWorkoutDraft);
    const [search, setSearch] = useState("");
    const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [isAdding, setIsAdding] = useState(false);
    const [detailExercise, setDetailExercise] = useState<WorkoutCatalogExercise | null>(null);
    const [demoState, setDemoState] = useState<ExerciseDemoState>("idle");
    const [demoSource, setDemoSource] = useState<ImageSource | null>(null);
    const openExerciseDescription = useCallback((exercise: WorkoutCatalogExercise) => {
        if (exercise.workoutGif) {
            // Remote first so an online view does not wait on a disk lookup,
            // then the cached file if there is one -- which is what plays when
            // the phone has no connection at all.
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
    }, []);

    const cancelExerciseDemo = useCallback(() => {
        setDemoSource(null);
        setDemoState("idle");
    }, []);

    const closeExerciseDescription = useCallback(() => {
        cancelExerciseDemo();
        setDetailExercise(null);
    }, [cancelExerciseDemo]);

    useRefreshOnFocus(catalogQuery, Boolean(token));
    useRefreshOnFocus(splitQuery, Boolean(token && params.splitId));

    const catalogExercises = catalogQuery.data?.exercises ?? [];
    // The split behind "start empty workout" is a scratch plan the split list
    // never hands back, so a fetch for it can come home with nothing while the
    // workout it belongs to is still running. The draft has held that split
    // since the workout started; without falling back to it, "Add" had nothing
    // to add to and did nothing at all -- silently, with the catalog still on
    // screen and the exercises still selected.
    const draftSplit = activeDraft && activeDraft.userId === userId && activeDraft.splitId === params.splitId
        ? activeDraft.split
        : null;
    const split = splitQuery.data?.split ?? draftSplit ?? createdSplit;
    const isReplaceMode = Boolean(params.replaceExerciseId);
    const exerciseBeingReplaced = useMemo(() => {
        if (!params.replaceExerciseId) {
            return null;
        }

        return split?.exercises.find((exercise) => exercise.id === params.replaceExerciseId) ?? null;
    }, [params.replaceExerciseId, split?.exercises]);
    const existingCatalogIds = useMemo(() => {
        return new Set(
            (split?.exercises ?? [])
                .filter((exercise) => exercise.id !== params.replaceExerciseId)
                .map((exercise) => exercise.exerciseCatalogId)
                .filter((id): id is string => Boolean(id))
        );
    }, [params.replaceExerciseId, split?.exercises]);

    // Input stays instant; the catalog filter runs off a debounced value so
    // typing doesn't re-filter the whole catalog on every keystroke.
    const debouncedSearch = useDebounce(search, 600);
    const filteredExercises = useMemo(() => {
        const query = debouncedSearch.trim().toLowerCase();
        if (!query) {
            return catalogExercises;
        }

        return catalogExercises.filter((exercise) => {
            const haystack = `${exercise.name} ${exercise.equipment} ${getPrimaryTarget(exercise)}`.toLowerCase();
            return haystack.includes(query);
        });
    }, [catalogExercises, debouncedSearch]);

    // How many filtered rows are currently rendered. Grows on scroll.
    const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

    // Reset the window to the top whenever the filtered results change
    // (e.g. a new search) so the user doesn't keep a deep scroll offset.
    useEffect(() => {
        setVisibleCount(PAGE_SIZE);
    }, [debouncedSearch]);

    const visibleExercises = useMemo(
        () => filteredExercises.slice(0, visibleCount),
        [filteredExercises, visibleCount]
    );
    const hasMoreExercises = visibleCount < filteredExercises.length;

    const handleLoadMore = useCallback(() => {
        setVisibleCount((current) =>
            current < filteredExercises.length
                ? Math.min(current + PAGE_SIZE, filteredExercises.length)
                : current
        );
    }, [filteredExercises.length]);

    const selectedExercises = catalogExercises.filter((exercise) => selectedIds[exercise.id]);
    const loading = catalogQuery.isLoading || (splitQuery.isLoading && !split);
    const selectedCount = selectedExercises.length;
    const detailInstruction = detailExercise ? getExerciseInstruction(detailExercise) : null;
    const detailTargets = detailExercise
        ? [...detailExercise.targets].sort((left, right) => right.percentage - left.percentage)
        : [];

    const toggleExercise = (exercise: WorkoutCatalogExercise) => {
        if (existingCatalogIds.has(exercise.id) || isAdding) {
            return;
        }

        setSelectedIds((current) => {
            if (isReplaceMode) {
                return current[exercise.id] ? {} : { [exercise.id]: true };
            }

            const next = { ...current };
            if (next[exercise.id]) {
                delete next[exercise.id];
            } else {
                next[exercise.id] = true;
            }
            return next;
        });
    };

    const handleAddSelected = async () => {
        if (selectedExercises.length === 0 || isAdding) {
            return;
        }

        if (split) {
            await addSelectedToSplit(split);
            return;
        }

        // Say so rather than doing nothing: a tap that produces no exercise and
        // no reason reads as a broken button.
        if (!isNewRoutine) {
            setToastMsg("Could not load this split. Go back and open it again.");
            return;
        }

        // The server rejects a one-letter name, and a rejected create costs the
        // user the routine the next time the plans refresh.
        if (routineTitle.trim().length === 1) {
            setToastMsg(`Routine name needs at least ${SPLIT_TITLE_MIN_LENGTH} characters`);
            return;
        }

        try {
            setIsAdding(true);
            const response = await createSplitMutation.mutateAsync({
                title: routineTitle.trim() || "New Routine",
                description: "",
            });
            if (!response.success || !response.split) {
                throw new Error(response.message || "Failed to create routine");
            }
            // Kept so a retry after a failed exercise adds to this routine
            // instead of creating a second one.
            setCreatedSplit(response.split);
            await addSelectedToSplit(response.split);
        } catch (error) {
            console.error("Failed to create routine:", error);
            setToastMsg(error instanceof Error ? error.message : "Failed to create routine");
        } finally {
            setIsAdding(false);
        }
    };

    const addSelectedToSplit = async (split: WorkoutSplit) => {
        try {
            setIsAdding(true);
            if (isReplaceMode && params.replaceExerciseId) {
                const replacement = selectedExercises[0];
                if (!replacement) {
                    return;
                }

                const response = await updateExerciseMutation.mutateAsync({
                    splitId: split.id,
                    exerciseId: params.replaceExerciseId,
                    exerciseCatalogId: replacement.id,
                    title: replacement.name,
                    targetMuscle: getPrimaryTarget(replacement),
                    orderIndex: exerciseBeingReplaced?.orderIndex ?? params.replaceOrderIndex ?? 0,
                });

                if (!response.success || !response.exercise) {
                    throw new Error(response.message || "Failed to replace exercise");
                }

                await updateWorkoutDraft((draft) => {
                    if (draft.splitId !== split.id) {
                        return null;
                    }

                    const currentSplit = draft.split ?? split;
                    const splitTitle = currentSplit.title || split.title;

                    return {
                        splitId: currentSplit.id,
                        splitTitle,
                        split: {
                            ...currentSplit,
                            exercises: currentSplit.exercises.map((item) =>
                                item.id === response.exercise!.id ? response.exercise! : item
                            ),
                        },
                        routeParams: {
                            splitId: currentSplit.id,
                            splitTitle,
                            mode: "active" as const,
                        },
                    };
                }, { persistImmediately: true });

                navigation.goBack();
                return;
            }

            const optimisticExercises = selectedExercises.map((exercise, index) => ({
                catalogExercise: exercise,
                tempExercise: createTempExercise(exercise, split.exercises.length + index),
            }));

            await updateWorkoutDraft((draft) => {
                if (draft.splitId !== split.id) {
                    return null;
                }

                const currentSplit = draft.split ?? split;
                const splitTitle = currentSplit.title || split.title;
                const optimisticIds = new Set(
                    optimisticExercises.map((item) => item.tempExercise.id)
                );

                return {
                    splitId: currentSplit.id,
                    splitTitle,
                    split: {
                        ...currentSplit,
                        exercises: [
                            ...currentSplit.exercises.filter((item) => !optimisticIds.has(item.id)),
                            ...optimisticExercises.map((item) => item.tempExercise),
                        ],
                    },
                    routeParams: {
                        splitId: currentSplit.id,
                        splitTitle,
                        mode: "active" as const,
                    },
                };
            }, { persistImmediately: true });

            const results = await Promise.allSettled(
                optimisticExercises.map(async ({ catalogExercise, tempExercise }) => {
                    const response = await createExerciseMutation.mutateAsync({
                        splitId: split.id,
                        exerciseCatalogId: catalogExercise.id,
                        title: catalogExercise.name,
                        targetMuscle: getPrimaryTarget(catalogExercise),
                        orderIndex: tempExercise.orderIndex,
                    });

                    if (!response.success || !response.exercise) {
                        throw new Error(response.message || `Failed to add ${catalogExercise.name}`);
                    }

                    return {
                        catalogExercise,
                        tempExercise,
                        exercise: response.exercise,
                    };
                })
            );

            const successes = results.flatMap((result) =>
                result.status === "fulfilled" ? [result.value] : []
            );
            const failures = results.flatMap((result, index) =>
                result.status === "rejected"
                    ? [{
                        catalogExercise: optimisticExercises[index]!.catalogExercise,
                        tempExercise: optimisticExercises[index]!.tempExercise,
                        error: result.reason,
                    }]
                    : []
            );

            await updateWorkoutDraft((draft) => {
                if (draft.splitId !== split.id) {
                    return null;
                }

                const currentSplit = draft.split ?? split;
                const splitTitle = currentSplit.title || split.title;
                const successByTempId = new Map(
                    successes.map((item) => [item.tempExercise.id, item.exercise])
                );
                const failedTempIds = new Set(
                    failures.map((item) => item.tempExercise.id)
                );
                const nextSetEditDrafts = { ...draft.setEditDrafts };

                successes.forEach((item) => {
                    item.exercise.sets.forEach((set) => {
                        nextSetEditDrafts[set.id] = getSetEditDraft(set);
                    });
                });

                const nextExercises = currentSplit.exercises
                    .map((item) => successByTempId.get(item.id) ?? item)
                    .filter((item) => !failedTempIds.has(item.id));
                const presentExerciseIds = new Set(nextExercises.map((item) => item.id));

                successes.forEach((item) => {
                    if (!presentExerciseIds.has(item.exercise.id)) {
                        nextExercises.push(item.exercise);
                    }
                });

                return {
                    splitId: currentSplit.id,
                    splitTitle,
                    split: {
                        ...currentSplit,
                        exercises: nextExercises,
                    },
                    setEditDrafts: nextSetEditDrafts,
                    routeParams: {
                        splitId: currentSplit.id,
                        splitTitle,
                        mode: "active" as const,
                    },
                };
            }, { persistImmediately: true });

            if (failures.length > 0) {
                failures.forEach((item) => {
                    console.error(`Failed to add ${item.catalogExercise.name}:`, item.error);
                });

                const failedNames = failures.map((item) => item.catalogExercise.name).join(", ");
                setToastMsg(
                    failures.length === 1
                        ? `${failedNames} failed to add`
                        : `${failures.length} exercises failed to add: ${failedNames}`
                );
                const successfulIds = new Set(
                    successes.map((item) => item.catalogExercise.id)
                );
                setSelectedIds((current) => {
                    const next = { ...current };
                    successfulIds.forEach((id) => {
                        delete next[id];
                    });
                    return next;
                });
                return;
            }

            // Tells the Workout tab which routine to point at next.
            completeTutorialTarget("workout.addExercises", { splitId: split.id });
            navigation.goBack();
        } catch (error) {
            console.error("Failed to add selected exercises:", error);
            setToastMsg(error instanceof Error ? error.message : isReplaceMode ? "Failed to replace exercise" : "Failed to add exercise");
        } finally {
            setIsAdding(false);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />

            <View style={styles.header}>
                <TouchableOpacity style={styles.headerIconBtn} onPress={() => navigation.goBack()}>
                    <Ionicons name="arrow-back-outline" size={24} color={colors.text} />
                </TouchableOpacity>
                <View style={styles.headerCopy}>
                    <Text style={styles.headerTitle}>
                        {isReplaceMode ? "Replace Exercise" : isNewRoutine ? "New Routine" : "Add Exercise"}
                    </Text>
                    <Text style={styles.headerSubtitle}>
                        {isReplaceMode
                            ? `Swap ${params.replaceExerciseTitle ?? exerciseBeingReplaced?.title ?? "exercise"} in ${params.splitTitle}`
                            : isNewRoutine
                                ? "Name it, then pick exercises"
                                : params.splitTitle}
                    </Text>
                </View>
            </View>

            {isNewRoutine ? (
                <TutorialTarget id="workout.routineTitle">
                <View style={styles.titleWrap}>
                    <Text style={styles.titleLabel}>Routine title</Text>
                    <TextInput
                        value={createdSplit?.title ?? routineTitle}
                        onChangeText={setRoutineTitle}
                        placeholder="e.g., Back and forearms, Chest Day..."
                        placeholderTextColor={colors.textMuted}
                        style={styles.titleInput}
                        editable={!createdSplit && !isAdding}
                        returnKeyType="done"
                        maxLength={60}
                    />
                </View>
                </TutorialTarget>
            ) : null}

            <TutorialTarget id="workout.exercisePicker" style={styles.tutorialPickerTarget}>

            <View style={styles.searchWrap}>
                <Ionicons name="search-outline" size={18} color={colors.textTertiary} />
                <TextInput
                    value={search}
                    onChangeText={setSearch}
                    placeholder="Search catalog"
                    placeholderTextColor={colors.textMuted}
                    style={styles.searchInput}
                    autoCapitalize="none"
                    autoCorrect={false}
                />
                {search ? (
                    <TouchableOpacity onPress={() => setSearch("")}>
                        <Ionicons name="close-circle" size={18} color={colors.textTertiary} />
                    </TouchableOpacity>
                ) : null}
            </View>

            {loading ? (
                <ActivityIndicator color={colors.accent} style={styles.loader} />
            ) : catalogQuery.isError || (splitQuery.isError && !split) ? (
                <Text style={styles.errorText}>Failed to load exercises</Text>
            ) : (
                <FlatList
                    data={visibleExercises}
                    keyExtractor={(item) => item.id}
                    style={styles.list}
                    contentContainerStyle={styles.listContent}
                    keyboardShouldPersistTaps="handled"
                    removeClippedSubviews
                    onEndReached={handleLoadMore}
                    onEndReachedThreshold={0.5}
                    extraData={{ selectedIds, existingCatalogIds, isAdding }}
                    ListEmptyComponent={
                        <View style={styles.emptyState}>
                            <Ionicons name="barbell-outline" size={28} color={colors.accent} />
                            <Text style={styles.emptyTitle}>No exercises found</Text>
                        </View>
                    }
                    ListFooterComponent={
                        hasMoreExercises ? (
                            <ActivityIndicator color={colors.accent} style={{ paddingVertical: 16 }} />
                        ) : null
                    }
                    renderItem={({ item }) => {
                        const isSelected = Boolean(selectedIds[item.id]);
                        const isExisting = existingCatalogIds.has(item.id);

                        return (
                            <View
                                style={[
                                    styles.exerciseRow,
                                    isSelected && styles.exerciseRowSelected,
                                    isExisting && styles.exerciseRowDisabled,
                                ]}
                            >
                                <TouchableOpacity
                                    activeOpacity={0.86}
                                    style={styles.exerciseSelectArea}
                                    onPress={() => toggleExercise(item)}
                                    disabled={isExisting || isAdding}
                                >
                                    <View style={[styles.exerciseIcon, item.workoutGif ? { backgroundColor: 'transparent' } : null]}>
                                        {item.workoutGif ? (
                                            <ExerciseDemoImage
                                                exerciseId={item.id}
                                                remoteUrl={item.workoutGif}
                                                style={{ width: "100%", height: "100%", transform: [{ scale: 1.15 }] }}
                                                contentFit="cover"
                                            />
                                        ) : (
                                            <Ionicons
                                                name={isSelected ? "checkmark" : "barbell-outline"}
                                                size={18}
                                                color={isSelected ? colors.onAccent : colors.accent}
                                            />
                                        )}
                                    </View>

                                    <View style={styles.exerciseCopy}>
                                        <Text style={styles.exerciseName}>{item.name}</Text>
                                        <Text style={styles.exerciseMeta}>{getExerciseMeta(item)}</Text>
                                    </View>

                                    {isExisting ? (
                                        <Text style={styles.addedText}>Added</Text>
                                    ) : (
                                        <Ionicons
                                            name={isSelected ? "checkmark-circle" : "ellipse-outline"}
                                            size={22}
                                            color={isSelected ? colors.accent : colors.textTertiary}
                                        />
                                    )}
                                </TouchableOpacity>

                                <TouchableOpacity
                                    activeOpacity={0.82}
                                    style={styles.detailIconButton}
                                    onPress={() => openExerciseDescription(item)}
                                >
                                    <Ionicons name="information-circle-outline" size={22} color={colors.accent} />
                                </TouchableOpacity>
                            </View>
                        );
                    }}
                />
            )}

            </TutorialTarget>

            <View style={styles.bottomBar}>
                <TutorialTarget id="workout.addExercises">
                <TouchableOpacity
                    activeOpacity={0.86}
                    style={[
                        styles.addButton,
                        (selectedCount === 0 || isAdding) && styles.addButtonDisabled,
                    ]}
                    onPress={handleAddSelected}
                    disabled={selectedCount === 0 || isAdding}
                >
                    {isAdding ? (
                        <ActivityIndicator color={colors.onAccent} />
                    ) : (
                        <>
                            <Ionicons
                                name={isReplaceMode ? "swap-horizontal-outline" : "add-circle-outline"}
                                size={20}
                                color={colors.onAccent}
                            />
                            <Text style={styles.addButtonText}>
                                {isReplaceMode
                                    ? "Replace Exercise"
                                    : selectedCount === 1 ? "Add 1 Exercise" : `Add ${selectedCount} Exercises`}
                            </Text>
                        </>
                    )}
                </TouchableOpacity>
                </TutorialTarget>
            </View>

            <SequencedBottomSheetModal
                visible={Boolean(detailExercise)}
                onClose={closeExerciseDescription}
                onCloseStart={cancelExerciseDemo}
                sheetStyle={styles.detailSheet}
                backdropColor={colors.overlaySoft}
            >
                {(closeSheet) => (
                    <>
                        <View style={styles.detailHandle} />
                        <View style={styles.detailHeaderRow}>
                            <View style={styles.detailHeaderCopy}>
                                <Text style={styles.detailTitle}>{detailExercise?.name}</Text>
                                <Text style={styles.detailSubtitle}>
                                    {detailExercise ? getExerciseMeta(detailExercise) : ""}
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
                                        accessibilityLabel={`${detailExercise?.name ?? "Exercise"} exercise demonstration`}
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
            <TutorialLayer
                targets={["workout.routineTitle", "workout.exercisePicker", "workout.addExercises"]}
            />
        </SafeAreaView>
    );
}

const styles = createThemedStyles((colors) => ({
    tutorialPickerTarget: {
        flex: 1,
    },
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    header: {
        flexDirection: "row",
        alignItems: "center",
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
        marginRight: 12,
    },
    headerCopy: {
        flex: 1,
    },
    headerTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 20,
    },
    headerSubtitle: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 13,
        marginTop: 2,
    },
    titleWrap: {
        marginHorizontal: 16,
        marginTop: 14,
    },
    titleLabel: {
        color: colors.textMuted,
        fontFamily: fonts.label,
        fontSize: 12,
        fontWeight: "600",
        marginBottom: 8,
        textTransform: "uppercase",
        letterSpacing: 0.5,
    },
    titleInput: {
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        minHeight: 48,
        paddingHorizontal: 14,
        color: colors.text,
        fontFamily: fonts.body,
        fontSize: 15,
    },
    searchWrap: {
        marginHorizontal: 16,
        marginTop: 14,
        marginBottom: 8,
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        minHeight: 48,
        paddingHorizontal: 14,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
    },
    searchInput: {
        flex: 1,
        color: colors.text,
        fontFamily: fonts.body,
        fontSize: 15,
        paddingVertical: 0,
    },
    list: {
        flex: 1,
    },
    listContent: {
        paddingTop: 6,
        paddingBottom: 112,
        gap: 10,
        alignItems: "stretch",
    },
    exerciseRow: {
        width: "100%",
        alignSelf: "stretch",
        borderRadius: 0,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        minHeight: 76,
        paddingLeft: 14,
        paddingRight: 10,
        paddingVertical: 10,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
    exerciseRowSelected: {
        borderColor: colors.accent,
        backgroundColor: colors.accentSoft,
    },
    exerciseRowDisabled: {
        opacity: 0.58,
    },
    // Round, matching the exercise images in the split and workout views.
    exerciseIcon: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        backgroundColor: colors.elevated,
    },
    exerciseSelectArea: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 54,
    },
    exerciseCopy: {
        flex: 1,
    },
    exerciseName: {
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 16,
    },
    exerciseMeta: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 13,
        marginTop: 4,
    },
    addedText: {
        color: colors.textTertiary,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
    },
    detailIconButton: {
        width: 40,
        height: 40,
        borderRadius: 10,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.elevated,
    },
    loader: {
        marginTop: 32,
    },
    emptyState: {
        alignItems: "center",
        justifyContent: "center",
        paddingVertical: 48,
        gap: 10,
    },
    emptyTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
    },
    errorText: {
        color: colors.danger,
        marginHorizontal: 16,
        marginTop: 16,
    },
    bottomBar: {
        borderTopWidth: 1,
        borderTopColor: colors.border,
        backgroundColor: colors.card,
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 12,
    },
    addButton: {
        minHeight: 50,
        borderRadius: radii.button,
        backgroundColor: colors.accent,
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "row",
        gap: 8,
    },
    addButtonDisabled: {
        opacity: 0.54,
    },
    addButtonText: {
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 15,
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
    },
    detailScrollContent: {
        paddingBottom: 12,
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
