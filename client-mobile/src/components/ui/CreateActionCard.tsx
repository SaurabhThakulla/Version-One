import { createThemedStyles } from "../../styling/theme";
import React, { useState } from "react";
import {
    View,
    Text,
    TouchableOpacity,
    Image,
    ImageSourcePropType,
    StyleProp,
    ViewStyle,
    Modal,
    TextInput,
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
} from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import TopToast from "../TopToast";
import { colors, fonts, inputStyle, radii, spacing, type } from "../../styling/theme";

const EMOJI_OPTIONS = ["😀", "🔥", "🎉", "👍", "❤️", "💡", "✅", "⭐"];

type Props = {
    title: string;
    description: string;
    eyebrow?: string;
    helperText?: string;
    image?: ImageSourcePropType;
    iconName?: React.ComponentProps<typeof MaterialCommunityIcons>["name"];

    modalTitle?: string;
    titleLabel?: string;
    titlePlaceholder?: string;
    descriptionLabel?: string;
    descriptionPlaceholder?: string;
    titleMaxLength?: number;
    descriptionMaxLength?: number;
    submitText?: string;

    accentColor?: string;
    buttonText?: string;
    enableImageAttachment?: boolean;

    onCreate?: (title: string, description: string, imageUri?: string | null) => void | Promise<void>;

    style?: StyleProp<ViewStyle>;
};

