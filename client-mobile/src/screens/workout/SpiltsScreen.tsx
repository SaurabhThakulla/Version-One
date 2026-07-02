import React, { useState } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator, Modal } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import CreateActionCard from "../../components/ui/CreateActionCard";
import { useAuthStore } from "../../store/authStore";
import { useActiveWorkoutDraftStore } from "../../store/activeWorkoutDraftStore";
import { useWorkoutStore } from "../../store/workoutStore";
import { styles } from "../../styling/workout/spiltsScreen";
import { WorkoutSplit } from "../../api/workout";
import { useWorkoutSplitsQuery } from "../../hooks/queries/useWorkoutQuery";
import { useRefreshOnFocus } from "../../hooks/queries/useRefreshOnFocus";
import {
    useCreateWorkoutSplitMutation,
    useDeleteWorkoutSplitMutation,
    useStartWorkoutSessionMutation,
} from "../../hooks/mutations/useWorkoutMutation";
import { colors } from "../../styling/theme";

export default function WorkoutScreen() {
    const navigation = useNavigation<any>();
    const token = useAuthStore((state) => state.accessToken);
    const userId = useAuthStore((state) => state.user?.id);
    const { activeWorkout, setActiveWorkout, resetActiveWorkout } = useWorkoutStore();
    const activeDraft = useActiveWorkoutDraftStore((state) => state.draft);
    const startWorkoutDraft = useActiveWorkoutDraftStore((state) => state.startWorkoutDraft);
    const clearWorkoutDraft = useActiveWorkoutDraftStore((state) => state.clearWorkoutDraft);
    const splitsQuery = useWorkoutSplitsQuery();
    const createSplitMutation = useCreateWorkoutSplitMutation();
    const deleteSplitMutation = useDeleteWorkoutSplitMutation();
    const startSessionMutation = useStartWorkoutSessionMutation();
    const splits = splitsQuery.data?.splits ?? [];
    const loading = splitsQuery.isLoading || createSplitMutation.isPending;
    const queryError = splitsQuery.isError ? "Failed to load workouts" : null;
    const [error, setError] = useState<string | null>(null);
    const [pendingDeleteSplit, setPendingDeleteSplit] = useState<WorkoutSplit | null>(null);
    const [pendingStartSplit, setPendingStartSplit] = useState<WorkoutSplit | null>(null);
    const [splitMenuTarget, setSplitMenuTarget] = useState<WorkoutSplit | null>(null);
    const [mutatingSplitId, setMutatingSplitId] = useState<string | null>(null);
    const totalExercises = splits.reduce((count, split) => count + split.exercises.length, 0);
    const totalSets = splits.reduce(
        (count, split) => count + split.exercises.reduce((setCount, exercise) => setCount + exercise.sets.length, 0),
        0
    );
    const activeDraftForUser = activeDraft?.userId === userId ? activeDraft : null;
    const hasActiveWorkout = Boolean(activeWorkout.splitId || activeDraftForUser);
    const splitColors = [colors.accent];

    useRefreshOnFocus(splitsQuery.refetch, Boolean(token));

    const handleStartEmptyWorkout = async () => {
        if (!token || !userId || splits.length === 0) {
            return;
        }

        const split = splits[0];
        if (!split) {
            return;
        }

        if (hasActiveWorkout) {
            setPendingStartSplit(split);
            return;
        }

        try {
            const response = await startSessionMutation.mutateAsync({ splitId: split.id });
            if (response.success) {
                setActiveWorkout({
                    splitId: split.id,
                    splitTitle: split.title,
                    sessionId: response.session.id,
                    startedAt: response.session.startedAt,
                });
                await startWorkoutDraft({
                    userId,
                    splitId: split.id,
                    splitTitle: split.title,
                    sessionId: response.session.id,
                    startedAt: response.session.startedAt,
                    split,
                });
            }
        } catch (startError) {
            console.error("Failed to start workout session:", startError);
        }
    };

    const handleStartRoutine = async (split: WorkoutSplit) => {
        if (!token || !userId) {
            return false;
        }

        try {
            const response = await startSessionMutation.mutateAsync({ splitId: split.id });
            if (response.success) {
                setActiveWorkout({
                    splitId: split.id,
                    splitTitle: split.title,
                    sessionId: response.session.id,
                    startedAt: response.session.startedAt,
                });
                await startWorkoutDraft({
                    userId,
                    splitId: split.id,
                    splitTitle: split.title,
                    sessionId: response.session.id,
                    startedAt: response.session.startedAt,
                    split,
                });
                return true;
            }
            setError(response.message || "Failed to start routine");
        } catch (startError) {
            console.error("Failed to start routine:", startError);
            setError("Failed to start routine");
        }

        return false;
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

        const started = await handleStartRoutine(split);
        if (started) {
            navigation.navigate("WorkoutLogScreen", {
                splitId: split.id,
                splitTitle: split.title,
                mode: "active",
            });
        }
    };

    const handleDiscardAndStartRoutine = async () => {
        const split = pendingStartSplit;
        if (!split || startSessionMutation.isPending) {
            return;
        }

        if (activeDraftForUser) {
            await clearWorkoutDraft(activeDraftForUser.userId);
        }
        resetActiveWorkout();
        setPendingStartSplit(null);

        const started = await handleStartRoutine(split);
        if (started) {
            navigation.navigate("WorkoutLogScreen", {
                splitId: split.id,
                splitTitle: split.title,
                mode: "active",
            });
        }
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

    const handleBackPress = () => {
        if (navigation.canGoBack()) {
            navigation.goBack();
            return;
        }

        navigation.navigate("Main", { initialTab: "Home" });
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

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.backgroundGlowTop} />
            <View style={styles.backgroundGlowLeft} />
            <SmoothScrollView contentContainerStyle={styles.scrollContent}>
                <View style={styles.sectionHeader}>
                    <View style={styles.headerTitleRow}>
                        <TouchableOpacity style={styles.backButton} onPress={handleBackPress}>
                            <Ionicons name="arrow-back-outline" size={21} color={colors.text} />
                        </TouchableOpacity>
                        <Text style={styles.sectionTitle}>Your Splits</Text>
                    </View>
                    <TouchableOpacity
                        activeOpacity={0.86}
                        style={styles.headerBreakdownButton}
                        onPress={() => navigation.navigate("WorkoutBreakdownScreen")}
                    >
                        <Ionicons name="analytics-outline" size={14} color={colors.onAccent} />
                        <Text style={styles.headerBreakdownText}>Breakdown</Text>
                    </TouchableOpacity>
                </View>

                <CreateActionCard
                    title="Add Split"
                    description="Create a workout split (e.g., Push, Pull, Legs)."
                    eyebrow="Workout Split"
                    helperText="Add Push/Pull exercises"
                    accentColor={colors.accent}
                    buttonText="Create Split"
                    submitText="Create"
                    onCreate={handleCreateSplit}
                    style={styles.createSplitCard}
                />
                <View style={styles.statsRow}>
                    <View style={styles.statCard}>
                        <Text style={styles.statLabel}>Total</Text>
                        <Text style={styles.statValue}>{splits.length}</Text>
                        <Text style={styles.statNote}>splits queued</Text>
                    </View>
                    <View style={styles.statCard}>
                        <Text style={styles.statLabel}>Exercises</Text>
                        <Text style={styles.statValue}>{totalExercises}</Text>
                        <Text style={styles.statNote}>{totalSets} sets saved</Text>
                    </View>
                    <View style={styles.statCard}>
                        <Text style={styles.statLabel}>Active</Text>
                        <Text style={styles.statValue}>{hasActiveWorkout ? 1 : 0}</Text>
                        <Text style={styles.statNote}>running now</Text>
                    </View>
                </View>

                {loading ? (
                    <ActivityIndicator color={colors.accent} style={{ marginTop: 24 }} />
                ) : error || queryError ? (
                    <Text style={styles.errorText}>{error || queryError}</Text>
                ) : splits.length === 0 ? (
                    <View style={styles.emptyStateCard}>
                        <View style={styles.emptyStateIconWrap}>
                            <Ionicons name="barbell-outline" size={28} color={colors.accent} />
                        </View>
                        <Text style={styles.emptyStateTitle}>No splits yet</Text>
                        <Text style={styles.emptyStateCopy}>
                            Create your first split, then start stacking exercises and sets inside it.
                        </Text>
                    </View>
                ) : (
                    <View style={styles.routineList}>
                        {splits.map((split, index) => {
                            const splitColor = splitColors[index % splitColors.length];
                            const exerciseCount = split.exercises.length;
                            const setCount = split.exercises.reduce((count, exercise) => count + exercise.sets.length, 0);
                            const exerciseLabel = exerciseCount === 1 ? "Exercise" : "Exercises";
                            const setLabel = setCount === 1 ? "Set" : "Sets";

                            return (
                                <View key={split.id} style={styles.routineCardWrap}>
                                    <View style={styles.routineCard}>
                                        <TouchableOpacity
                                            activeOpacity={0.82}
                                            disabled={split.id.startsWith("temp-") || mutatingSplitId === split.id}
                                            onPress={() => handleViewRoutine(split)}
                                        >
                                            <View style={styles.routineTopRow}>
                                                <View style={styles.routineCopy}>
                                                    <Text style={styles.routineTitle}>{split.title}</Text>
                                                    <Text style={styles.routineDescription}>
                                                        {split.description?.trim() || "Tap to view and manage this split"}
                                                    </Text>
                                                </View>
                                            </View>

                                            <View style={styles.splitMetricsRow}>
                                                <View style={styles.splitMetricCard}>
                                                    <View style={[styles.splitMetricIcon, { backgroundColor: `${splitColor}18` }]}>
                                                        <Ionicons name="barbell-outline" size={16} color={splitColor} />
                                                    </View>
                                                    <View>
                                                        <Text style={styles.splitMetricValue}>{exerciseCount}</Text>
                                                        <Text style={styles.splitMetricLabel}>{exerciseLabel}</Text>
                                                    </View>
                                                </View>
                                                <View style={styles.splitMetricCard}>
                                                    <View style={[styles.splitMetricIcon, { backgroundColor: `${splitColor}18` }]}>
                                                        <Ionicons name="list-outline" size={16} color={splitColor} />
                                                    </View>
                                                    <View>
                                                        <Text style={styles.splitMetricValue}>{setCount}</Text>
                                                        <Text style={styles.splitMetricLabel}>{setLabel}</Text>
                                                    </View>
                                                </View>
                                            </View>

                                        </TouchableOpacity>

                                        <TouchableOpacity
                                            activeOpacity={0.82}
                                            onPress={() => setSplitMenuTarget((current) =>
                                                current?.id === split.id ? null : split
                                            )}
                                            style={styles.moreButton}
                                            disabled={mutatingSplitId === split.id}
                                        >
                                            <Ionicons name="ellipsis-horizontal" size={20} color={colors.textSecondary} />
                                        </TouchableOpacity>

                                        {splitMenuTarget?.id === split.id && (
                                            <View style={styles.inlineMenu}>
                                                <TouchableOpacity
                                                    activeOpacity={0.86}
                                                    onPress={() => openAddExerciseForSplit(split)}
                                                    style={styles.inlineMenuItem}
                                                >
                                                    <Ionicons name="add-circle-outline" size={17} color={colors.accent} />
                                                    <Text style={styles.inlineMenuText}>Add Exercises</Text>
                                                </TouchableOpacity>
                                                <TouchableOpacity
                                                    activeOpacity={0.86}
                                                    onPress={() => requestDeleteSplit(split)}
                                                    style={[styles.inlineMenuItem, styles.inlineMenuDangerItem]}
                                                >
                                                    <Ionicons name="trash-outline" size={17} color={colors.danger} />
                                                    <Text style={[styles.inlineMenuText, styles.inlineMenuDangerText]}>
                                                        Delete Split
                                                    </Text>
                                                </TouchableOpacity>
                                            </View>
                                        )}

                                        <TouchableOpacity
                                            activeOpacity={0.86}
                                            style={styles.routineButton}
                                            disabled={
                                                split.id.startsWith("temp-") ||
                                                mutatingSplitId === split.id ||
                                                startSessionMutation.isPending
                                            }
                                            onPress={async () => {
                                                await requestStartRoutine(split);
                                            }}
                                        >
                                            <Text style={styles.routineButtonText}>Start Split</Text>
                                            <Ionicons name="arrow-forward-outline" size={17} color={colors.onAccent} />
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            );
                        })}
                    </View>
                )}
                <Modal
                    visible={!!pendingStartSplit}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setPendingStartSplit(null)}
                >
                    <View style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: "center", padding: 20 }}>
                        <View style={{ backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 18 }}>
                            <Text style={{ color: colors.text, fontSize: 18, fontWeight: "700", marginBottom: 8 }}>Workout already active</Text>
                            <Text style={{ color: colors.textSecondary, fontSize: 14, marginBottom: 18 }}>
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
                                    <Text style={{ color: colors.onAccent, fontWeight: "700" }}>Continue Workout</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={() => {
                                        void handleDiscardAndStartRoutine();
                                    }}
                                    disabled={startSessionMutation.isPending}
                                    style={{ paddingHorizontal: 14, paddingVertical: 12, borderRadius: 10, backgroundColor: colors.danger, alignItems: "center", opacity: startSessionMutation.isPending ? 0.65 : 1 }}
                                >
                                    <Text style={{ color: colors.onDanger, fontWeight: "700" }}>Discard & Start</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={() => setPendingStartSplit(null)}
                                    style={{ paddingHorizontal: 14, paddingVertical: 12, borderRadius: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.borderStrong, alignItems: "center" }}
                                >
                                    <Text style={{ color: colors.text, fontWeight: "600" }}>Cancel</Text>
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
                            <Text style={{ color: colors.text, fontSize: 18, fontWeight: "700", marginBottom: 8 }}>Delete Split</Text>
                            <Text style={{ color: colors.textSecondary, fontSize: 14, marginBottom: 18 }}>
                                Delete "{pendingDeleteSplit?.title}"?
                            </Text>
                            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10 }}>
                                <TouchableOpacity
                                    onPress={() => setPendingDeleteSplit(null)}
                                    style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.card }}
                                >
                                    <Text style={{ color: colors.text, fontWeight: "600" }}>Cancel</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={handleDeleteSplit}
                                    style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.danger }}
                                >
                                    <Text style={{ color: colors.onDanger, fontWeight: "700" }}>Delete</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </Modal>
            </SmoothScrollView>
        </SafeAreaView>
    );
}
