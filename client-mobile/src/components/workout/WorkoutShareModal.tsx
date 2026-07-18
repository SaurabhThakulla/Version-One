import { useEffect, useState } from "react";
import {
    ActivityIndicator,
    Image,
    ScrollView,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { ImagePickerResult } from "expo-image-picker";

import type { CompletedWorkoutSession } from "../../api/workout";
import type { CreateActionImage } from "../ui/CreateActionCard";
import { createThemedStyles, colors, fonts, radii } from "../../styling/theme";
import SequencedBottomSheetModal from "../ui/SequencedBottomSheetModal";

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
    const [showPhotoSources, setShowPhotoSources] = useState(false);
    const [photoError, setPhotoError] = useState<string | null>(null);

    useEffect(() => {
        if (!visible) {
            setCaption("");
            setImage(null);
            setShowPhotoSources(false);
            setPhotoError(null);
        }
    }, [visible]);

    const setPickedImage = (result: ImagePickerResult) => {
        const asset = result.assets?.[0];
        if (result.canceled || !asset?.uri || !asset.base64) return;

        setImage({
            uri: asset.uri,
            base64: asset.base64,
            mimeType: asset.mimeType,
        });
    };

    const pickImageFromGallery = async () => {
        const ImagePicker = await import("expo-image-picker");
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
            setPhotoError("Allow photo access to choose a workout photo from your gallery.");
            return;
        }

        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            quality: 0.8,
            base64: true,
        });
        setPickedImage(result);
        if (!result.canceled) {
            setShowPhotoSources(false);
            setPhotoError(null);
        }
    };

    const takePhoto = async () => {
        const ImagePicker = await import("expo-image-picker");
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
            setPhotoError("Allow camera access to take a workout photo.");
            return;
        }

        const result = await ImagePicker.launchCameraAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            quality: 0.8,
            base64: true,
        });
        setPickedImage(result);
        if (!result.canceled) {
            setShowPhotoSources(false);
            setPhotoError(null);
        }
    };

    const snapshot = session?.snapshot;
    const completedExerciseCount = snapshot?.exercises.filter((exercise) =>
        exercise.sets.some((set) => set.completed)
    ).length ?? 0;

    return (
        <SequencedBottomSheetModal
            visible={visible}
            onClose={onClose}
            sheetStyle={styles.sheet}
            dismissOnBackdropPress={!loading}
            avoidKeyboard
        >
            {(closeSheet) => (
                <>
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
                            onPress={closeSheet}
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
                        ) : showPhotoSources ? (
                            <View style={styles.photoSourceCard}>
                                <View style={styles.photoSourceHeader}>
                                    <View>
                                        <Text style={styles.photoSourceTitle}>Add a photo</Text>
                                        <Text style={styles.photoSourceSubtitle}>Choose a photo source</Text>
                                    </View>
                                    <TouchableOpacity
                                        style={styles.photoSourceClose}
                                        accessibilityRole="button"
                                        accessibilityLabel="Close photo options"
                                        disabled={loading}
                                        onPress={() => {
                                            setShowPhotoSources(false);
                                            setPhotoError(null);
                                        }}
                                    >
                                        <Ionicons name="close" size={19} color={colors.textSecondary} />
                                    </TouchableOpacity>
                                </View>
                                <View style={styles.photoSourceActions}>
                                    <TouchableOpacity
                                        style={styles.photoSourceButton}
                                        accessibilityRole="button"
                                        accessibilityLabel="Take photo with camera"
                                        disabled={loading}
                                        onPress={() => void takePhoto()}
                                    >
                                        <View style={styles.photoSourceIcon}>
                                            <Ionicons name="camera-outline" size={22} color={colors.accent} />
                                        </View>
                                        <Text style={styles.photoSourceButtonText}>Camera</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.photoSourceButton}
                                        accessibilityRole="button"
                                        accessibilityLabel="Choose photo from gallery"
                                        disabled={loading}
                                        onPress={() => void pickImageFromGallery()}
                                    >
                                        <View style={styles.photoSourceIcon}>
                                            <Ionicons name="images-outline" size={22} color={colors.accent} />
                                        </View>
                                        <Text style={styles.photoSourceButtonText}>Gallery</Text>
                                    </TouchableOpacity>
                                </View>
                                {photoError ? <Text style={styles.photoErrorText}>{photoError}</Text> : null}
                            </View>
                        ) : (
                            <TouchableOpacity
                                style={styles.photoButton}
                                accessibilityRole="button"
                                accessibilityLabel="Add a workout photo"
                                disabled={loading}
                                onPress={() => {
                                    setPhotoError(null);
                                    setShowPhotoSources(true);
                                }}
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
                                onPress={closeSheet}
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
                </>
            )}
        </SequencedBottomSheetModal>
    );
}

const styles = createThemedStyles((colors) => ({
    sheet: {
        width: "100%",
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
    photoSourceCard: { padding: 14, gap: 12, borderWidth: 1, borderColor: colors.accentBorder, borderRadius: radii.input, backgroundColor: colors.surface },
    photoSourceHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    photoSourceTitle: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 14 },
    photoSourceSubtitle: { marginTop: 2, color: colors.textSecondary, fontFamily: fonts.body, fontSize: 10 },
    photoSourceClose: { width: 34, height: 34, alignItems: "center", justifyContent: "center", borderRadius: 17, backgroundColor: colors.surfaceMuted },
    photoSourceActions: { flexDirection: "row", gap: 10 },
    photoSourceButton: { minHeight: 78, flex: 1, alignItems: "center", justifyContent: "center", gap: 7, borderWidth: 1, borderColor: colors.border, borderRadius: radii.input, backgroundColor: colors.surfaceMuted },
    photoSourceIcon: { width: 38, height: 38, alignItems: "center", justifyContent: "center", borderRadius: 19, backgroundColor: colors.accentSoft },
    photoSourceButtonText: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 12 },
    photoErrorText: { color: colors.danger, fontFamily: fonts.body, fontSize: 11, textAlign: "center" },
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
