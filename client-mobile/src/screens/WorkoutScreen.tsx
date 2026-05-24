import React, { useCallback, useState } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet, Modal } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";

import TopNavbar from "../components/TopNavbar";
import SmoothScrollView from "../components/ui/SmoothScrollView";
import CreateActionCard from "../components/ui/CreateActionCard";
import { useAuthStore } from "../store/authStore";
import { useWorkoutStore } from "../store/workoutStore";
import { getWorkoutSplits, startWorkoutSession, WorkoutSplit, createWorkoutSplit, deleteWorkoutSplit } from "../api/workout";

export default function WorkoutScreen() {
    const token = useAuthStore((state) => state.token);
    const { activeWorkout, setActiveWorkout, resetActiveWorkout } = useWorkoutStore();
    const [splits, setSplits] = useState<WorkoutSplit[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [pendingDeleteSplit, setPendingDeleteSplit] = useState<WorkoutSplit | null>(null);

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

    useFocusEffect(
        useCallback(() => {
            loadSplits();
        }, [loadSplits])
    );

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
            console.error("Failed to start routine:", startError);
        }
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
            setLoading(true);
            const response = await createWorkoutSplit(token, {
                title: splitTitle,
                description: description.trim(),
            });

            if (!response.success || !response.splitId) {
                setError(response.message || "Failed to create split");
                return;
            }

            await loadSplits();
        } catch (createError) {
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

        try {
            setLoading(true);
            const response = await deleteWorkoutSplit(token, pendingDeleteSplit.id);
            if (response.success) {
                if (activeWorkout.splitId === pendingDeleteSplit.id) {
                    resetActiveWorkout();
                }
                await loadSplits();
                setPendingDeleteSplit(null);
            } else {
                setError(response.message || "Failed to delete split");
            }
        } catch (deleteError) {
            console.error("Failed to delete split:", deleteError);
            setError("Failed to delete split");
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.backgroundGlowTop} />
            <View style={styles.backgroundGlowLeft} />
            <SmoothScrollView contentContainerStyle={styles.scrollContent}>
                <TopNavbar />

                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>Splits</Text>
                    <Text style={styles.sectionSubtitle}>{splits.length} splits</Text>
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
                ) : (
                    <View style={styles.routineList}>
                        {splits.map((split) => (
                            <View key={split.id} style={styles.routineCard}>
                                <View style={styles.routineTopRow}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.routineTitle}>{split.title}</Text>
                                        <Text style={styles.routineDescription}>{split.description}</Text>
                                    </View>

                                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                                        <TouchableOpacity
                                            onPress={() => setPendingDeleteSplit(split)}
                                            style={styles.moreButton}
                                        >
                                            <Ionicons name="trash-outline" size={18} color="#FF6B6B" />
                                        </TouchableOpacity>
                                    </View>
                                </View>

                                <Text style={styles.exerciseSummary}>
                                    {split.exercises.map((exercise) => exercise.title).join(", ")}
                                </Text>

                                <TouchableOpacity
                                    activeOpacity={0.86}
                                    style={styles.routineButton}
                                    onPress={() => handleStartRoutine(split)}
                                >
                                    <Text style={styles.routineButtonText}>Start Split</Text>
                                </TouchableOpacity>
                            </View>
                        ))}
                    </View>
                )}

                <TouchableOpacity
                    activeOpacity={0.8}
                    style={styles.resetButton}
                    onPress={resetActiveWorkout}
                >
                    <Text style={styles.resetButtonText}>Reset Active Workout</Text>
                </TouchableOpacity>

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
        width: 220,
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
    headerCard: {
        marginHorizontal: 16,
        marginTop: 12,
        padding: 18,
        borderRadius: 24,
        backgroundColor: "#0E1526",
        borderWidth: 1,
        borderColor: "#1D2A42",
    },
    headerTitle: {
        color: "#F5F7FF",
        fontSize: 34,
        fontWeight: "900",
        marginBottom: 8,
    },
    headerCopy: {
        color: "#9BACD3",
        fontSize: 14,
        lineHeight: 20,
        marginBottom: 14,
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
    },
    routineTopRow: {
        flexDirection: "row",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: 12,
        marginBottom: 8,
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
        marginBottom: 14,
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