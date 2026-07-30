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
import TagSelector from "./TagSelector";
import { colors, fonts, inputStyle, radii, spacing, type } from "../../styling/theme";

const EMOJI_OPTIONS = ["😀", "🔥", "🎉", "👍", "❤️", "💡", "✅", "⭐"];

type ActionCardVariant = "standard" | "post";

export type CreateActionImage = {
    /** Local URI for instant preview. */
    uri: string;
    /** Base64 payload (no data: prefix) uploaded server-side. */
    base64: string;
    mimeType?: string;
};

type Props = {
    title: string;
    description: string;
    eyebrow?: string;
    helperText?: string;
    image?: ImageSourcePropType;
    iconName?: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
    variant?: ActionCardVariant;
    avatarLabel?: string;
    composerPlaceholder?: string;

    modalTitle?: string;
    titleLabel?: string;
    titlePlaceholder?: string;
    /**
     * When provided, the title becomes a fixed set of selectable tag chips
     * instead of a free-text input. The chosen tag is passed back as `title`.
     */
    titleOptions?: readonly string[];
    descriptionLabel?: string;
    descriptionPlaceholder?: string;
    showDescription?: boolean;
    /**
     * When provided, the description becomes a fixed dropdown selection instead
     * of a free-text input. The chosen option is passed back as `description`.
     */
    descriptionOptions?: readonly string[];
    titleMaxLength?: number;
    descriptionMaxLength?: number;
    submitText?: string;

    accentColor?: string;
    buttonText?: string;
    enableImageAttachment?: boolean;
    renderTrigger?: (openModal: () => void) => React.ReactNode;

    onCreate?: (title: string, description: string, image?: CreateActionImage | null) => void | Promise<void>;

    style?: StyleProp<ViewStyle>;
};

