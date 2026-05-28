import React, { useCallback, useEffect, useState } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator, Modal } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";

import TopNavbar from "../../components/TopNavbar";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import CreateActionCard from "../../components/ui/CreateActionCard";
import { useAuthStore } from "../../store/authStore";
import { useWorkoutStore } from "../../store/workoutStore";
import { styles } from "../../styling/workout/spiltsScreen";
import { getWorkoutSplits, startWorkoutSession, WorkoutSplit, createWorkoutSplit, deleteWorkoutSplit } from "../../api/workout";

export default function WorkoutScreen() {
    const navigation = useNavigation<any>();
    const token = useAuthStore((state) => state.token);
    const { activeWorkout, setActiveWorkout, resetActiveWorkout } = useWorkoutStore();
    const [splits, setSplits] = useState<WorkoutSplit[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [pendingDeleteSplit, setPendingDeleteSplit] = useState<WorkoutSplit | null>(null);
    const [mutatingSplitId, setMutatingSplitId] = useState<string | null>(null);
    const [splitsRefreshKey, setSplitsRefreshKey] = useState(0);
    const totalExercises = splits.reduce((count, split) => count + split.exercises.length, 0);
    const totalSets = splits.reduce(
        (count, split) => count + split.exercises.reduce((setCount, exercise) => setCount + exercise.sets.length, 0),
        0
    );
    const hasActiveWorkout = Boolean(activeWorkout.splitId);
    const splitColors = ["#C8FF4D", "#79A8FF", "#FF9B6A", "#FFD45A"];

    const loadSplits = useCallback(async () => {
        if (!token) {
            setSplits([]);
            return;
        }

        setLoading(true);
        setError(null);

        try {
            const response = await getWorkoutSplits(token);
            if (response.success) {
                setSplits(response.splits);
            } else {
                setSplits([]);
                setError(response.message || "Failed to load workouts");
            }
        } catch (loadError) {
            console.error("Failed to load workout splits:", loadError);
            setError("Failed to load workouts");
            setSplits([]);
        } finally {
            setLoading(false);
        }
    }, [token]);

    useEffect(() => {
        void loadSplits();
    }, [loadSplits, splitsRefreshKey]);

    const handleStartEmptyWorkout = async () => {
        if (!token || splits.length === 0) {
            return;
        }

        const split = splits[0];
        if (!split) {
            return;
        }

        try {
            const response = await startWorkoutSession(token, split.id);
            if (response.success) {
                setActiveWorkout({
                    splitId: split.id,
                    splitTitle: split.title,
                    sessionId: response.session.id,
                    startedAt: response.session.startedAt,
                });
            }
        } catch (startError) {
            console.error("Failed to start workout session:", startError);
        }
    };

    const handleStartRoutine = async (split: WorkoutSplit) => {
        if (!token) {
            return false;
        }

        try {
            const response = await startWorkoutSession(token, split.id);
            if (response.success) {
                setActiveWorkout({
                    splitId: split.id,
                    splitTitle: split.title,
                    sessionId: response.session.id,
                    startedAt: response.session.startedAt,
                });
                return true;
            }
        } catch (startError) {
            console.error("Failed to start routine:", startError);
        }

        return false;
    };

    const handleCreateSplit = async (title: string, description: string) => {
        if (!token) {
            return;
        }

        const splitTitle = title.trim();
        if (!splitTitle) {
            return;
        }

        let optimisticId: string | null = null;

        try {
            setLoading(true);

            const optimisticSplit: WorkoutSplit = {
                id: `temp-${Date.now()}`,
                title: splitTitle,
                description: description.trim(),
                exercises: [],
            };
            optimisticId = optimisticSplit.id;
            setSplits((prev) => [optimisticSplit, ...prev]);

            const response = await createWorkoutSplit(token, {
                title: splitTitle,
                description: description.trim(),
            });

            if (!response.success || (!response.split && !response.splitId)) {
                setSplits((prev) => prev.filter((split) => split.id !== optimisticSplit.id));
                setError(response.message || "Failed to create split");
                return;
            }

            const createdSplit = response.split;

            if (createdSplit?.id) {
                setSplits((prev) =>
                    prev.map((split) =>
                        split.id === optimisticSplit.id
                            ? {
                                  id: createdSplit.id,
                                  title: createdSplit.title,
                                  description: createdSplit.description,
                                  exercises: createdSplit.exercises ?? [],
                              }
                            : split
                    )
                );
            } else {
                setSplitsRefreshKey((current) => current + 1);
            }
        } catch (createError) {
            if (optimisticId) {
                setSplits((prev) => prev.filter((split) => split.id !== optimisticId));
            }
            console.error("Failed to create split:", createError);
            setError("Failed to create split");
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteSplit = async () => {
        if (!token || !pendingDeleteSplit) {
            return;
        }

        const splitToDelete = pendingDeleteSplit;
        const previousSplits = splits;

        try {
            setMutatingSplitId(splitToDelete.id);
            setSplits((prev) => prev.filter((split) => split.id !== splitToDelete.id));

            const response = await deleteWorkoutSplit(token, splitToDelete.id);
            if (response.success) {
                if (activeWorkout.splitId === splitToDelete.id) {
                    resetActiveWorkout();
                }
                setPendingDeleteSplit(null);
            } else {
                setSplits(previousSplits);
                setError(response.message || "Failed to delete split");
            }
        } catch (deleteError) {
            setSplits(previousSplits);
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

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.backgroundGlowTop} />
            <View style={styles.backgroundGlowLeft} />
            <SmoothScrollView contentContainerStyle={styles.scrollContent}>
                <TopNavbar />

                <View style={styles.sectionHeader}>
                    <View style={styles.headerTitleRow}>
                        <TouchableOpacity style={styles.backButton} onPress={handleBackPress}>
                            <Ionicons name="arrow-back-outline" size={21} color="#F5F7FF" />
                        </TouchableOpacity>
                        <Text style={styles.sectionTitle}>Your Splits</Text>
                    </View>
                    <Text style={styles.sectionRight}>{splits.length} total</Text>
                </View>

                <CreateActionCard
                    title="Add Split"
                    description="Create a workout split (e.g., Push, Pull, Legs)."
                    eyebrow="Workout Split"
                    helperText="Add Push/Pull exercises"
                    accentColor="#79A8FF"
                    buttonText="Create Split"
                    submitText="Create"
                    onCreate={handleCreateSplit}
                />
                <TouchableOpacity
                    activeOpacity={0.86}
                    style={styles.breakdownButton}
                    onPress={() => navigation.navigate("WorkoutBreakdownScreen")}
                >
                    <Ionicons name="analytics-outline" size={18} color="#08110A" />
                    <Text style={styles.breakdownButtonText}>Workout Breakdown</Text>
                </TouchableOpacity>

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
                    <ActivityIndicator color="#C8FF4D" style={{ marginTop: 24 }} />
                ) : error ? (
                    <Text style={styles.errorText}>{error}</Text>
                ) : splits.length === 0 ? (
                    <View style={styles.emptyStateCard}>
                        <View style={styles.emptyStateIconWrap}>
                            <Ionicons name="barbell-outline" size={28} color="#C8FF4D" />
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
                            const setCount = split.exercises.reduce((count, exercise) => count + exercise.sets.length, 0);
                            const progress = Math.min(100, split.exercises.length * 20);

                            return (
                                <View key={split.id} style={styles.routineCardWrap}>
                                    <TouchableOpacity
                                        activeOpacity={0.82}
                                        style={styles.routineCard}
                                        disabled={split.id.startsWith("temp-") || mutatingSplitId === split.id}
                                        onPress={async () => {
                                            const started = await handleStartRoutine(split);
                                            if (started) {
                                                navigation.navigate("WorkoutLogScreen", {
                                                    splitId: split.id,
                                                    splitTitle: split.title,
                                                });
                                            }
                                        }}
                                    >
                                        <View style={[styles.cardAccent, { backgroundColor: `${splitColor}26` }]} />

                                        <View style={styles.routineTopRow}>
                                            <View style={[styles.routineIcon, { backgroundColor: splitColor }]}>
                                                <Text style={styles.routineIconText}>
                                                    {split.title.substring(0, 2).toUpperCase()}
                                                </Text>
                                            </View>

                                            <View style={styles.routineCopy}>
                                                <Text style={styles.routineTitle}>{split.title}</Text>
                                                <Text style={styles.routineDescription}>
                                                    {split.description?.trim() || "Tap to start and add exercises"}
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={styles.progressBar}>
                                            <View
                                                style={[
                                                    styles.progressFill,
                                                    {
                                                        width: `${progress}%` as `${number}%`,
                                                        backgroundColor: splitColor,
                                                    },
                                                ]}
                                            />
                                        </View>

                                        <View style={styles.progressBottom}>
                                            <Text style={styles.progressText}>{split.exercises.length} exercises</Text>
                                            <Text style={[styles.progressText, { color: splitColor }]}>{progress}%</Text>
                                            <Text style={styles.progressText}>{setCount} sets</Text>
                                        </View>

                                        {split.exercises.length > 0 && (
                                            <View style={styles.previewChipsRow}>
                                                {split.exercises.slice(0, 3).map((exercise) => (
                                                    <View key={exercise.id} style={styles.previewChip}>
                                                        <Text style={styles.previewChipText}>{exercise.title}</Text>
                                                    </View>
                                                ))}
                                            </View>
                                        )}

                                        <View style={styles.routineButton}>
                                            <Text style={styles.routineButtonText}>Start Split</Text>
                                            <Ionicons name="arrow-forward-outline" size={17} color="#08110A" />
                                        </View>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        onPress={() => setPendingDeleteSplit(split)}
                                        style={styles.moreButton}
                                        disabled={mutatingSplitId === split.id}
                                    >
                                        <Ionicons name="trash" size={18} color="#FF6B6B" />
                                    </TouchableOpacity>
                                </View>
                            );
                        })}
                    </View>
                )}
                <Modal
                    visible={!!pendingDeleteSplit}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setPendingDeleteSplit(null)}
                >
                    <View style={{ flex: 1, backgroundColor: "rgba(5,10,20,0.72)", justifyContent: "center", padding: 20 }}>
                        <View style={{ backgroundColor: "#0A0F1B", borderRadius: 18, borderWidth: 1, borderColor: "#24324A", padding: 18 }}>
                            <Text style={{ color: "#F5F7FF", fontSize: 18, fontWeight: "700", marginBottom: 8 }}>Delete Split</Text>
                            <Text style={{ color: "#A8B4CE", fontSize: 14, marginBottom: 18 }}>
                                Delete "{pendingDeleteSplit?.title}"?
                            </Text>
                            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10 }}>
                                <TouchableOpacity
                                    onPress={() => setPendingDeleteSplit(null)}
                                    style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: "#152033" }}
                                >
                                    <Text style={{ color: "#F5F7FF", fontWeight: "600" }}>Cancel</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={handleDeleteSplit}
                                    style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: "#FF6B6B" }}
                                >
                                    <Text style={{ color: "#0A0F1B", fontWeight: "700" }}>Delete</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </Modal>
            </SmoothScrollView>
        </SafeAreaView>
    );
}
