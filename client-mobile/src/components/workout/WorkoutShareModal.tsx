import { useEffect, useState } from "react";
import {
    ActivityIndicator,
    Image,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import type { CompletedWorkoutSession } from "../../api/workout";
import type { CreateActionImage } from "../ui/CreateActionCard";
import { createThemedStyles, colors, fonts, radii } from "../../styling/theme";

type Props = {
    visible: boolean;
    session: CompletedWorkoutSession | null;
    loading: boolean;
    error?: string | null;
    onClose: () => void;
    onShare: (caption: string, image: CreateActionImage | null) => void | Promise<void>;
};

const formatValue = (value: number, digits = 0) =>
    value.toLocaleString(undefined, { maximumFractionDigits: digits });

export default function WorkoutShareModal({
    visible,
    session,
    loading,
    error,
    onClose,
    onShare,
}: Props) {
    const [caption, setCaption] = useState("");
    const [image, setImage] = useState<CreateActionImage | null>(null);

    useEffect(() => {
        if (!visible) {
            setCaption("");
            setImage(null);
        }
    }, [visible]);

    const pickImage = async () => {
        const ImagePicker = await import("expo-image-picker");
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) return;

        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            quality: 0.8,
            base64: true,
        });
        const asset = result.assets?.[0];
        if (result.canceled || !asset?.uri || !asset.base64) return;

        setImage({
            uri: asset.uri,
            base64: asset.base64,
            mimeType: asset.mimeType,
        });
    };

    const snapshot = session?.snapshot;
    const completedExerciseCount = snapshot?.exercises.filter((exercise) =>
        exercise.sets.some((set) => set.completed)
    ).length ?? 0;

    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
            <KeyboardAvoidingView
                style={styles.backdrop}
                behavior={Platform.OS === "ios" ? "padding" : undefined}
            >
                <TouchableOpacity
                    style={styles.dismissArea}
                    activeOpacity={1}
                    onPress={loading ? undefined : onClose}
                />
                <View style={styles.sheet}>
                    <View style={styles.handle} />
                    <View style={styles.header}>
                        <View>
                            <Text style={styles.eyebrow}>Workout complete</Text>
                            <Text style={styles.title}>Share to your feed</Text>
                        </View>
                        <TouchableOpacity
                            style={styles.closeButton}
                            accessibilityRole="button"
                            accessibilityLabel="Not now"
                            disabled={loading}
                            onPress={onClose}
                        >
                            <Ionicons name="close" size={22} color={colors.text} />
                        </TouchableOpacity>
                    </View>

                    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                        <View style={styles.previewCard}>
                            <Text style={styles.workoutTitle} numberOfLines={2}>
                                {snapshot?.title ?? "Completed workout"}
                            </Text>
                            <View style={styles.metricsRow}>
                                <View style={styles.metric}>
                                    <Text style={styles.metricValue}>{formatValue(session?.caloriesBurned ?? 0)}</Text>
                                    <Text style={styles.metricLabel}>KCAL</Text>
                                </View>
                                <View style={styles.metric}>
                                    <Text style={styles.metricValue}>{formatValue(session?.totalVolume ?? 0, 1)}</Text>
                                    <Text style={styles.metricLabel}>KG VOLUME</Text>
                                </View>
                                <View style={styles.metric}>
                                    <Text style={styles.metricValue}>{completedExerciseCount}</Text>
                                    <Text style={styles.metricLabel}>EXERCISES</Text>
                                </View>
                            </View>
                        </View>

                        <View>
                            <View style={styles.inputHeader}>
                                <Text style={styles.inputLabel}>Add a caption</Text>
                                <Text style={styles.counter}>{caption.length}/500</Text>
                            </View>
                            <TextInput
                                value={caption}
                                onChangeText={setCaption}
                                maxLength={500}
                                multiline
                                placeholder="How did this workout feel?"
                                placeholderTextColor={colors.textSecondary}
                                style={styles.captionInput}
                                editable={!loading}
                            />
                        </View>

                        {image ? (
                            <View style={styles.imagePreviewWrap}>
                                <Image source={{ uri: image.uri }} style={styles.imagePreview} />
                                <TouchableOpacity
                                    style={styles.removeImageButton}
                                    accessibilityRole="button"
                                    accessibilityLabel="Remove photo"
                                    disabled={loading}
                                    onPress={() => setImage(null)}
                                >
                                    <Ionicons name="close" size={18} color="#FFFFFF" />
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <TouchableOpacity
                                style={styles.photoButton}
                                accessibilityRole="button"
                                disabled={loading}
                                onPress={() => void pickImage()}
                            >
                                <Ionicons name="image-outline" size={20} color={colors.accent} />
                                <View style={styles.photoCopy}>
                                    <Text style={styles.photoTitle}>Add a photo</Text>
                                    <Text style={styles.photoSubtitle}>Optional workout photo</Text>
                                </View>
                            </TouchableOpacity>
                        )}

                        {error ? <Text style={styles.errorText}>{error}</Text> : null}

                        <View style={styles.actions}>
                            <TouchableOpacity
                                style={styles.secondaryButton}
                                disabled={loading}
                                onPress={onClose}
                            >
                                <Text style={styles.secondaryButtonText}>Not now</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.primaryButton}
                                disabled={loading || !session}
                                onPress={() => void onShare(caption, image)}
                            >
                                {loading ? (
                                    <ActivityIndicator size="small" color={colors.onAccent} />
                                ) : (
                                    <>
                                        <Ionicons name="paper-plane-outline" size={17} color={colors.onAccent} />
                                        <Text style={styles.primaryButtonText}>Share to Feed</Text>
                                    </>
                                )}
                            </TouchableOpacity>
                        </View>
                    </ScrollView>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
}