export default function CreateActionCard({
    title,
    description,
    eyebrow = "Quick Action",
    helperText = "Reusable shortcut",
    image,
    iconName = "shape-plus-outline",
    variant,
    avatarLabel,
    composerPlaceholder,

    modalTitle,
    titleLabel = "Title",
    titlePlaceholder = "Enter a title",
    titleOptions,
    descriptionLabel = "Description",
    descriptionPlaceholder = "Add a short description",
    showDescription = true,
    descriptionOptions,
    titleMaxLength = 40,
    descriptionMaxLength = 120,
    submitText = "Create",

    accentColor = colors.accent,
    buttonText = "Create",
    enableImageAttachment = false,
    renderTrigger,

    onCreate,
    style,
}: Props) {
    const [showModal, setShowModal] = useState(false);
    const [titleValue, setTitleValue] = useState("");
    const [descriptionValue, setDescriptionValue] = useState("");
    const [loading, setLoading] = useState(false);
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [attachedImage, setAttachedImage] = useState<CreateActionImage | null>(null);
    const [showEmojiPicker, setShowEmojiPicker] = useState(false);
    const isPostCard = variant === "post" || (!variant && title.trim().toLowerCase() === "add post");
    const isTagMode = !!titleOptions && titleOptions.length > 0;
    const isDescriptionOptionMode = !!descriptionOptions && descriptionOptions.length > 0;

    const resetForm = () => {
        setTitleValue("");
        setDescriptionValue("");
        setAttachedImage(null);
        setShowEmojiPicker(false);
    };

    const openModal = () => {
        setShowModal(true);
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
            base64: true,
        });

        const asset = result.assets?.[0];
        if (result.canceled || !asset?.uri) {
            return;
        }

        if (!asset.base64) {
            setToastMsg("Could not read the selected image.");
            return;
        }

        setAttachedImage({
            uri: asset.uri,
            base64: asset.base64,
            mimeType: asset.mimeType,
        });
    };

    const handleEmojiPress = (emoji: string) => {
        setDescriptionValue((prev) => {
            const next = `${prev}${emoji}`;
            return next.length > descriptionMaxLength ? prev : next;
        });
    };

    const closeModal = () => {
        if (loading) return;
        setShowModal(false);
        resetForm();
    };

    const handleCreate = async () => {
        if (!titleValue.trim()) {
            setToastMsg(
                isTagMode
                    ? `Please select a ${titleLabel.toLowerCase()}.`
                    : `Please enter a ${titleLabel.toLowerCase()}.`
            );
            return;
        }

        if (showDescription && isDescriptionOptionMode && !descriptionValue.trim()) {
            setToastMsg(`Please select a ${descriptionLabel.toLowerCase()}.`);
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

    const canSubmit = titleValue.trim().length > 0
        && (!isDescriptionOptionMode || descriptionValue.trim().length > 0);

    const renderActionIcon = (size: number, color: string, imageStyle = standardStyles.image) => (
        image ? (
            <Image source={image} style={imageStyle} resizeMode="contain" />
        ) : (
            <MaterialCommunityIcons name={iconName} size={size} color={color} />
        )
    );

    const renderPostComposerCard = () => (
        <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Create a community post"
            style={[styles.card, style]}
            onPress={openModal}
            activeOpacity={0.86}
        >
            <View style={styles.composerMain}>
                <View style={styles.avatar}>
                    {avatarLabel ? (
                        <Text style={styles.avatarText} numberOfLines={1}>
                            {avatarLabel}
                        </Text>
                    ) : (
                        renderActionIcon(22, colors.accent, styles.avatarImage)
                    )}
                </View>

                <View style={styles.composerInput}>
                    <Text style={styles.composerPlaceholder} numberOfLines={2}>
                        {composerPlaceholder ?? description}
                    </Text>
                </View>
            </View>

            <View style={styles.imageAction}>
                <Ionicons name="image-outline" size={18} color={colors.accent} />
            </View>
        </TouchableOpacity>
    );

    const renderStandardActionCard = () => (
        <TouchableOpacity
            style={[standardStyles.card, style]}
            onPress={openModal}
            activeOpacity={0.86}
        >
            <View style={[standardStyles.accentRail, { backgroundColor: accentColor }]} />

            <View style={standardStyles.contentRow}>
                <View style={standardStyles.iconWrap}>
                    {renderActionIcon(24, accentColor)}
                </View>

                <View style={standardStyles.copyWrap}>
                    <Text style={standardStyles.eyebrow} numberOfLines={1} ellipsizeMode="tail">
                        {eyebrow}
                    </Text>
                    <Text style={standardStyles.title} numberOfLines={2} ellipsizeMode="tail">
                        {title}
                    </Text>
                    <Text style={standardStyles.description} numberOfLines={3} ellipsizeMode="tail">
                        {description}
                    </Text>
                </View>
            </View>

            <View style={standardStyles.footerRow}>
                <View style={standardStyles.helperPill}>
                    <Ionicons name="flash-outline" size={13} color={accentColor} />
                    <Text style={standardStyles.helperText} numberOfLines={1}>
                        {helperText}
                    </Text>
                </View>

                <View style={[standardStyles.button, { backgroundColor: accentColor }]}>
                    <Text style={standardStyles.buttonText} numberOfLines={1} ellipsizeMode="tail">
                        {buttonText}
                    </Text>
                    <Ionicons name="arrow-forward" size={15} color={colors.onAccent} />
                </View>
            </View>
        </TouchableOpacity>
    );

    return (
        <>
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />

            {renderTrigger
                ? renderTrigger(openModal)
                : isPostCard
                    ? renderPostComposerCard()
                    : renderStandardActionCard()}

            {/* ── Composer modal (FB "Create post" style) ── */}
            {/* Mounted only while open so the heavy composer subtree isn't built
                on every feed render. animationType is "none", so deferring the
                mount changes no animation/UI behavior. */}
            {showModal && (
            <Modal
                visible={showModal}
                transparent
                animationType="none"
                onRequestClose={closeModal}
                statusBarTranslucent
                navigationBarTranslucent
            >
                <View style={modalStyles.modalRoot}>
                    <View style={modalStyles.backdrop}>
                        <TouchableOpacity
                            style={modalStyles.backdropPressable}
                            activeOpacity={1}
                            onPress={closeModal}
                        />
                    </View>

                    <KeyboardAvoidingView
                        style={modalStyles.keyboardAvoid}
                        behavior={Platform.OS === "ios" ? "padding" : undefined}
                        pointerEvents="box-none"
                    >
                        <View style={modalStyles.sheet}>
                            {/* Header */}
                            <View style={modalStyles.header}>
                                <TouchableOpacity
                                    onPress={closeModal}
                                    disabled={loading}
                                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                                    style={modalStyles.headerSideBtn}
                                    activeOpacity={1}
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
                                    activeOpacity={1}
                                >
                                    {loading ? (
                                        <ActivityIndicator color={colors.onAccent} size="small" />
                                    ) : (
                                        <Text style={modalStyles.postBtnText} numberOfLines={1} ellipsizeMode="tail">
                                            {submitText}
                                        </Text>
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
                                        {renderActionIcon(20, colors.onAccent, modalStyles.identityImage)}
                                    </View>
                                    <View style={modalStyles.identityCopy}>
                                        <Text style={modalStyles.identityName} numberOfLines={1} ellipsizeMode="tail">
                                            {title}
                                        </Text>
                                        <View style={modalStyles.identityMeta}>
                                            <Ionicons name="pricetag" size={11} color={colors.textTertiary} />
                                            <Text style={modalStyles.identityMetaText} numberOfLines={1} ellipsizeMode="tail">
                                                {eyebrow}
                                            </Text>
                                        </View>
                                    </View>
                                </View>

                                {/* Title field — a tag picker when titleOptions are
                                    provided, otherwise a free-text input. */}
                                <View style={modalStyles.fieldBox}>
                                    <View style={modalStyles.fieldHeader}>
                                        <View style={modalStyles.fieldIconWrap}>
                                            <Ionicons
                                                name={isTagMode ? "pricetag" : "text"}
                                                size={14}
                                                color={accentColor}
                                            />
                                        </View>
                                        <Text style={modalStyles.fieldLabel} numberOfLines={1} ellipsizeMode="tail">
                                            {titleLabel}
                                        </Text>
                                        {!isTagMode && (
                                        <Text style={modalStyles.charCount} numberOfLines={1}>
                                            {titleValue.length}/{titleMaxLength}
                                        </Text>
                                        )}
                                    </View>
                                    {isTagMode ? (
                                        <TagSelector
                                            options={titleOptions!}
                                            value={titleValue || null}
                                            onChange={setTitleValue}
                                            disabled={loading}
                                            accentColor={accentColor}
                                        />
                                    ) : (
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
                                    )}
                                </View>

                                {/* Description field — boxed with leading icon */}
                                {showDescription ? <View style={modalStyles.fieldBox}>
                                    <View style={modalStyles.fieldHeader}>
                                        <View style={modalStyles.fieldIconWrap}>
                                            <Ionicons
                                                name={isDescriptionOptionMode ? "list" : "document-text"}
                                                size={14}
                                                color={accentColor}
                                            />
                                        </View>
                                        <Text style={modalStyles.fieldLabel} numberOfLines={1} ellipsizeMode="tail">
                                            {descriptionLabel}
                                        </Text>
                                        {!isDescriptionOptionMode && (
                                        <Text style={modalStyles.charCount} numberOfLines={1}>
                                            {descriptionValue.length}/{descriptionMaxLength}
                                        </Text>
                                        )}
                                    </View>
                                    {isDescriptionOptionMode ? (
                                        <TagSelector
                                            options={descriptionOptions!}
                                            value={descriptionValue || null}
                                            onChange={setDescriptionValue}
                                            disabled={loading}
                                            placeholder={descriptionPlaceholder}
                                            accentColor={accentColor}
                                        />
                                    ) : (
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
                                    )}
                                </View> : null}

                                {/* Image preview, if one is attached */}
                                {attachedImage && (
                                    <View style={modalStyles.imagePreviewWrap}>
                                        <Image
                                            source={{ uri: attachedImage.uri }}
                                            style={modalStyles.imagePreview}
                                            resizeMode="cover"
                                        />
                                        <TouchableOpacity
                                            style={modalStyles.imageRemoveBtn}
                                            onPress={() => setAttachedImage(null)}
                                            activeOpacity={1}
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
                                                activeOpacity={1}
                                            >
                                                <Text style={modalStyles.emojiOptionText}>{emoji}</Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                )}
                            </ScrollView>

                            {/* Attach bar — image & emoji, like FB's add-to-post row */}
                            <View style={modalStyles.attachBar}>
                                <Text style={modalStyles.attachLabel} numberOfLines={1} ellipsizeMode="tail">
                                    Add to your action
                                </Text>
                                <View style={modalStyles.attachActions}>
                                    {enableImageAttachment && (
                                        <TouchableOpacity
                                            style={modalStyles.attachBtn}
                                            onPress={handlePickImage}
                                            disabled={loading}
                                            activeOpacity={1}
                                        >
                                            <Ionicons name="image" size={22} color={colors.success} />
                                        </TouchableOpacity>
                                    )}
                                    <TouchableOpacity
                                        style={[
                                            modalStyles.attachBtn,
                                            showEmojiPicker && modalStyles.attachBtnActive,
                                        ]}
                                        onPress={() => setShowEmojiPicker((prev) => !prev)}
                                        disabled={loading}
                                        activeOpacity={1}
                                    >
                                        <Ionicons name="happy" size={22} color={colors.warning} />
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </View>
                    </KeyboardAvoidingView>
                </View>
            </Modal>
            )}
        </>
    );
}

const standardStyles = createThemedStyles((colors) => ({
    card: {
        position: "relative",
        overflow: "hidden",
        backgroundColor: colors.card,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        padding: spacing.md,
        marginBottom: spacing.lg,
    },
    accentRail: {
        position: "absolute",
        left: 0,
        top: 0,
        bottom: 0,
        width: 4,
    },
    contentRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        paddingLeft: 4,
    },
    iconWrap: {
        width: 46,
        height: 46,
        borderRadius: radii.input,
        backgroundColor: colors.elevated,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: "center",
        justifyContent: "center",
    },
    image: {
        width: 28,
        height: 28,
    },
    copyWrap: {
        flex: 1,
        minWidth: 0,
    },
    eyebrow: {
        ...type.label,
        color: colors.textTertiary,
        fontSize: 10,
        marginBottom: 4,
    },
    title: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 17,
        marginBottom: 4,
    },
    description: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 17,
    },
    footerRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: spacing.sm,
        marginTop: spacing.md,
        paddingLeft: 4,
    },
    helperPill: {
        flex: 1,
        minHeight: 34,
        borderRadius: radii.small,
        backgroundColor: colors.elevated,
        borderWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: 10,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
    },
    helperText: {
        flex: 1,
        color: colors.textTertiary,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
    },
    button: {
        minHeight: 36,
        minWidth: 104,
        maxWidth: "48%",
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: radii.button,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
    },
    buttonText: {
        flexShrink: 1,
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 12,
        textAlign: "center",
    },
}));

