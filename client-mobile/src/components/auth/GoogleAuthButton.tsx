import FontAwesome from "@expo/vector-icons/FontAwesome";
import { ActivityIndicator, Text, TouchableOpacity } from "react-native";

import { createThemedStyles, fonts, radii } from "../../styling/theme";

type Props = {
    label: string;
    loading?: boolean;
    disabled?: boolean;
    onPress: () => void;
};

/**
 * Google is the only social provider that is actually wired up, so it gets a
 * plain full-width button rather than a row of icon circles. The circle-plus-
 * caption treatment only earns its space when there are several providers to
 * compare; with one it was a lot of chrome pointing at a single destination.
 *
 * Shared because Login and Signup rendered byte-identical markup for it.
 */
export default function GoogleAuthButton({
    label,
    loading = false,
    disabled = false,
    onPress,
}: Props) {
    return (
        <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled: disabled || loading, busy: loading }}
            activeOpacity={0.85}
            style={[styles.button, (disabled || loading) && styles.buttonDisabled]}
            disabled={disabled || loading}
            onPress={onPress}
        >
            {loading ? (
                <ActivityIndicator size="small" />
            ) : (
                <>
                    <FontAwesome name="google" size={18} color="#DB4437" />
                    <Text style={styles.label} numberOfLines={1}>
                        {label}
                    </Text>
                </>
            )}
        </TouchableOpacity>
    );
}

const styles = createThemedStyles((colors) => ({
    button: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        minHeight: 52,
        paddingHorizontal: 18,
        borderRadius: radii.button,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
    },
    buttonDisabled: {
        opacity: 0.55,
    },
    label: {
        fontSize: 15,
        fontFamily: fonts.labelStrong,
        color: colors.text,
    },
}));