export default function CreateActionCard({
    title,
    description,
    eyebrow = "Quick Action",
    helperText = "Reusable shortcut",
    image,
    iconName = "shape-plus-outline",

    modalTitle,
    titleLabel = "Title",
    titlePlaceholder = "Enter a title",
    descriptionLabel = "Description",
    descriptionPlaceholder = "Add a short description",
    titleMaxLength = 40,
    descriptionMaxLength = 120,
    submitText = "Create",

    accentColor = colors.accent,
    buttonText = "Create",
    enableImageAttachment = false,

    onCreate,
    style,
}: Props) {
    const [showModal, setShowModal] = useState(false);
    const [titleValue, setTitleValue] = useState("");
    const [descriptionValue, setDescriptionValue] = useState("");
    const [loading, setLoading] = useState(false);
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [attachedImage, setAttachedImage] = useState<string | null>(null);
    const [showEmojiPicker, setShowEmojiPicker] = useState(false);

    const resetForm = () => {
        setTitleValue("");
        setDescriptionValue("");
        setAttachedImage(null);
        setShowEmojiPicker(false);
    };

    const handlePickImage = async () => {
        const ImagePicker = await import("expo-image-picker");

        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
            setToastMsg("Please allow photo library access to add an image.");
            return;
        }

        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            quality: 0.8,
        });

        if (!result.canceled && result.assets?.[0]?.uri) {
            setAttachedImage(result.assets[0].uri);
        }
    };

    const handleEmojiPress = (emoji: string) => {
        setDescriptionValue((prev) => {
            const next = `${prev}${emoji}`;
            return next.length > descriptionMaxLength ? prev : next;
        });
    };

    const closeModal = () => {
        if (loading) return;
        resetForm();
        setShowModal(false);
    };

    const handleCreate = async () => {
        if (!titleValue.trim()) {
            setToastMsg(`Please enter a ${titleLabel.toLowerCase()}.`);
            return;
        }

        try {
            setLoading(true);
            await onCreate?.(titleValue.trim(), descriptionValue.trim(), attachedImage);
            resetForm();
            setShowModal(false);
        } catch (error) {
            const message =
                error instanceof Error
                    ? error.message
                    : "Something went wrong. Please try again.";
            setToastMsg(message);
        } finally {
            setLoading(false);
        }
    };

    const canSubmit = titleValue.trim().length > 0;

    return (
        <>
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />

            {/* ── Composer bar (FB "What's on your mind?" style) ── */}
            <View style={[styles.card, style]}>
                <View style={styles.composerRow}>
                    <View style={[styles.avatar, { backgroundColor: accentColor }]}>
                        {image ? (
                            <Image source={image} style={styles.avatarImage} resizeMode="contain" />
                        ) : (
                            <MaterialCommunityIcons name={iconName} size={22} color={colors.onAccent} />
                        )}
                    </View>

                    <TouchableOpacity
                        style={styles.composerInput}
                        onPress={() => setShowModal(true)}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.composerPlaceholder}>{title}</Text>
                    </TouchableOpacity>
                </View>

                <View style={styles.divider} />

                <View style={styles.quickActionsRow}>
                    <View style={styles.quickActionInfo}>
                        <Ionicons name="flash" size={16} color={accentColor} />
                        <Text style={styles.quickActionText} numberOfLines={1}>
                            {helperText}
                        </Text>
                    </View>

                    <TouchableOpacity
                        style={styles.quickActionBtn}
                        onPress={() => setShowModal(true)}
                        activeOpacity={0.7}
                    >
                        <Ionicons name="add-circle" size={20} color={accentColor} />
                        <Text style={[styles.quickActionBtnText, { color: accentColor }]}>
                            {buttonText}
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>

            {/* ── Composer modal (FB "Create post" style) ── */}
            <Modal
                visible={showModal}
                transparent
                animationType="slide"
                onRequestClose={closeModal}
                statusBarTranslucent
            >
                <KeyboardAvoidingView
                    style={modalStyles.keyboardAvoid}
                    behavior={Platform.OS === "ios" ? "padding" : "height"}
                >
                    <View style={modalStyles.sheet}>
                        {/* Header */}
                        <View style={modalStyles.header}>
                            <TouchableOpacity
                                onPress={closeModal}
                                disabled={loading}
                                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                                style={modalStyles.headerSideBtn}
                            >
                                <Ionicons name="close" size={26} color={colors.text} />
                            </TouchableOpacity>

                            <Text style={modalStyles.headerTitle} numberOfLines={1}>
                                {modalTitle ?? title}
                            </Text>

                            <TouchableOpacity
                                style={[
                                    modalStyles.postBtn,
                                    { backgroundColor: accentColor },
                                    (!canSubmit || loading) && modalStyles.postBtnDisabled,
                                ]}
                                onPress={handleCreate}
                                disabled={!canSubmit || loading}
                                activeOpacity={0.8}
                            >
                                {loading ? (
                                    <ActivityIndicator color={colors.onAccent} size="small" />
                                ) : (
                                    <Text style={modalStyles.postBtnText}>{submitText}</Text>
                                )}
                            </TouchableOpacity>
                        </View>

                        <View style={modalStyles.headerDivider} />

                        <ScrollView
                            style={modalStyles.body}
                            contentContainerStyle={modalStyles.bodyContent}
                            showsVerticalScrollIndicator={false}
                            keyboardShouldPersistTaps="handled"
                        >
                            {/* Identity row, like FB shows the poster + audience */}
                            <View style={modalStyles.identityRow}>
                                <View style={[modalStyles.identityAvatar, { backgroundColor: accentColor }]}>
                                    {image ? (
                                        <Image source={image} style={modalStyles.identityImage} resizeMode="contain" />
                                    ) : (
                                        <MaterialCommunityIcons name={iconName} size={20} color={colors.onAccent} />
                                    )}
                                </View>
                                <View>
                                    <Text style={modalStyles.identityName}>{title}</Text>
                                    <View style={modalStyles.identityMeta}>
                                        <Ionicons name="pricetag" size={11} color={colors.textTertiary} />
                                        <Text style={modalStyles.identityMetaText}>{eyebrow}</Text>
                                    </View>
                                </View>
                            </View>

                            {/* Title field — boxed with leading icon */}
                            <View style={modalStyles.fieldBox}>
                                <View style={modalStyles.fieldHeader}>
                                    <View style={modalStyles.fieldIconWrap}>
                                        <Ionicons name="text" size={14} color={accentColor} />
                                    </View>
                                    <Text style={modalStyles.fieldLabel}>{titleLabel}</Text>
                                    <Text style={modalStyles.charCount}>
                                        {titleValue.length}/{titleMaxLength}
                                    </Text>
                                </View>
                                <TextInput
                                    style={modalStyles.titleInput}
                                    placeholder={titlePlaceholder}
                                    placeholderTextColor={colors.textTertiary}
                                    value={titleValue}
                                    onChangeText={setTitleValue}
                                    editable={!loading}
                                    maxLength={titleMaxLength}
                                    autoFocus
                                />
                            </View>

                            {/* Description field — boxed with leading icon */}
                            <View style={modalStyles.fieldBox}>
                                <View style={modalStyles.fieldHeader}>
                                    <View style={modalStyles.fieldIconWrap}>
                                        <Ionicons name="document-text" size={14} color={accentColor} />
                                    </View>
                                    <Text style={modalStyles.fieldLabel}>{descriptionLabel}</Text>
                                    <Text style={modalStyles.charCount}>
                                        {descriptionValue.length}/{descriptionMaxLength}
                                    </Text>
                                </View>
                                <TextInput
                                    style={modalStyles.descriptionInput}
                                    placeholder={descriptionPlaceholder}
                                    placeholderTextColor={colors.textTertiary}
                                    value={descriptionValue}
                                    onChangeText={setDescriptionValue}
                                    editable={!loading}
                                    maxLength={descriptionMaxLength}
                                    multiline
                                    textAlignVertical="top"
                                />
                            </View>

                            {/* Image preview, if one is attached */}
                            {attachedImage && (
                                <View style={modalStyles.imagePreviewWrap}>
                                    <Image
                                        source={{ uri: attachedImage }}
                                        style={modalStyles.imagePreview}
                                        resizeMode="cover"
                                    />
                                    <TouchableOpacity
                                        style={modalStyles.imageRemoveBtn}
                                        onPress={() => setAttachedImage(null)}
                                        activeOpacity={0.8}
                                    >
                                        <Ionicons name="close" size={16} color={colors.onAccent} />
                                    </TouchableOpacity>
                                </View>
                            )}

                            {/* Emoji picker strip */}
                            {showEmojiPicker && (
                                <View style={modalStyles.emojiPicker}>
                                    {EMOJI_OPTIONS.map((emoji) => (
                                        <TouchableOpacity
                                            key={emoji}
                                            style={modalStyles.emojiOption}
                                            onPress={() => handleEmojiPress(emoji)}
                                            activeOpacity={0.7}
                                        >
                                            <Text style={modalStyles.emojiOptionText}>{emoji}</Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            )}
                        </ScrollView>

                        {/* Attach bar — image & emoji, like FB's add-to-post row */}
                        <View style={modalStyles.attachBar}>
                            <Text style={modalStyles.attachLabel}>Add to your action</Text>
                            <View style={modalStyles.attachActions}>
                                {enableImageAttachment && (
                                    <TouchableOpacity
                                        style={modalStyles.attachBtn}
                                        onPress={handlePickImage}
                                        disabled={loading}
                                        activeOpacity={0.7}
                                    >
                                        <Ionicons name="image" size={22} color="#45BD62" />
                                    </TouchableOpacity>
                                )}
                                <TouchableOpacity
                                    style={[
                                        modalStyles.attachBtn,
                                        showEmojiPicker && modalStyles.attachBtnActive,
                                    ]}
                                    onPress={() => setShowEmojiPicker((prev) => !prev)}
                                    disabled={loading}
                                    activeOpacity={0.7}
                                >
                                    <Ionicons name="happy" size={22} color="#F7B928" />
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
        </>
    );
}

const styles = createThemedStyles((colors) => ({
    card: {
        backgroundColor: colors.card,
        borderRadius: radii.card,
        padding: spacing.md,
        borderWidth: 1,
        borderColor: colors.border,
        marginBottom: spacing.lg,
    },

    composerRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
    },

    avatar: {
        width: 40,
        height: 40,
        borderRadius: 999,
        alignItems: "center",
        justifyContent: "center",
    },

    avatarImage: {
        width: 24,
        height: 24,
    },

    composerInput: {
        flex: 1,
        height: 40,
        borderRadius: 999,
        backgroundColor: colors.elevated,
        borderWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: spacing.md,
        justifyContent: "center",
    },

    composerPlaceholder: {
        fontFamily: fonts.body,
        fontSize: 14,
        color: colors.textTertiary,
    },

    divider: {
        height: 1,
        backgroundColor: colors.border,
        marginVertical: spacing.sm,
    },

    quickActionsRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: spacing.sm,
    },

    quickActionInfo: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
    },

    quickActionText: {
        flex: 1,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        color: colors.textTertiary,
    },

    quickActionBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: radii.small,
    },

    quickActionBtnText: {
        fontFamily: fonts.button,
        fontSize: 13,
    },
}));

