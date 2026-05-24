import React, { useCallback, useEffect, useState } from "react";
import {
    View,
    Text,
    TouchableOpacity,
    ActivityIndicator,
    StyleSheet,
    TextInput,
    ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute } from "@react-navigation/native";

import { getWorkoutSplit, createWorkoutExercise, createWorkoutSet, finishWorkoutSession, WorkoutSplit } from "../api/workout";
import { useAuthStore } from "../store/authStore";
import { useWorkoutStore } from "../store/workoutStore";

type RouteParams = {
    splitId: string;
    splitTitle: string;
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
    const token = useAuthStore((state) => state.token);
    const { activeWorkout, resetActiveWorkout } = useWorkoutStore();

    const [split, setSplit] = useState<WorkoutSplit | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [secondsElapsed, setSecondsElapsed] = useState(0);
    const [exerciseDrafts, setExerciseDrafts] = useState<Record<string, { title: string; targetMuscle: string }>>({});
    const [setDrafts, setSetDrafts] = useState<Record<string, { reps: string; weight: string }>>({});
    const [newExerciseTitle, setNewExerciseTitle] = useState("");
    const [newExerciseMuscle, setNewExerciseMuscle] = useState("");

    const loadSplit = useCallback(async () => {
        if (!token) {
            setLoading(false);
            return;
        }

        try {
            setLoading(true);
            setError(null);
            const response = await getWorkoutSplit(token, params.splitId);
            if (response.success && response.split) {
                setSplit(response.split);
            } else {
                setSplit(null);
                setError(response.message || "Failed to load workout");
            }
        } catch (loadError) {
            console.error("Failed to load workout split:", loadError);
            setSplit(null);
            setError("Failed to load workout");
        } finally {
            setLoading(false);
        }
    }, [params.splitId, token]);

    useEffect(() => {
        loadSplit();
    }, [loadSplit]);

    useEffect(() => {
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
    }, [activeWorkout.startedAt]);

    const handleAddExercise = async () => {
        if (!token || !split) {
            return;
        }

        const title = newExerciseTitle.trim();
        if (!title) {
            setError("Enter an exercise title");
            return;
        }

        try {
            setSaving(true);
            const response = await createWorkoutExercise(token, split.id, {
                title,
                targetMuscle: newExerciseMuscle.trim(),
                orderIndex: split.exercises.length,
            });

            if (!response.success) {
                setError(response.message || "Failed to create exercise");
                return;
            }

            setNewExerciseTitle("");
            setNewExerciseMuscle("");
            await loadSplit();
        } catch (createError) {
            console.error("Failed to add exercise:", createError);
            setError("Failed to create exercise");
        } finally {
            setSaving(false);
        }
    };

    const handleAddSet = async (exercise: WorkoutSplit["exercises"][number]) => {
        if (!token) {
            return;
        }

        const draft = setDrafts[exercise.id] ?? { reps: "", weight: "" };
        const reps = Number(draft.reps);
        const weight = draft.weight.trim() ? Number(draft.weight) : 0;

        if (!Number.isFinite(reps) || reps <= 0) {
            setError("Enter valid reps");
            return;
        }

        if (Number.isNaN(weight) || weight < 0) {
            setError("Enter valid weight");
            return;
        }

        try {
            setSaving(true);
            const response = await createWorkoutSet(token, exercise.id, {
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
                [exercise.id]: { reps: "", weight: "" },
            }));
            await loadSplit();
        } catch (createError) {
            console.error("Failed to add set:", createError);
            setError("Failed to create set");
        } finally {
            setSaving(false);
        }
    };

    const handleFinish = async () => {
        if (!token || !activeWorkout.sessionId) {
            resetActiveWorkout();
            navigation.goBack();
            return;
        }

        try {
            setSaving(true);
            const durationMinutes = Math.max(0, Math.round(secondsElapsed / 60));
            await finishWorkoutSession(token, activeWorkout.sessionId, durationMinutes);
            resetActiveWorkout();
            navigation.goBack();
        } catch (finishError) {
            console.error("Failed to finish workout:", finishError);
            setError("Failed to finish workout");
        } finally {
            setSaving(false);
        }
    };

    const totalSets = split?.exercises.reduce((count, exercise) => count + exercise.sets.length, 0) ?? 0;
    const totalVolume = split?.exercises.reduce((volume, exercise) => {
        return (
            volume +
            exercise.sets.reduce((setVolume, set) => setVolume + set.reps * set.weight, 0)
        );
    }, 0) ?? 0;

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity style={styles.headerIconBtn} onPress={() => navigation.goBack()}>
                    <Ionicons name="chevron-down" size={24} color="#F5F7FF" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Log Workout</Text>
                <TouchableOpacity
                    style={[styles.finishBtn, saving && { opacity: 0.75 }]}
                    onPress={handleFinish}
                    disabled={saving}
                >
                    <Text style={styles.finishBtnText}>Finish</Text>
                </TouchableOpacity>
            </View>

            <View style={styles.statsRow}>
                <View style={styles.statCard}>
                    <Text style={styles.statLabel}>Duration</Text>
                    <Text style={styles.statValue}>{formatDuration(secondsElapsed)}</Text>
                </View>
                <View style={styles.statCard}>
                    <Text style={styles.statLabel}>Volume</Text>
                    <Text style={styles.statValue}>{totalVolume} kg</Text>
                </View>
                <View style={styles.statCard}>
                    <Text style={styles.statLabel}>Sets</Text>
                    <Text style={styles.statValue}>{totalSets}</Text>
                </View>
                <View style={styles.bodiesCard}>
                    <Ionicons name="fitness" size={28} color="#E8EDF3" />
                    <Ionicons name="fitness" size={28} color="#E8EDF3" />
                </View>
            </View>

            {loading ? (
                <ActivityIndicator color="#C8FF4D" style={{ marginTop: 24 }} />
            ) : error ? (
                <Text style={styles.errorText}>{error}</Text>
            ) : (
                <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
                    <View style={styles.activeBadge}>
                        <Text style={styles.activeBadgeLabel}>Active Split</Text>
                        <Text style={styles.activeBadgeTitle}>{split?.title ?? params.splitTitle}</Text>
                        <Text style={styles.activeBadgeSubtitle}>{split?.description ?? "Workout in progress"}</Text>
                    </View>

                    {split?.exercises.map((exercise) => (
                        <View key={exercise.id} style={styles.exerciseCard}>
                            <View style={styles.exerciseTopRow}>
                                <View style={styles.exerciseAvatar}>
                                    <Text style={styles.exerciseAvatarText}>W</Text>
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.exerciseTitle}>{exercise.title}</Text>
                                    <Text style={styles.exerciseSubtitle}>
                                        {exercise.targetMuscle || "Add target muscle"}
                                    </Text>
                                </View>
                                <TouchableOpacity style={styles.menuBtn}>
                                    <Ionicons name="ellipsis-vertical" size={18} color="#F5F7FF" />
                                </TouchableOpacity>
                            </View>

                            <Text style={styles.notesText}>Add notes here...</Text>

                            <View style={styles.restRow}>
                                <Ionicons name="stopwatch-outline" size={18} color="#1E90FF" />
                                <Text style={styles.restText}>Rest Timer: OFF</Text>
                            </View>

                            <View style={styles.setHeaderRow}>
                                <Text style={styles.setHeaderCell}>SET</Text>
                                <Text style={styles.setHeaderCell}>PREVIOUS</Text>
                                <Text style={styles.setHeaderCell}>WEIGHT</Text>
                                <Text style={styles.setHeaderCell}>REPS</Text>
                                <Text style={styles.setHeaderCheck}>✓</Text>
                            </View>

                            {exercise.sets.map((set, index) => (
                                <View key={set.id} style={[styles.setRow, index % 2 === 1 && styles.setRowAlt]}>
                                    <Text style={styles.setCell}>{set.setNumber}</Text>
                                    <Text style={styles.setCell}>x {set.reps}</Text>
                                    <Text style={styles.setCell}>{set.weight}kg</Text>
                                    <Text style={styles.setCell}>{set.reps}</Text>
                                    <View style={styles.checkCircle}>
                                        <Ionicons name="checkmark" size={18} color="#FFF" />
                                    </View>
                                </View>
                            ))}

                            <View style={styles.addSetRow}>
                                <TextInput
                                    value={setDrafts[exercise.id]?.reps ?? ""}
                                    onChangeText={(text) =>
                                        setSetDrafts((prev) => ({
                                            ...prev,
                                            [exercise.id]: {
                                                reps: text,
                                                weight: prev[exercise.id]?.weight ?? "",
                                            },
                                        }))
                                    }
                                    placeholder="Reps"
                                    placeholderTextColor="#7586a8"
                                    keyboardType="numeric"
                                    style={[styles.inlineInput, styles.setInput]}
                                />
                                <TextInput
                                    value={setDrafts[exercise.id]?.weight ?? ""}
                                    onChangeText={(text) =>
                                        setSetDrafts((prev) => ({
                                            ...prev,
                                            [exercise.id]: {
                                                reps: prev[exercise.id]?.reps ?? "",
                                                weight: text,
                                            },
                                        }))
                                    }
                                    placeholder="Weight"
                                    placeholderTextColor="#7586a8"
                                    keyboardType="numeric"
                                    style={[styles.inlineInput, styles.setInput]}
                                />
                                <TouchableOpacity
                                    activeOpacity={0.86}
                                    style={styles.addSetButton}
                                    onPress={() => handleAddSet(exercise)}
                                >
                                    <Text style={styles.addSetButtonText}>+ Add Set</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    ))}

                    <View style={styles.addExerciseCard}>
                        <Text style={styles.addExerciseTitle}>Add Exercise</Text>
                        <TextInput
                            value={newExerciseTitle}
                            onChangeText={setNewExerciseTitle}
                            placeholder="Exercise name"
                            placeholderTextColor="#7586a8"
                            style={styles.inlineInput}
                        />
                        <TextInput
                            value={newExerciseMuscle}
                            onChangeText={setNewExerciseMuscle}
                            placeholder="Target muscle"
                            placeholderTextColor="#7586a8"
                            style={styles.inlineInput}
                        />
                        <TouchableOpacity
                            activeOpacity={0.86}
                            style={styles.addExerciseButton}
                            onPress={handleAddExercise}
                        >
                            <Text style={styles.addExerciseButtonText}>Add Exercise</Text>
                        </TouchableOpacity>
                    </View>
                </ScrollView>
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: "#050505",
    },
    header: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: "#141414",
    },
    headerIconBtn: {
        width: 42,
        height: 42,
        borderRadius: 21,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#1D1D1D",
    },
    headerTitle: {
        color: "#F5F7FF",
        fontSize: 22,
        fontWeight: "700",
        flex: 1,
        marginLeft: 12,
    },
    finishBtn: {
        backgroundColor: "#1E90FF",
        paddingHorizontal: 18,
        paddingVertical: 12,
        borderRadius: 12,
    },
    finishBtnText: {
        color: "#0B1118",
        fontSize: 18,
        fontWeight: "800",
    },
    statsRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingHorizontal: 16,
        paddingVertical: 18,
        borderBottomWidth: 1,
        borderBottomColor: "rgba(255,255,255,0.08)",
    },
    statCard: {
        flex: 1,
    },
    statLabel: {
        color: "#E8EDF3",
        fontSize: 14,
        marginBottom: 6,
    },
    statValue: {
        color: "#FFFFFF",
        fontSize: 22,
        fontWeight: "500",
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
        backgroundColor: "#0F151D",
        borderRadius: 18,
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.08)",
        padding: 16,
    },
    activeBadgeLabel: {
        color: "#7586a8",
        fontSize: 12,
        textTransform: "uppercase",
        letterSpacing: 0.8,
        marginBottom: 4,
    },
    activeBadgeTitle: {
        color: "#F5F7FF",
        fontSize: 20,
        fontWeight: "800",
        marginBottom: 2,
    },
    activeBadgeSubtitle: {
        color: "#9BACD3",
        fontSize: 13,
    },
    exerciseCard: {
        marginHorizontal: 16,
        marginBottom: 14,
        backgroundColor: "#0A0A0A",
        borderRadius: 18,
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.08)",
        padding: 16,
    },
    exerciseTopRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginBottom: 10,
    },
    exerciseAvatar: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: "#FFFFFF",
        alignItems: "center",
        justifyContent: "center",
    },
    exerciseAvatarText: {
        color: "#0A0A0A",
        fontWeight: "900",
    },
    exerciseTitle: {
        color: "#FFFFFF",
        fontSize: 24,
        fontWeight: "800",
    },
    exerciseSubtitle: {
        color: "#E0E0E0",
        fontSize: 14,
        marginTop: 4,
    },
    menuBtn: {
        width: 36,
        height: 36,
        alignItems: "center",
        justifyContent: "center",
    },
    notesText: {
        color: "#F1F1F1",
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
        color: "#F1F1F1",
        fontSize: 16,
    },
    setHeaderRow: {
        flexDirection: "row",
        alignItems: "center",
        paddingBottom: 10,
    },
    setHeaderCell: {
        color: "#F1F1F1",
        fontSize: 13,
        fontWeight: "700",
        flex: 1,
    },
    setHeaderCheck: {
        color: "#F1F1F1",
        width: 30,
        textAlign: "center",
        fontWeight: "800",
    },
    setRow: {
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: 14,
        borderTopWidth: 1,
        borderTopColor: "rgba(255,255,255,0.06)",
    },
    setRowAlt: {
        backgroundColor: "rgba(255,255,255,0.03)",
    },
    setCell: {
        color: "#FFFFFF",
        flex: 1,
        fontSize: 16,
        fontWeight: "700",
    },
    checkCircle: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: "#7F8A98",
        alignItems: "center",
        justifyContent: "center",
    },
    addSetRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginTop: 14,
    },
    inlineInput: {
        flex: 1,
        backgroundColor: "#09101A",
        borderWidth: 1,
        borderColor: "#22304A",
        color: "#F5F7FF",
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 14,
    },
    setInput: {
        flexBasis: 84,
        flexGrow: 1,
    },
    addSetButton: {
        backgroundColor: "#1D1D1D",
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 12,
    },
    addSetButtonText: {
        color: "#F5F7FF",
        fontWeight: "800",
    },
    addExerciseCard: {
        marginHorizontal: 16,
        marginTop: 6,
        marginBottom: 20,
        backgroundColor: "#0F151D",
        borderRadius: 18,
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.08)",
        padding: 16,
        gap: 10,
    },
    addExerciseTitle: {
        color: "#F5F7FF",
        fontSize: 18,
        fontWeight: "800",
    },
    addExerciseButton: {
        backgroundColor: "#1E90FF",
        borderRadius: 12,
        alignItems: "center",
        justifyContent: "center",
        paddingVertical: 14,
    },
    addExerciseButtonText: {
        color: "#0B1118",
        fontSize: 15,
        fontWeight: "800",
    },
    errorText: {
        color: "#FF8A8A",
        marginHorizontal: 16,
        marginTop: 10,
    },
});
