import React, { useState } from "react";
import {
    View,
    Text,
    StyleSheet,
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

// ─── Types ────────────────────────────────────────────────────────────────────

type ActionCardVariant = "standard" | "post";

type Props = {
    // Card content
    title: string;
    description: string;
    eyebrow?: string;
    helperText?: string;
    image?: ImageSourcePropType;
    iconName?: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
    variant?: ActionCardVariant;

    // Modal content
    modalTitle?: string;
    titleLabel?: string;
    titlePlaceholder?: string;
    descriptionLabel?: string;
    descriptionPlaceholder?: string;
    titleMaxLength?: number;
    descriptionMaxLength?: number;
    submitText?: string;

    // Theming
    accentColor?: string;
    buttonText?: string;

    // Callbacks
    onCreate?: (title: string, description: string) => void | Promise<void>;

    // Layout
    style?: StyleProp<ViewStyle>;
};

// ─── Component ────────────────────────────────────────────────────────────────

export default function CreateActionCard({
    title,
    description,
    eyebrow = "Quick Action",
    helperText = "Reusable shortcut",
    image,
    iconName = "shape-plus-outline",
    variant,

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

    onCreate,
    style,
}: Props) {
    const [showModal, setShowModal] = useState(false);
    const [titleValue, setTitleValue] = useState("");
    const [descriptionValue, setDescriptionValue] = useState("");
    const [loading, setLoading] = useState(false);
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const isPostCard = variant === "post" || (!variant && title.trim().toLowerCase() === "add post");

    // ── Helpers ───────────────────────────────────────────────────────────────

    const resetForm = () => {
        setTitleValue("");
        setDescriptionValue("");
    };

    const closeModal = () => {
        if (loading) return;
        resetForm();
        setShowModal(false);
    };

    const openModal = () => {
        setShowModal(true);
    };

    const handleCreate = async () => {
        if (!titleValue.trim()) {
            setToastMsg(`Please enter a ${titleLabel.toLowerCase()}.`);
            return;
        }

        try {
            setLoading(true);
            await onCreate?.(titleValue.trim(), descriptionValue.trim());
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

    const renderIcon = (size: number, color: string, imageStyle = standardStyles.image) => (
        image ? (
            <Image source={image} style={imageStyle} resizeMode="contain" />
        ) : (
            <MaterialCommunityIcons name={iconName} size={size} color={color} />
        )
    );

    const renderPostCard = () => (
        <View style={[styles.card, style]}>
            <View style={styles.backgroundGlowGreen} />
            <View style={styles.backgroundGlowBlue} />

            <View style={styles.topRow}>
                <View style={[styles.graphicWrap, { backgroundColor: accentColor }]}>
                    {renderIcon(30, "#051008", styles.image)}
                </View>

                <View style={styles.copyWrap}>
                    <Text style={styles.eyebrow}>{eyebrow}</Text>
                    <Text style={styles.title}>{title}</Text>
                    <Text style={styles.description}>{description}</Text>
                </View>
            </View>

            <View style={styles.footer}>
                <View style={styles.helperChip}>
                    <Ionicons name="flash" size={14} color={accentColor} />
                    <Text style={[styles.helperText, { color: accentColor }]}> 
                        {helperText}
                    </Text>
                </View>

                <TouchableOpacity
                    style={[styles.button, { backgroundColor: accentColor }]}
                    onPress={openModal}
                    activeOpacity={0.75}
                >
                    <Ionicons name="add" size={18} color="#041007" />
                    <Text style={styles.buttonText}>{buttonText}</Text>
                </TouchableOpacity>
            </View>
        </View>
    );

    const renderStandardCard = () => (
        <TouchableOpacity
            style={[standardStyles.card, style]}
            onPress={openModal}
            activeOpacity={0.86}
        >
            <View style={[standardStyles.accentRail, { backgroundColor: accentColor }]} />

            <View style={standardStyles.contentRow}>
                <View style={standardStyles.iconWrap}>
                    {renderIcon(24, accentColor)}
                </View>

                <View style={standardStyles.copyWrap}>
                    <Text style={standardStyles.eyebrow}>{eyebrow}</Text>
                    <Text style={standardStyles.title}>{title}</Text>
                    <Text style={standardStyles.description}>{description}</Text>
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
                    <Text style={standardStyles.buttonText}>{buttonText}</Text>
                    <Ionicons name="arrow-forward" size={15} color={colors.background} />
                </View>
            </View>
        </TouchableOpacity>
    );

    // ── Render ────────────────────────────────────────────────────────────────

    return (
        <>
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />
            {isPostCard ? renderPostCard() : renderStandardCard()}

            {/* ── Modal ── */}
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
                    <TouchableOpacity
                        style={modalStyles.overlay}
                        activeOpacity={1}
                        onPress={closeModal}
                    >
                        <TouchableOpacity
                            activeOpacity={1}
                            style={modalStyles.container}
                            onPress={(e) => e.stopPropagation()}
                        >
                            <ScrollView
                                showsVerticalScrollIndicator={false}
                                bounces={false}
                                keyboardShouldPersistTaps="handled"
                            >
                                {/* Header */}
                                <View style={modalStyles.header}>
                                    <View style={[modalStyles.headerIcon, { backgroundColor: accentColor }]}>
                                        <MaterialCommunityIcons name={iconName} size={20} color="#051008" />
                                    </View>
                                    <Text style={modalStyles.headerTitle}>
                                        {modalTitle ?? ` ${title}`}
                                    </Text>
                                    <TouchableOpacity
                                        onPress={closeModal}
                                        disabled={loading}
                                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                                        style={modalStyles.closeBtn}
                                    >
                                        <Ionicons name="close" size={22} color="#8EA0BF" />
                                    </TouchableOpacity>
                                </View>

                                <View style={modalStyles.divider} />

                                {/* Form */}
                                <View style={modalStyles.form}>
                                    {/* Title field */}
                                    <View style={modalStyles.formGroup}>
                                        <View style={modalStyles.labelRow}>
                                            <Text style={modalStyles.label}>{titleLabel}</Text>
                                            <Text style={modalStyles.charCount}>
                                                {titleValue.length}/{titleMaxLength}
                                            </Text>
                                        </View>
                                        <TextInput
                                            style={modalStyles.input}
                                            placeholder={titlePlaceholder}
                                            placeholderTextColor={colors.textTertiary}
                                            value={titleValue}
                                            onChangeText={setTitleValue}
                                            editable={!loading}
                                            maxLength={titleMaxLength}
                                            returnKeyType="next"
                                            autoFocus
                                        />
                                    </View>

                                    {/* Description field */}
                                    <View style={modalStyles.formGroup}>
                                        <View style={modalStyles.labelRow}>
                                            <Text style={modalStyles.label}>{descriptionLabel}</Text>
                                            <Text style={modalStyles.charCount}>
                                                {descriptionValue.length}/{descriptionMaxLength}
                                            </Text>
                                        </View>
                                        <TextInput
                                            style={[modalStyles.input, modalStyles.descriptionInput]}
                                            placeholder={descriptionPlaceholder}
                                            placeholderTextColor={colors.textTertiary}
                                            value={descriptionValue}
                                            onChangeText={setDescriptionValue}
                                            editable={!loading}
                                            maxLength={descriptionMaxLength}
                                            multiline
                                            textAlignVertical="top"
                                            returnKeyType="done"
                                            blurOnSubmit
                                        />
                                    </View>
                                </View>

                                {/* Actions */}
                                <View style={modalStyles.buttonGroup}>
                                    <TouchableOpacity
                                        style={modalStyles.cancelBtn}
                                        onPress={closeModal}
                                        disabled={loading}
                                        activeOpacity={0.7}
                                    >
                                        <Text style={modalStyles.cancelText}>Cancel</Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        style={[modalStyles.submitBtn, { backgroundColor: accentColor }]}
                                        onPress={handleCreate}
                                        disabled={loading}
                                        activeOpacity={0.8}
                                    >
                                        {loading ? (
                                            <ActivityIndicator color="#051008" size="small" />
                                        ) : (
                                            <Text style={modalStyles.submitText}>{submitText}</Text>
                                        )}
                                    </TouchableOpacity>
                                </View>
                            </ScrollView>
                        </TouchableOpacity>
                    </TouchableOpacity>
                </KeyboardAvoidingView>
            </Modal>
        </>
    );
}

const standardStyles = StyleSheet.create({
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
        height: 36,
        minWidth: 104,
        paddingHorizontal: 12,
        borderRadius: radii.button,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
    },
    buttonText: {
        color: colors.background,
        fontFamily: fonts.button,
        fontSize: 12,
    },
});

const styles = StyleSheet.create({
    card: {
        backgroundColor: colors.card,
        borderRadius: radii.card,
        padding: spacing.lg,
        borderWidth: 1,
        borderColor: colors.border,
        marginBottom: spacing.lg,
    },
    backgroundGlowGreen: {
        position: "absolute",
        left: -80,
        top: 240,
        width: 180,
        height: 180,
        borderRadius: 999,
        backgroundColor: colors.accentSoft,
        opacity: 0,
        transform: [{ scale: 1.2 }],
    },

    backgroundGlowBlue: {
        position: "absolute",
        right: -60,
        bottom: 120,
        width: 160,
        height: 160,
        borderRadius: 999,
        backgroundColor: colors.accentSoft,
        opacity: 0,
        transform: [{ scale: 1.2 }],
    },
    topRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        marginBottom: spacing.lg,
    },

    graphicWrap: {
        width: 50,
        height: 50,
        borderRadius: radii.input,
        alignItems: "center",
        justifyContent: "center",
    },

    image: {
        width: 32,
        height: 32,
    },

    copyWrap: {
        flex: 1,
    },

    eyebrow: {
        ...type.label,
        color: colors.textTertiary,
        fontSize: 11,
        marginBottom: 4,
    },

    title: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
        marginBottom: 4,
    },

    description: {
        fontFamily: fonts.body,
        fontSize: 12,
        color: colors.textTertiary,
        lineHeight: 16,
    },

    footer: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        gap: spacing.sm,
    },

    helperChip: {
        flex: 1,
        minHeight: 32,
        borderRadius: radii.small,
        backgroundColor: colors.elevated,
        borderWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: 10,
        flexDirection: "row",
        alignItems: "center",
    },

    helperText: {
        marginLeft: 5,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
    },

    button: {
        height: 40,
        minWidth: 76,
        paddingHorizontal: 12,
        borderRadius: radii.button,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
    },

    buttonText: {
        marginLeft: 5,
        fontFamily: fonts.button,
        fontSize: 12,
        color: colors.background,
    },
});

