import { useCallback, useEffect, useState } from "react";
import {
    ActivityIndicator,
    Modal,
    ScrollView,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { getWorkoutPostDetails, type SharedWorkoutSnapshot } from "../../api/posts";
import { useAuthStore } from "../../store/authStore";
import { createThemedStyles, colors, fonts, radii } from "../../styling/theme";

type Props = {
    visible: boolean;
    postId: string;
    onClose: () => void;
};

const formatNumber = (value: number, digits = 0) =>
    value.toLocaleString(undefined, { maximumFractionDigits: digits });

const formatSet = (set: SharedWorkoutSnapshot["exercises"][number]["sets"][number]) => {
    const parts: string[] = [];
    if (set.reps > 0) parts.push(`${set.reps} reps`);
    if (set.weight > 0) parts.push(`${formatNumber(set.weight, 1)} kg`);
    if (set.distanceKm > 0) parts.push(`${formatNumber(set.distanceKm, 2)} km`);
    if (set.durationMinutes > 0) parts.push(`${set.durationMinutes} min`);
    return parts.join(" · ") || "Completed";
};

export default function WorkoutPostDetailsModal({ visible, postId, onClose }: Props) {
    const token = useAuthStore((state) => state.accessToken);
    const [workout, setWorkout] = useState<SharedWorkoutSnapshot | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!token || !visible) return;
        setLoading(true);
        setError(null);
        try {
            const response = await getWorkoutPostDetails(token, postId);
            setWorkout(response.workout);
        } catch (loadError) {
            setError(loadError instanceof Error ? loadError.message : "Could not load workout log");
        } finally {
            setLoading(false);
        }
    }, [postId, token, visible]);

    useEffect(() => {
        if (visible) {
            void load();
        } else {
            setWorkout(null);
            setError(null);
        }
    }, [load, visible]);

    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
            <View style={styles.backdrop}>
                <TouchableOpacity style={styles.dismissArea} activeOpacity={1} onPress={onClose} />
                <View style={styles.sheet}>
                    <View style={styles.handle} />
                    <View style={styles.header}>
                        <View style={styles.headerCopy}>
                            <Text style={styles.eyebrow}>Shared workout</Text>
                            <Text style={styles.title}>Workout log</Text>
                        </View>
                        <TouchableOpacity style={styles.closeButton} onPress={onClose}>
                            <Ionicons name="close" size={22} color={colors.text} />
                        </TouchableOpacity>
                    </View>

                    {loading ? (
                        <View style={styles.centerState}>
                            <ActivityIndicator color={colors.accent} />
                        </View>
                    ) : error ? (
                        <View style={styles.centerState}>
                            <Text style={styles.errorText}>{error}</Text>
                            <TouchableOpacity style={styles.retryButton} onPress={() => void load()}>
                                <Text style={styles.retryText}>Try again</Text>
                            </TouchableOpacity>
                        </View>
                    ) : workout ? (
                        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                            <View style={styles.summaryGrid}>
                                <View style={styles.summaryItem}>
                                    <Text style={styles.summaryLabel}>Time</Text>
                                    <Text style={styles.summaryValue}>{workout.durationMinutes} min</Text>
                                </View>
                                <View style={styles.summaryItem}>
                                    <Text style={styles.summaryLabel}>Volume</Text>
                                    <Text style={styles.summaryValue}>{formatNumber(workout.totalVolume, 1)} kg</Text>
                                </View>
                                <View style={styles.summaryItem}>
                                    <Text style={styles.summaryLabel}>Calories</Text>
                                    <View style={styles.summaryValueRow}>
                                        <Ionicons name="flame" size={18} color="#F5C542" />
                                        <Text style={styles.summaryValue}>{formatNumber(workout.caloriesBurned)}</Text>
                                    </View>
                                </View>
                                <View style={styles.summaryItem}>
                                    <Text style={styles.summaryLabel}>Exercises</Text>
                                    <Text style={styles.summaryValue}>{workout.completedExerciseCount}</Text>
                                </View>
                            </View>

                            {workout.exercises.map((exercise) => (
                                <View key={exercise.id} style={styles.exerciseCard}>
                                    <View style={styles.exerciseHeader}>
                                        <View style={styles.exerciseCopy}>
                                            <Text style={styles.exerciseTitle}>{exercise.title}</Text>
                                            <Text style={styles.exerciseMuscle}>{exercise.targetMuscle || "Workout"}</Text>
                                        </View>
                                        <Text style={styles.exerciseCount}>{exercise.sets.length} sets</Text>
                                    </View>
                                    {exercise.sets.map((set) => (
                                        <View key={set.id} style={styles.setRow}>
                                            <Text style={styles.setNumber}>SET {set.setNumber}</Text>
                                            <Text style={styles.setValue}>{formatSet(set)}</Text>
                                        </View>
                                    ))}
                                </View>
                            ))}

                            {workout.muscleGroups.length > 0 ? (
                                <View style={styles.muscleCard}>
                                    <Text style={styles.sectionTitle}>Muscle summary</Text>
                                    <View style={styles.muscleList}>
                                        {workout.muscleGroups.map((muscle) => (
                                            <View key={muscle.name} style={styles.musclePill}>
                                                <Text style={styles.muscleText}>
                                                    {muscle.name} · {formatNumber(muscle.sets, 1)} sets
                                                </Text>
                                            </View>
                                        ))}
                                    </View>
                                </View>
                            ) : null}

                            {workout.totalDistanceKm > 0 || workout.totalCardioMinutes > 0 ? (
                                <View style={styles.cardioCard}>
                                    <Ionicons name="walk-outline" size={20} color={colors.accent} />
                                    <Text style={styles.cardioText}>
                                        {formatNumber(workout.totalDistanceKm, 2)} km · {workout.totalCardioMinutes} cardio min
                                    </Text>
                                </View>
                            ) : null}
                        </ScrollView>
                    ) : null}
                </View>
            </View>
        </Modal>
    );
}

