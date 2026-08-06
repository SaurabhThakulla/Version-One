import { useMemo, useState } from "react";
import {
    ActivityIndicator,
    Image,
    ImageBackground,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StatusBar,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import axios from "axios";

import AvatarWithFrame from "../../components/profile/AvatarWithFrame";
import TopToast from "../../components/TopToast";
import type { ProfileImagePayload } from "../../api/profile";
import { useProfileQuery } from "../../hooks/queries/useProfileQuery";
import { useProfileFramesQuery } from "../../hooks/queries/useShopQuery";
import {
    useEquipProfileFrameMutation,
    useRemoveProfileAvatarMutation,
    useUpdateProfileMutation,
    useUploadProfileAvatarMutation,
    useUploadProfileBannerMutation,
} from "../../hooks/mutations/useProfileMutation";
import { colors, getStatusBarStyle } from "../../styling/theme";
import { styles } from "../../styling/Page/editProfileStyles";

const MIN_USERNAME_LENGTH = 3;
const MAX_USERNAME_LENGTH = 30;

const getInitials = (name: string) => name.trim().slice(0, 2).toUpperCase() || "AU";

const isValidEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

// Matches AVATAR_SIZE in editProfileStyles.ts minus the ring's border width,
// so the frame artwork (which scales off this size) lines up with the ring
// drawn around it.
const AVATAR_INNER_SIZE = 96;

const getMutationMessage = (error: unknown, fallback: string) => {
    if (axios.isAxiosError<{ message?: string }>(error)) {
        return error.response?.data?.message ?? fallback;
    }

    return error instanceof Error ? error.message : fallback;
};

export default function EditProfileScreen() {
    const navigation = useNavigation();
    const insets = useSafeAreaInsets();
    const profileQuery = useProfileQuery();
    const profile = profileQuery.data?.profile ?? null;

    const updateProfileMutation = useUpdateProfileMutation();
    const uploadAvatarMutation = useUploadProfileAvatarMutation();
    const removeAvatarMutation = useRemoveProfileAvatarMutation();
    const uploadBannerMutation = useUploadProfileBannerMutation();
    const equipFrameMutation = useEquipProfileFrameMutation();
    const framesQuery = useProfileFramesQuery(true);

    // Null until first edit, so the fields follow the query while it resolves
    // instead of locking in an empty string.
    const [nameDraft, setNameDraft] = useState<string | null>(null);
    const [emailDraft, setEmailDraft] = useState<string | null>(null);
    const [focusedField, setFocusedField] = useState<"name" | "email" | null>(null);
    const [hasSubmitted, setHasSubmitted] = useState(false);
    const [toastMsg, setToastMsg] = useState<string | null>(null);

    const name = nameDraft ?? profile?.username ?? "";
    const email = emailDraft ?? profile?.email ?? "";

    const ownedFrames = useMemo(
        () => (framesQuery.data?.frames ?? []).filter((frame) => frame.owned),
        [framesQuery.data]
    );

    const nameError = name.trim().length < MIN_USERNAME_LENGTH
        ? `At least ${MIN_USERNAME_LENGTH} characters.`
        : null;
    const emailError = !isValidEmail(email.trim()) ? "Enter a valid email." : null;

    const isUploading =
        uploadAvatarMutation.isPending ||
        removeAvatarMutation.isPending ||
        uploadBannerMutation.isPending ||
        equipFrameMutation.isPending;
    const isSaving = updateProfileMutation.isPending;
    const isBusy = isSaving || isUploading;

    // Photos and frames apply instantly, so only the text form is "unsaved".
    const hasFormChanges =
        name.trim() !== (profile?.username ?? "") ||
        email.trim() !== (profile?.email ?? "");

    const pickImage = async (
        aspect: [number, number],
        onPicked: (payload: ProfileImagePayload) => Promise<void>
    ) => {
        if (isBusy) return;

        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
            setToastMsg("Photo library permission is required.");
            return;
        }

        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ["images"],
            allowsEditing: true,
            aspect,
            quality: 0.88,
            base64: true,
        });
        if (result.canceled) return;

        const asset = result.assets[0];
        if (!asset?.base64) {
            setToastMsg("Could not read the selected image.");
            return;
        }

        const payload: ProfileImagePayload = { image: asset.base64 };
        if (asset.mimeType) {
            payload.mimeType = asset.mimeType;
        }

        await onPicked(payload);
    };

    const handleAvatarPicked = () =>
        pickImage([1, 1], async (payload) => {
            try {
                const response = await uploadAvatarMutation.mutateAsync(payload);
                setToastMsg(response.message || "Photo updated");
            } catch (error) {
                setToastMsg(getMutationMessage(error, "Could not upload photo."));
            }
        });

    const handleBannerPicked = () =>
        pickImage([16, 9], async (payload) => {
            try {
                const response = await uploadBannerMutation.mutateAsync(payload);
                setToastMsg(response.message || "Banner updated");
            } catch (error) {
                setToastMsg(getMutationMessage(error, "Could not upload banner."));
            }
        });

    const handleRemoveAvatar = async () => {
        if (isBusy) return;
        try {
            const response = await removeAvatarMutation.mutateAsync();
            setToastMsg(response.message || "Photo removed");
        } catch (error) {
            setToastMsg(getMutationMessage(error, "Could not remove photo."));
        }
    };

    const handleEquipFrame = async (frameId: string | null) => {
        if (isBusy) return;
        try {
            const response = await equipFrameMutation.mutateAsync(frameId);
            setToastMsg(response.message || "Frame updated");
        } catch (error) {
            setToastMsg(getMutationMessage(error, "Could not update frame."));
        }
    };

    const handleSave = async () => {
        setHasSubmitted(true);
        if (!profile || nameError || emailError || isBusy || !hasFormChanges) {
            return;
        }

        try {
            const response = await updateProfileMutation.mutateAsync({
                username: name.trim(),
                email: email.trim(),
            });
            setToastMsg(response.message || "Profile updated");
            navigation.goBack();
        } catch (error) {
            setToastMsg(getMutationMessage(error, "Could not update profile."));
        }
    };

    const activeFrameId = profile?.activeFrame?.id ?? null;
    const headerTop = insets.top + 8;

    return (
        <View style={styles.root}>
            <StatusBar
                barStyle={getStatusBarStyle()}
                translucent
                backgroundColor="transparent"
            />
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />

            <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === "ios" ? "padding" : undefined}
            >
                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    {/* Full-bleed hero: banner runs behind the status bar, the
                        avatar straddles its bottom edge - both are tappable
                        directly rather than routed through settings rows. */}
                    <View style={styles.hero}>
                        {profile?.bannerUrl ? (
                            <ImageBackground
                                source={{ uri: profile.bannerUrl }}
                                style={styles.heroImage}
                                resizeMode="cover"
                            >
                                <View style={styles.heroScrimTop} />
                                <View style={styles.heroScrimBottom} />
                            </ImageBackground>
                        ) : (
                            <View style={styles.heroEmpty}>
                                <Ionicons
                                    name="image-outline"
                                    size={26}
                                    color={colors.textMuted}
                                />
                            </View>
                        )}

                        <View style={[styles.heroHeader, { top: headerTop }]}>
                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel="Go back"
                                style={styles.heroIconButton}
                                onPress={() => navigation.goBack()}
                            >
                                <Ionicons name="arrow-back" size={19} color="#FFFFFF" />
                            </TouchableOpacity>

                            <TouchableOpacity
                                accessibilityRole="button"
                                disabled={isBusy}
                                style={styles.heroEditBannerButton}
                                onPress={() => void handleBannerPicked()}
                            >
                                <Ionicons name="camera-outline" size={15} color="#FFFFFF" />
                                <Text style={styles.heroEditBannerText}>
                                    {profile?.bannerUrl ? "Change banner" : "Add banner"}
                                </Text>
                            </TouchableOpacity>
                        </View>

                        <View style={styles.avatarWrap}>
                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel="Change profile photo"
                                disabled={isBusy}
                                style={styles.avatarTouchable}
                                onPress={() => void handleAvatarPicked()}
                            >
                                <View style={styles.avatarRing}>
                                    <AvatarWithFrame
                                        avatarUrl={profile?.avatarUrl ?? null}
                                        frame={profile?.activeFrame ?? null}
                                        initials={getInitials(name)}
                                        size={AVATAR_INNER_SIZE}
                                    />
                                </View>
                                <View style={styles.avatarEditBadge}>
                                    {uploadAvatarMutation.isPending ? (
                                        <ActivityIndicator size="small" color={colors.onAccent} />
                                    ) : (
                                        <Ionicons name="camera" size={15} color={colors.onAccent} />
                                    )}
                                </View>
                            </TouchableOpacity>

                            {profile?.avatarUrl ? (
                                <TouchableOpacity
                                    accessibilityRole="button"
                                    accessibilityLabel="Remove profile photo"
                                    disabled={isBusy}
                                    style={styles.avatarRemoveBadge}
                                    onPress={() => void handleRemoveAvatar()}
                                >
                                    <Ionicons name="close" size={14} color={colors.onDanger} />
                                </TouchableOpacity>
                            ) : null}
                        </View>
                    </View>

                    <View style={styles.sheet}>
                        <View style={styles.identityBlock}>
                            <Text style={styles.identityName} numberOfLines={1}>
                                {name || "Your name"}
                            </Text>
                            <Text style={styles.identityEmail} numberOfLines={1}>
                                {email || "No email set"}
                            </Text>
                        </View>

                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>Details</Text>
                            <View style={styles.group}>
                                <View style={styles.inputRow}>
                                    <View style={styles.inputLabelRow}>
                                        <Text style={styles.inputLabel}>Display name</Text>
                                        <Text style={styles.inputCounter}>
                                            {name.trim().length}/{MAX_USERNAME_LENGTH}
                                        </Text>
                                    </View>
                                    <TextInput
                                        value={name}
                                        onChangeText={setNameDraft}
                                        onFocus={() => setFocusedField("name")}
                                        onBlur={() => setFocusedField(null)}
                                        placeholder="Your name"
                                        placeholderTextColor={colors.textMuted}
                                        selectionColor={colors.accent}
                                        autoCapitalize="words"
                                        autoCorrect={false}
                                        maxLength={MAX_USERNAME_LENGTH}
                                        style={[
                                            styles.input,
                                            focusedField === "name" && styles.inputFocused,
                                            hasSubmitted && nameError ? styles.inputError : null,
                                        ]}
                                    />
                                    {hasSubmitted && nameError ? (
                                        <Text style={styles.fieldError}>{nameError}</Text>
                                    ) : null}
                                </View>

                                <View style={[styles.inputRow, styles.rowDivider]}>
                                    <View style={styles.inputLabelRow}>
                                        <Text style={styles.inputLabel}>Email</Text>
                                    </View>
                                    <TextInput
                                        value={email}
                                        onChangeText={setEmailDraft}
                                        onFocus={() => setFocusedField("email")}
                                        onBlur={() => setFocusedField(null)}
                                        placeholder="you@example.com"
                                        placeholderTextColor={colors.textMuted}
                                        selectionColor={colors.accent}
                                        autoCapitalize="none"
                                        autoCorrect={false}
                                        keyboardType="email-address"
                                        style={[
                                            styles.input,
                                            focusedField === "email" && styles.inputFocused,
                                            hasSubmitted && emailError ? styles.inputError : null,
                                        ]}
                                    />
                                    {hasSubmitted && emailError ? (
                                        <Text style={styles.fieldError}>{emailError}</Text>
                                    ) : null}
                                </View>
                            </View>
                        </View>

                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>Profile frame</Text>
                            <View style={styles.group}>
                                {framesQuery.isLoading ? (
                                    <ActivityIndicator
                                        color={colors.accent}
                                        style={styles.frameLoading}
                                    />
                                ) : ownedFrames.length === 0 ? (
                                    <Text style={styles.frameEmpty}>
                                        No frames owned yet. Unlock them in the Shop.
                                    </Text>
                                ) : (
                                    <ScrollView
                                        horizontal
                                        showsHorizontalScrollIndicator={false}
                                        contentContainerStyle={styles.frameScroll}
                                    >
                                        <TouchableOpacity
                                            accessibilityRole="button"
                                            accessibilityLabel="No frame"
                                            accessibilityState={{ selected: activeFrameId === null }}
                                            disabled={isBusy}
                                            style={[
                                                styles.frameOption,
                                                activeFrameId === null && styles.frameOptionSelected,
                                            ]}
                                            onPress={() => void handleEquipFrame(null)}
                                        >
                                            <View style={styles.frameNone}>
                                                <Ionicons
                                                    name="close"
                                                    size={18}
                                                    color={colors.textMuted}
                                                />
                                            </View>
                                            <Text
                                                style={[
                                                    styles.frameLabel,
                                                    activeFrameId === null && styles.frameLabelSelected,
                                                ]}
                                                numberOfLines={1}
                                            >
                                                None
                                            </Text>
                                        </TouchableOpacity>

                                        {ownedFrames.map((frame) => {
                                            const isSelected = activeFrameId === frame.id;

                                            return (
                                                <TouchableOpacity
                                                    key={frame.id}
                                                    accessibilityRole="button"
                                                    accessibilityLabel={frame.name}
                                                    accessibilityState={{ selected: isSelected }}
                                                    disabled={isBusy}
                                                    style={[
                                                        styles.frameOption,
                                                        isSelected && styles.frameOptionSelected,
                                                    ]}
                                                    onPress={() => void handleEquipFrame(frame.id)}
                                                >
                                                    <AvatarWithFrame
                                                        avatarUrl={profile?.avatarUrl ?? null}
                                                        frame={frame}
                                                        initials={getInitials(name)}
                                                        size={54}
                                                    />
                                                    <Text
                                                        style={[
                                                            styles.frameLabel,
                                                            isSelected && styles.frameLabelSelected,
                                                        ]}
                                                        numberOfLines={1}
                                                    >
                                                        {frame.name}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </ScrollView>
                                )}
                            </View>
                        </View>
                    </View>
                </ScrollView>

                <SafeAreaView edges={["bottom"]} style={styles.footer}>
                    <TouchableOpacity
                        accessibilityRole="button"
                        disabled={isBusy || !hasFormChanges}
                        style={[
                            styles.saveButton,
                            (isBusy || !hasFormChanges) && styles.saveButtonDisabled,
                        ]}
                        onPress={() => void handleSave()}
                    >
                        {isSaving ? (
                            <ActivityIndicator color={colors.onAccent} />
                        ) : (
                            <Text style={styles.saveButtonText}>Save changes</Text>
                        )}
                    </TouchableOpacity>
                    {isUploading ? (
                        <Text style={styles.savingOverlayText}>Uploading...</Text>
                    ) : null}
                </SafeAreaView>
            </KeyboardAvoidingView>
        </View>
    );
}