const modalStyles = createThemedStyles((colors) => ({
    keyboardAvoid: {
        flex: 1,
        justifyContent: "flex-end",
    },
    sheet: {
        backgroundColor: colors.card,
        borderTopLeftRadius: radii.large,
        borderTopRightRadius: radii.large,
        borderWidth: 1,
        borderColor: colors.border,
        maxHeight: "92%",
        paddingTop: spacing.md,
        flexDirection: "column",
    },
    header: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: spacing.lg,
        paddingBottom: spacing.sm,
    },
    headerSideBtn: {
        width: 36,
        height: 36,
        borderRadius: radii.button,
        backgroundColor: colors.elevated,
        alignItems: "center",
        justifyContent: "center",
    },
    headerTitle: {
        flex: 1,
        textAlign: "center",
        ...type.heading,
        fontSize: 16,
        color: colors.text,
        marginHorizontal: spacing.sm,
    },
    postBtn: {
        height: 36,
        minWidth: 76,
        paddingHorizontal: 16,
        borderRadius: radii.button,
        alignItems: "center",
        justifyContent: "center",
    },
    postBtnDisabled: {
        opacity: 0.4,
    },
    postBtnText: {
        fontFamily: fonts.button,
        fontSize: 13,
        color: colors.onAccent,
    },
    headerDivider: {
        height: 1,
        backgroundColor: colors.border,
        marginBottom: spacing.md,
    },
    body: {
        paddingHorizontal: spacing.lg,
    },
    bodyContent: {
        paddingBottom: spacing.lg,
    },
    identityRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        marginBottom: spacing.md,
    },
    identityAvatar: {
        width: 44,
        height: 44,
        borderRadius: 999,
        alignItems: "center",
        justifyContent: "center",
    },
    identityImage: {
        width: 26,
        height: 26,
    },
    identityName: {
        ...type.heading,
        fontSize: 15,
        color: colors.text,
        marginBottom: 2,
    },
    identityMeta: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        backgroundColor: colors.elevated,
        borderRadius: radii.small,
        paddingHorizontal: 8,
        paddingVertical: 3,
        alignSelf: "flex-start",
    },
    identityMetaText: {
        fontSize: 11,
        color: colors.textTertiary,
        fontFamily: fonts.labelStrong,
    },
    fieldBox: {
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: radii.input,
        backgroundColor: colors.elevated,
        padding: spacing.sm,
        marginBottom: spacing.md,
    },
    fieldHeader: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        marginBottom: 8,
    },
    fieldIconWrap: {
        width: 22,
        height: 22,
        borderRadius: 999,
        backgroundColor: colors.card,
        alignItems: "center",
        justifyContent: "center",
    },
    fieldLabel: {
        flex: 1,
        ...type.label,
        color: colors.textTertiary,
    },
    titleInput: {
        ...inputStyle,
        backgroundColor: colors.card,
        height: 48,
        paddingHorizontal: 14,
        fontFamily: fonts.heading,
        fontSize: 16,
        color: colors.text,
    },
    descriptionInput: {
        ...inputStyle,
        backgroundColor: colors.card,
        minHeight: 90,
        paddingHorizontal: 14,
        paddingTop: 12,
        paddingBottom: 12,
        fontFamily: fonts.body,
        fontSize: 14,
        color: colors.text,
        textAlignVertical: "top",
    },
    charCount: {
        fontSize: 11,
        color: colors.textTertiary,
    },
    imagePreviewWrap: {
        position: "relative",
        borderRadius: radii.input,
        overflow: "hidden",
        marginBottom: spacing.md,
    },
    imagePreview: {
        width: "100%",
        height: 160,
        backgroundColor: colors.elevated,
    },
    imageRemoveBtn: {
        position: "absolute",
        top: 8,
        right: 8,
        width: 28,
        height: 28,
        borderRadius: 999,
        backgroundColor: "rgba(0,0,0,0.55)",
        alignItems: "center",
        justifyContent: "center",
    },
    emojiPicker: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: radii.input,
        backgroundColor: colors.elevated,
        padding: spacing.sm,
        marginBottom: spacing.md,
    },
    emojiOption: {
        width: 38,
        height: 38,
        borderRadius: radii.small,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.card,
    },
    emojiOptionText: {
        fontSize: 18,
    },
    attachBar: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        borderTopWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.sm,
        paddingBottom: spacing.lg,
    },
    attachLabel: {
        ...type.label,
        color: colors.textTertiary,
    },
    attachActions: {
        flexDirection: "row",
        gap: spacing.sm,
    },
    attachBtn: {
        width: 40,
        height: 40,
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.elevated,
        alignItems: "center",
        justifyContent: "center",
    },
    attachBtnActive: {
        borderColor: colors.accent,
    },
}));