import { Ionicons } from "@expo/vector-icons";
import { Modal, Text, TouchableOpacity, View } from "react-native";

import {
    colors,
    createThemedStyles,
    fonts,
    radii,
    spacing,
    type as typography,
} from "../../styling/theme";

type AppAlertProps = {
    visible: boolean;
    icon: React.ComponentProps<typeof Ionicons>["name"];
    title: string;
    message: string;
    /** The main action; the alert only offers "close" without one. */
    confirmLabel?: string;
    onConfirm?: () => void;
    dismissLabel?: string;
    onDismiss: () => void;
};

/**
 * Aurax-styled alert, in place of the system Alert: the same card, icon and
 * buttons as the permission prompt, for any message that needs an answer.
 */
export default function AppAlert({
    visible,
    icon,
    title,
    message,
    confirmLabel,
    onConfirm,
    dismissLabel,
    onDismiss,
}: AppAlertProps) {
    const hasConfirm = Boolean(confirmLabel && onConfirm);

    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            statusBarTranslucent
            onRequestClose={onDismiss}
        >
            <View style={styles.backdrop}>
                <View style={styles.card}>
                    <View style={styles.iconWrap}>
                        <Ionicons name={icon} size={26} color={colors.accent} />
                    </View>

                    <Text style={styles.title}>{title}</Text>
                    <Text style={styles.message}>{message}</Text>

                    {hasConfirm ? (
                        <TouchableOpacity
                            accessibilityRole="button"
                            activeOpacity={0.86}
                            style={styles.primaryButton}
                            onPress={onConfirm}
                        >
                            <Text style={styles.primaryText}>{confirmLabel}</Text>
                        </TouchableOpacity>
                    ) : null}

                    <TouchableOpacity
                        accessibilityRole="button"
                        activeOpacity={0.86}
                        style={hasConfirm ? styles.secondaryButton : styles.primaryButton}
                        onPress={onDismiss}
                    >
                        <Text style={hasConfirm ? styles.secondaryText : styles.primaryText}>
                            {dismissLabel ?? (hasConfirm ? "Not now" : "OK")}
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>
        </Modal>
    );
}

const styles = createThemedStyles((colors) => ({
    backdrop: {
        flex: 1,
        backgroundColor: "rgba(0,0,0,0.6)",
        alignItems: "center",
        justifyContent: "center",
        padding: spacing.xl,
    },
    card: {
        width: "100%",
        maxWidth: 380,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        padding: spacing.xl,
        alignItems: "center",
    },
    iconWrap: {
        width: 52,
        height: 52,
        borderRadius: 26,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
        marginBottom: spacing.md,
    },
    title: {
        ...typography.heading,
        color: colors.text,
        textAlign: "center",
    },
    message: {
        ...typography.body,
        color: colors.textSecondary,
        textAlign: "center",
        marginTop: spacing.sm,
    },
    primaryButton: {
        alignSelf: "stretch",
        minHeight: 50,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radii.button,
        backgroundColor: colors.accent,
        marginTop: spacing.xl,
    },
    primaryText: {
        fontFamily: fonts.button,
        fontSize: 15,
        color: colors.onAccent,
    },
    secondaryButton: {
        alignSelf: "stretch",
        minHeight: 44,
        alignItems: "center",
        justifyContent: "center",
        marginTop: spacing.xs,
    },
    secondaryText: {
        fontFamily: fonts.labelStrong,
        fontSize: 13,
        color: colors.textSecondary,
    },
}));
