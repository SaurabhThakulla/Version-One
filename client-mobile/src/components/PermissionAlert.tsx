import Constants, { ExecutionEnvironment } from "expo-constants";
import { Ionicons } from "@expo/vector-icons";
import {
    ActivityIndicator,
    Modal,
    Text,
    TouchableOpacity,
    View,
} from "react-native";

import {
    colors,
    createThemedStyles,
    fonts,
    radii,
    spacing,
    type as typography,
} from "../styling/theme";

/**
 * Expo Go cannot grant the native camera or Health Connect permissions these
 * screens rely on, so the alert explains that instead of opening a system
 * prompt that would never resolve.
 */
export const isExpoGo =
    Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

type PermissionAlertProps = {
    visible: boolean;
    icon: React.ComponentProps<typeof Ionicons>["name"];
    title: string;
    message: string;
    /** What the feature needs, named for the Expo Go explanation. */
    featureName: string;
    confirmLabel?: string;
    isRequesting?: boolean;
    onConfirm: () => void;
    onDismiss: () => void;
};

/**
 * Aurax-styled permission prompt, shown in place of the old onboarding
 * permissions page. Asking at the point of use means the request has obvious
 * context, and a decline no longer blocks getting into the app.
 */
export default function PermissionAlert({
    visible,
    icon,
    title,
    message,
    featureName,
    confirmLabel = "Allow access",
    isRequesting = false,
    onConfirm,
    onDismiss,
}: PermissionAlertProps) {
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
                    <Text style={styles.message}>
                        {isExpoGo
                            ? `You are running Aurax Fit in Expo Go, which cannot grant ${featureName}. Use a development or production build to verify this feature.`
                            : message}
                    </Text>

                    {isExpoGo ? (
                        <TouchableOpacity
                            accessibilityRole="button"
                            activeOpacity={0.86}
                            style={styles.primaryButton}
                            onPress={onDismiss}
                        >
                            <Text style={styles.primaryText}>Got it</Text>
                        </TouchableOpacity>
                    ) : (
                        <>
                            <TouchableOpacity
                                accessibilityRole="button"
                                activeOpacity={0.86}
                                disabled={isRequesting}
                                style={[
                                    styles.primaryButton,
                                    isRequesting && styles.primaryButtonDisabled,
                                ]}
                                onPress={onConfirm}
                            >
                                {isRequesting ? (
                                    <ActivityIndicator color={colors.onAccent} />
                                ) : (
                                    <Text style={styles.primaryText}>{confirmLabel}</Text>
                                )}
                            </TouchableOpacity>

                            <TouchableOpacity
                                accessibilityRole="button"
                                activeOpacity={0.86}
                                disabled={isRequesting}
                                style={styles.secondaryButton}
                                onPress={onDismiss}
                            >
                                <Text style={styles.secondaryText}>Not now</Text>
                            </TouchableOpacity>
                        </>
                    )}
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
    primaryButtonDisabled: { opacity: 0.6 },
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
