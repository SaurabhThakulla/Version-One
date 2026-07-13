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
        <View style={styles.row}>
            <TouchableOpacity
                activeOpacity={0.82}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                accessibilityLabel={`${actionText} Terms and Conditions and Privacy Policy`}
                style={styles.toggle}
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
            </TouchableOpacity>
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
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        marginBottom: 18,
        paddingHorizontal: spacing.xs,
        paddingVertical: 4,
    },
    toggle: {
        width: 36,
        height: 36,
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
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