const styles = createThemedStyles((colors) => ({
    card: {
        minHeight: 76,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        backgroundColor: colors.accent,
        borderRadius: radii.large,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        marginBottom: spacing.lg,
    },

    composerMain: {
        flex: 1,
        minWidth: 0,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
    },

    avatar: {
        width: 40,
        height: 40,
        borderRadius: 999,
        backgroundColor: colors.card,
        alignItems: "center",
        justifyContent: "center",
    },

    avatarText: {
        color: colors.accent,
        fontFamily: fonts.bodyStrong,
        fontSize: 15,
        lineHeight: 19,
    },

    avatarImage: {
        width: 24,
        height: 24,
    },

    composerInput: {
        flex: 1,
        minHeight: 50,
        borderRadius: radii.input,
        backgroundColor: colors.card,
        paddingHorizontal: spacing.md,
        paddingVertical: 8,
        justifyContent: "center",
    },

    composerPlaceholder: {
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        lineHeight: 16,
        color: colors.textMuted,
    },

    imageAction: {
        width: 36,
        height: 36,
        borderRadius: 12,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.borderSoft,
        alignItems: "center",
        justifyContent: "center",
    },
}));

const modalStyles = createThemedStyles((colors) => ({
    modalRoot: {
        flex: 1,
        justifyContent: "center",
    },
    backdrop: {
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        backgroundColor: colors.overlay,
    },
    backdropPressable: {
        flex: 1,
    },
    keyboardAvoid: {
        flex: 1,
        justifyContent: "center",
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.lg,
    },
    sheet: {
        width: "100%",
        maxWidth: 520,
        alignSelf: "center",
        backgroundColor: colors.card,
        borderRadius: radii.large,
        borderWidth: 1,
        borderColor: colors.border,
        maxHeight: "88%",
        paddingTop: spacing.md,
        flexDirection: "column",
        overflow: "hidden",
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
        minHeight: 36,
        minWidth: 76,
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: radii.button,
        alignItems: "center",
        justifyContent: "center",
    },
    postBtnDisabled: {
        opacity: 0.4,
    },
    postBtnText: {
        maxWidth: "100%",
        fontFamily: fonts.button,
        fontSize: 13,
        color: colors.onAccent,
        textAlign: "center",
    },
    headerDivider: {
        height: 1,
        backgroundColor: colors.border,
        marginBottom: spacing.md,
    },
    body: {
        paddingHorizontal: spacing.lg,
        flexShrink: 1,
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
    identityCopy: {
        flex: 1,
        minWidth: 0,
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
        maxWidth: "100%",
        backgroundColor: colors.elevated,
        borderRadius: radii.small,
        paddingHorizontal: 8,
        paddingVertical: 3,
        alignSelf: "flex-start",
    },
    identityMetaText: {
        flexShrink: 1,
        minWidth: 0,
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
        minHeight: 48,
        paddingHorizontal: 14,
        paddingVertical: 10,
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
        flex: 1,
        minWidth: 0,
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