// ─── Modal Styles ─────────────────────────────────────────────────────────────

const modalStyles = StyleSheet.create({
    keyboardAvoid: {
        flex: 1,
    },
    overlay: {
        flex: 1,
        marginTop: 30,
        backgroundColor: colors.overlay,
        justifyContent: "flex-end",
    },
    container: {
        backgroundColor: colors.card,
        borderTopLeftRadius: radii.large,
        borderTopRightRadius: radii.large,
        borderWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: spacing.xxl,
        paddingTop: spacing.xl,
        paddingBottom: spacing.huge,
        maxHeight: "90%",
    },
    header: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginBottom: 20,
    },
    headerIcon: {
        width: 36,
        height: 36,
        borderRadius: 10,
        alignItems: "center",
        justifyContent: "center",
    },
    headerTitle: {
        flex: 1,
        ...type.heading,
        color: colors.text,
    },
    closeBtn: {
        width: 36,
        height: 36,
        borderRadius: radii.button,
        backgroundColor: colors.elevated,
        alignItems: "center",
        justifyContent: "center",
    },
    divider: {
        height: 1,
        backgroundColor: colors.border,
        marginBottom: 24,
    },
    form: {
        gap: 20,
        marginBottom: 28,
    },
    formGroup: {
        gap: 8,
    },
    labelRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
    },
    label: {
        ...type.label,
        color: colors.textTertiary,
    },
    charCount: {
        fontSize: 12,
        color: colors.textTertiary,
    },
    input: {
        ...inputStyle,
        height: 50,
        paddingHorizontal: 16,
        fontFamily: fonts.body,
        fontSize: 15,
    },
    descriptionInput: {
        height: undefined,
        minHeight: 100,
        paddingTop: 14,
        paddingBottom: 14,
    },
    buttonGroup: {
        flexDirection: "row",
        gap: 12,
    },
    cancelBtn: {
        flex: 1,
        height: 50,
        borderRadius: radii.button,
        justifyContent: "center",
        alignItems: "center",
        borderWidth: 1,
        borderColor: colors.borderStrong,
        backgroundColor: "transparent",
    },
    submitBtn: {
        flex: 1,
        height: 50,
        borderRadius: radii.button,
        justifyContent: "center",
        alignItems: "center",
    },
    cancelText: {
        fontFamily: fonts.button,
        fontSize: 15,
        color: colors.text,
    },
    submitText: {
        fontFamily: fonts.button,
        fontSize: 15,
        color: colors.background,
    },
});
