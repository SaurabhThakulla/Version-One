import React, { useCallback, useEffect, useState } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet, Modal } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";

import TopNavbar from "../components/TopNavbar";
import SmoothScrollView from "../components/ui/SmoothScrollView";
import CreateActionCard from "../components/ui/CreateActionCard";
import { useAuthStore } from "../store/authStore";
import { useWorkoutStore } from "../store/workoutStore";
import { getWorkoutSplits, startWorkoutSession, WorkoutSplit, createWorkoutSplit, deleteWorkoutSplit } from "../api/workout";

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
    const activeSplitLabel = activeWorkout.splitTitle ?? "No active workout";
    const hasActiveWorkout = Boolean(activeWorkout.splitId);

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

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.backgroundGlowTop} />
            <View style={styles.backgroundGlowLeft} />
            <SmoothScrollView contentContainerStyle={styles.scrollContent}>
                <TopNavbar />
                <View style={styles.sectionHeader}>
                    <View style={styles.topBar}>
                        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
                            <Ionicons name="arrow-back-outline" size={22} color="#F5F7FF" />
                        </TouchableOpacity>
                        <Text style={styles.sectionTitle}>Your Splits</Text>
                    </View>
                    <Text style={styles.sectionSubtitle}>{splits.length} total</Text>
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
                        {splits.map((split) => (
                            <View key={split.id} style={styles.routineCard}>
                                <View style={styles.cardAccent} />
                                <View style={styles.routineTopRow}>
                                    <View style={{ flex: 1 }}>
                                        <View style={styles.cardEyebrowRow}>
                                            <Text style={styles.cardEyebrow}>Split</Text>
                                            <View style={styles.countPill}>
                                                <Ionicons name="list-outline" size={12} color="#C8FF4D" />
                                                <Text style={styles.countPillText}>{split.exercises.length} exercises</Text>
                                            </View>
                                        </View>
                                        <Text style={styles.routineTitle}>{split.title}</Text>
                                        <Text style={styles.routineDescription}>{split.description}</Text>
                                    </View>

                                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                                        <TouchableOpacity
                                            onPress={() => setPendingDeleteSplit(split)}
                                            style={styles.moreButton}
                                            disabled={mutatingSplitId === split.id}
                                        >
                                            <Ionicons name="trash-outline" size={18} color="#FF6B6B" />
                                        </TouchableOpacity>
                                    </View>
                                </View>

                                <View style={styles.exerciseSummaryRow}>
                                    <Ionicons name="fitness-outline" size={16} color="#79A8FF" />
                                    <Text style={styles.exerciseSummary}>
                                        {split.exercises.length > 0
                                            ? `${split.exercises.length} exercises ready`
                                            : "No exercises yet"}
                                    </Text>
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

                                <TouchableOpacity
                                    activeOpacity={0.86}
                                    style={styles.routineButton}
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
                                    <Text style={styles.routineButtonText}>Start Split</Text>
                                </TouchableOpacity>
                            </View>
                        ))}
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

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: "#050A14",
    },
    backgroundGlowTop: {
        position: "absolute",
        top: -60,
        right: -30,
        width: 200,
        height: 220,
        borderRadius: 220,
        backgroundColor: "rgba(200, 255, 77, 0.12)",
    },
    backgroundGlowLeft: {
        position: "absolute",
        left: -80,
        top: 240,
        width: 220,
        height: 220,
        borderRadius: 220,
        backgroundColor: "rgba(76, 140, 255, 0.1)",
    },
    scrollContent: {
        paddingBottom: 30,
    },
    topBar: {
        display:"flex",
        flexDirection:"row",
        marginBottom: 4,
        gap:"8",
        justifyContent:"space-between",
        alignItems: "center",
    },
    backButton: {
        width: 42,
        height: 42,
        borderRadius: 21,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#152033",
        borderWidth: 1,
        borderColor: "#24324A",
    },
    heroCard: {
        marginHorizontal: 16,
        marginTop: 12,
        padding: 18,
        borderRadius: 24,
        backgroundColor: "#0E1526",
        borderWidth: 1,
        borderColor: "#1D2A42",
        overflow: "hidden",
    },
    heroTopRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 14,
    },
    heroBadge: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: "rgba(200,255,77,0.12)",
        borderWidth: 1,
        borderColor: "rgba(200,255,77,0.26)",
    },
    heroBadgeText: {
        color: "#C8FF4D",
        fontSize: 12,
        fontWeight: "800",
        textTransform: "uppercase",
        letterSpacing: 0.7,
    },
    heroMiniStat: {
        color: "#9BACD3",
        fontSize: 12,
        fontWeight: "700",
        textTransform: "uppercase",
    },
    heroTitle: {
        color: "#F5F7FF",
        fontSize: 30,
        fontWeight: "900",
        marginBottom: 8,
        lineHeight: 36,
    },
    heroCopy: {
        color: "#9BACD3",
        fontSize: 14,
        lineHeight: 20,
        marginBottom: 16,
    },
    heroStatsRow: {
        flexDirection: "row",
        gap: 10,
        marginBottom: 14,
    },
    heroStatChip: {
        flex: 1,
        paddingVertical: 12,
        paddingHorizontal: 12,
        borderRadius: 16,
        backgroundColor: "#111A2B",
        borderWidth: 1,
        borderColor: "#22304A",
    },
    heroStatLabel: {
        color: "#7D8AA8",
        fontSize: 11,
        fontWeight: "700",
        textTransform: "uppercase",
        marginBottom: 4,
    },
    heroStatValue: {
        color: "#F5F7FF",
        fontSize: 22,
        fontWeight: "900",
    },
    heroStatValueSmall: {
        color: "#F5F7FF",
        fontSize: 16,
        fontWeight: "900",
    },
    activeBanner: {
        borderRadius: 16,
        padding: 14,
        backgroundColor: "#132010",
        borderWidth: 1,
        borderColor: "#C8FF4D",
        marginBottom: 14,
    },
    activeLabel: {
        color: "#8DAA72",
        fontSize: 12,
        fontWeight: "700",
        textTransform: "uppercase",
        marginBottom: 4,
    },
    activeValue: {
        color: "#F5F7FF",
        fontSize: 18,
        fontWeight: "800",
    },
    primaryButton: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        backgroundColor: "#C8FF4D",
        paddingVertical: 16,
        borderRadius: 20,
    },
    primaryButtonText: {
        color: "#08110A",
        fontSize: 18,
        fontWeight: "800",
    },
    sectionHeader: {
        marginHorizontal: 16,
        marginTop: 18,
        marginBottom: 10,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    sectionTitle: {
        color: "#F5F7FF",
        fontSize: 18,
        fontWeight: "800",
    },
    sectionSubtitle: {
        color: "#7D8AA8",
        fontSize: 12,
        fontWeight: "700",
        textTransform: "uppercase",
    },
    routineList: {
        paddingHorizontal: 16,
        gap: 14,
    },
    routineCard: {
        borderRadius: 22,
        padding: 16,
        backgroundColor: "#111A2B",
        borderWidth: 1,
        borderColor: "#22304A",
        overflow: "hidden",
    },
    cardAccent: {
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        height: 4,
        backgroundColor: "#C8FF4D",
    },
    routineTopRow: {
        flexDirection: "row",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: 12,
        marginBottom: 10,
        marginTop: 6,
    },
    cardEyebrowRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 8,
        gap: 8,
    },
    cardEyebrow: {
        color: "#79A8FF",
        fontSize: 11,
        fontWeight: "800",
        textTransform: "uppercase",
        letterSpacing: 0.7,
    },
    countPill: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: "rgba(200,255,77,0.12)",
        borderWidth: 1,
        borderColor: "rgba(200,255,77,0.25)",
    },
    countPillText: {
        color: "#C8FF4D",
        fontSize: 11,
        fontWeight: "800",
    },
    routineTitle: {
        color: "#F5F7FF",
        fontSize: 18,
        fontWeight: "800",
        marginBottom: 4,
    },
    routineDescription: {
        color: "#9BACD3",
        fontSize: 13,
        lineHeight: 18,
    },
    exerciseSummaryRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginBottom: 12,
    },
    moreButton: {
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#17233A",
    },
    exerciseSummary: {
        color: "#D5DEEF",
        fontSize: 13,
        lineHeight: 18,
    },
    previewChipsRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
        marginBottom: 14,
    },
    previewChip: {
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: "#17233A",
        borderWidth: 1,
        borderColor: "#2A3957",
    },
    previewChipText: {
        color: "#D5DEEF",
        fontSize: 12,
        fontWeight: "700",
    },
    emptyStateCard: {
        marginHorizontal: 16,
        padding: 20,
        borderRadius: 22,
        backgroundColor: "#111A2B",
        borderWidth: 1,
        borderColor: "#22304A",
        alignItems: "center",
    },
    emptyStateIconWrap: {
        width: 56,
        height: 56,
        borderRadius: 18,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(200,255,77,0.12)",
        borderWidth: 1,
        borderColor: "rgba(200,255,77,0.22)",
        marginBottom: 14,
    },
    emptyStateTitle: {
        color: "#F5F7FF",
        fontSize: 18,
        fontWeight: "800",
        marginBottom: 6,
    },
    emptyStateCopy: {
        color: "#9BACD3",
        fontSize: 13,
        lineHeight: 18,
        textAlign: "center",
    },
    routineButton: {
        backgroundColor: "#1586FF",
        paddingVertical: 14,
        borderRadius: 16,
        alignItems: "center",
    },
    routineButtonText: {
        color: "#FFFFFF",
        fontSize: 16,
        fontWeight: "800",
    },
    resetButton: {
        marginHorizontal: 16,
        marginTop: 18,
        paddingVertical: 14,
        borderRadius: 16,
        alignItems: "center",
        backgroundColor: "#171F31",
    },
    resetButtonText: {
        color: "#D5DEEF",
        fontSize: 14,
        fontWeight: "700",
    },
    errorText: {
        color: "#FF8A8A",
        marginHorizontal: 16,
        marginTop: 10,
    },
});