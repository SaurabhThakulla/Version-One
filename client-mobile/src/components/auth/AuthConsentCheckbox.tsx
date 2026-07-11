import { Ionicons } from "@expo/vector-icons";
import { Text, TouchableOpacity, View } from "react-native";

import { LEGAL_LINKS, openLegalLink } from "../../config/legalLinks";
import { createThemedStyles, fonts, spacing } from "../../styling/theme";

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
            hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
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
                {checked ? <Ionicons name="checkmark" size={14} color="#FFFFFF" /> : null}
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
        alignItems: "center",
        gap: 10,
        marginBottom: 18,
        paddingHorizontal: spacing.xs,
        paddingVertical: 4,
    },
    box: {
        width: 20,
        height: 20,
        borderRadius: 6,
        borderWidth: 1.5,
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
    },
    boxUnchecked: {
        backgroundColor: colors.surface,
        borderColor: colors.borderStrong,
    },
    text: {
        flex: 1,
        minWidth: 0,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 17,
    },
    link: {
        fontFamily: fonts.labelStrong,
    },
}));