const styles = createThemedStyles((colors) => ({
    backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.62)" },
    dismissArea: { flex: 1 },
    sheet: {
        maxHeight: "88%",
        backgroundColor: colors.background,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        borderWidth: 1,
        borderColor: colors.border,
    },
    handle: { width: 44, height: 4, borderRadius: 999, alignSelf: "center", marginTop: 10, backgroundColor: colors.border },
    header: { minHeight: 70, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: colors.border },
    eyebrow: { color: colors.accent, fontFamily: fonts.labelStrong, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.8 },
    title: { marginTop: 3, color: colors.text, fontFamily: fonts.heading, fontSize: 19 },
    closeButton: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
    content: { padding: 18, paddingBottom: 28, gap: 16 },
    previewCard: { padding: 16, gap: 14, borderWidth: 1, borderColor: colors.accentBorder, borderRadius: radii.card, backgroundColor: colors.accentSoft },
    workoutTitle: { color: colors.text, fontFamily: fonts.heading, fontSize: 17 },
    metricsRow: { flexDirection: "row", gap: 8 },
    metric: { flex: 1, alignItems: "center", paddingVertical: 9, borderRadius: radii.input, backgroundColor: colors.surfaceMuted },
    metricValue: { color: colors.text, fontFamily: fonts.heading, fontSize: 15 },
    metricLabel: { marginTop: 3, color: colors.textSecondary, fontFamily: fonts.labelStrong, fontSize: 8 },
    inputHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 7 },
    inputLabel: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 12 },
    counter: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: 10 },
    captionInput: { minHeight: 104, maxHeight: 160, padding: 13, borderWidth: 1, borderColor: colors.border, borderRadius: radii.input, backgroundColor: colors.surface, color: colors.text, fontFamily: fonts.body, fontSize: 14, textAlignVertical: "top" },
    photoButton: { minHeight: 62, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderStyle: "dashed", borderColor: colors.accentBorder, borderRadius: radii.input, backgroundColor: colors.surface },
    photoCopy: { flex: 1 },
    photoTitle: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 13 },
    photoSubtitle: { marginTop: 2, color: colors.textSecondary, fontFamily: fonts.body, fontSize: 10 },
    imagePreviewWrap: { position: "relative" },
    imagePreview: { width: "100%", aspectRatio: 1.6, borderRadius: radii.input, backgroundColor: colors.surfaceMuted },
    removeImageButton: { position: "absolute", top: 8, right: 8, width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.72)" },
    errorText: { color: colors.danger, fontFamily: fonts.body, fontSize: 12, textAlign: "center" },
    actions: { flexDirection: "row", gap: 10 },
    secondaryButton: { minHeight: 48, flex: 1, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border, borderRadius: radii.button, backgroundColor: colors.surface },
    secondaryButtonText: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 13 },
    primaryButton: { minHeight: 48, flex: 1.4, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, borderRadius: radii.button, backgroundColor: colors.accent },
    primaryButtonText: { color: colors.onAccent, fontFamily: fonts.labelStrong, fontSize: 13 },
}));
