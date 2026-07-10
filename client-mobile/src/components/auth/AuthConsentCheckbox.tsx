import { Ionicons } from "@expo/vector-icons";
import { Text, TouchableOpacity, View } from "react-native";

import { LEGAL_LINKS, openLegalLink } from "../../config/legalLinks";
import { createThemedStyles, fonts, radii, spacing } from "../../styling/theme";

type Props = {
    checked: boolean;
    onChange: (checked: boolean) => void;
    actionText: string;
    accentColor: string;
};

export default function AuthConsentCheckbox({
    checked,
    onChange,
    actionText,
    accentColor,
}: Props) {
    return (
        <TouchableOpacity
            activeOpacity={0.82}
            accessibilityRole="checkbox"
            accessibilityState={{ checked }}
            accessibilityLabel={`${actionText} Terms and Conditions and Privacy Policy`}
            style={styles.row}
            onPress={() => onChange(!checked)}
        >
            <View
                style={[
                    styles.box,
                    checked
                        ? { borderColor: accentColor, backgroundColor: accentColor }
                        : styles.boxUnchecked,
                ]}
            >
                {checked ? <Ionicons name="checkmark" size={16} color="#FFFFFF" /> : null}
            </View>
            <Text style={styles.text}>
                {actionText}{" "}
                <Text
                    style={[styles.link, { color: accentColor }]}
                    onPress={() => openLegalLink(LEGAL_LINKS.termsAndConditions)}
                >
                    Terms and Conditions
                </Text>
                {" "}and{" "}
                <Text
                    style={[styles.link, { color: accentColor }]}
                    onPress={() => openLegalLink(LEGAL_LINKS.privacyPolicy)}
                >
                    Privacy Policy
                </Text>
            </Text>
        </TouchableOpacity>
    );
}

const styles = createThemedStyles((colors) => ({
    row: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: spacing.sm,
        marginBottom: 18,
        paddingHorizontal: 2,
    },
    box: {
        width: 24,
        height: 24,
        borderRadius: radii.small,
        borderWidth: 2,
        alignItems: "center",
        justifyContent: "center",
        marginTop: 1,
        flexShrink: 0,
        shadowColor: "#000000",
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.18,
        shadowRadius: 2,
        elevation: 2,
    },
    boxUnchecked: {
        backgroundColor: colors.surfaceMuted,
        borderColor: colors.textTertiary,
    },
    text: {
        flex: 1,
        minWidth: 0,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 11.5,
        lineHeight: 18,
    },
    link: {
        fontFamily: fonts.labelStrong,
    },
}));