const styles = createThemedStyles((colors) => ({
    backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.62)" },
    dismissArea: { flex: 1 },
    sheet: { maxHeight: "88%", minHeight: "60%", backgroundColor: colors.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderColor: colors.border },
    handle: { width: 44, height: 4, borderRadius: 999, alignSelf: "center", marginTop: 10, backgroundColor: colors.border },
    header: { minHeight: 70, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: colors.border },
    headerCopy: { flex: 1, minWidth: 0 },
    eyebrow: { color: colors.accent, fontFamily: fonts.labelStrong, fontSize: 9, textTransform: "uppercase", letterSpacing: 0.8 },
    title: { marginTop: 3, color: colors.text, fontFamily: fonts.heading, fontSize: 19 },
    closeButton: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
    centerState: { minHeight: 300, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 },
    errorText: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: 13, textAlign: "center" },
    retryButton: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: radii.button, backgroundColor: colors.accentSoft },
    retryText: { color: colors.accent, fontFamily: fonts.labelStrong, fontSize: 12 },
    content: { padding: 16, paddingBottom: 34, gap: 14 },
    summaryGrid: { flexDirection: "row", alignItems: "flex-end", gap: 12, paddingVertical: 6 },
    summaryItem: { flex: 1, minWidth: 0 },
    summaryValueRow: { flexDirection: "row", alignItems: "center", gap: 4 },
    summaryValue: { marginTop: 5, color: colors.text, fontFamily: fonts.body, fontSize: 16, lineHeight: 21 },
    summaryLabel: { color: colors.textTertiary, fontFamily: fonts.body, fontSize: 11 },
    exerciseCard: { borderWidth: 1, borderColor: colors.border, borderRadius: radii.card, backgroundColor: colors.homeCardSurface, overflow: "hidden" },
    exerciseHeader: { padding: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
    exerciseCopy: { flex: 1, minWidth: 0 },
    exerciseTitle: { color: colors.text, fontFamily: fonts.heading, fontSize: 15 },
    exerciseMuscle: { marginTop: 3, color: colors.textSecondary, fontFamily: fonts.body, fontSize: 10 },
    exerciseCount: { color: colors.accent, fontFamily: fonts.labelStrong, fontSize: 10 },
    setRow: { minHeight: 42, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: colors.borderSoft },
    setNumber: { color: colors.textSecondary, fontFamily: fonts.labelStrong, fontSize: 9 },
    setValue: { flex: 1, marginLeft: 12, color: colors.text, fontFamily: fonts.body, fontSize: 12, textAlign: "right" },
    muscleCard: { padding: 14, borderWidth: 1, borderColor: colors.border, borderRadius: radii.card, backgroundColor: colors.surface },
    sectionTitle: { color: colors.text, fontFamily: fonts.heading, fontSize: 14 },
    muscleList: { marginTop: 10, flexDirection: "row", flexWrap: "wrap", gap: 7 },
    musclePill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.accentBorder },
    muscleText: { color: colors.accent, fontFamily: fonts.labelStrong, fontSize: 9 },
    cardioCard: { minHeight: 52, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 10, borderRadius: radii.input, backgroundColor: colors.accentSoft },
    cardioText: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 12 },
}));
