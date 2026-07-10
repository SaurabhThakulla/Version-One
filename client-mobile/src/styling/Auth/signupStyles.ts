import { createThemedStyles } from "../theme";
import { StyleSheet } from "react-native";
import { colors, fonts, radii, spacing, type } from "../theme";

export const styles = createThemedStyles((colors) => ({
    scrollContainer: {
        flexGrow: 1,
        marginTop: 40,
        justifyContent: "center",
        paddingHorizontal: 4,
        paddingBottom: 30,
    },

    headerWrapper: {
        alignItems: "center",
        marginBottom: 22,
    },

    headerRow: {
        flexDirection: "row",
        alignItems: "center",
    },

    heading: {
        ...type.heading,
        fontSize: 24,
        color: colors.text,
        letterSpacing: 0.3,
    },

    logo: {
        width: 44,
        height: 44,
        borderRadius: radii.pill,
        backgroundColor: colors.card,
        marginLeft: 10,
    },

    headingLine: {
        width: 34,
        height: 3,
        borderRadius: 999,
        backgroundColor: colors.accent,
        marginTop: 10,
        alignSelf: "flex-start",
        marginLeft: 18,
    },

    formCard: {
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: radii.card,
        paddingHorizontal: 22,
        paddingVertical: 24,
    },

    inputWrapper: {
        marginBottom: 18,
    },
    

    label: {
        color: colors.text,
        fontSize: 14,
        fontWeight: "600",
        marginBottom: 8,
    },

    input: {
        minHeight: 56,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 14,
        paddingHorizontal: 16,
        paddingVertical: 12,
        color: colors.text,
        fontSize: 14,
    },
    inputFocused: {
        borderColor: colors.accent,
        borderWidth: 1.5,
    },

    termsWrapper: {
        flexDirection: "row",
        alignItems: "center",
        marginTop: 2,
        marginBottom: 20,
    },

    checkbox: {
        width: 18,
        height: 18,
        minWidth: 18,
        minHeight: 18,
        flexShrink: 0,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        backgroundColor: colors.surface,
        borderRadius: 5,
        marginRight: 16,
        alignSelf: "center",
        alignItems: "center",
        justifyContent: "center",
    },

    checkboxChecked: {
        backgroundColor: colors.accent,
        borderColor: colors.accent,
    },

    termsText: {
        flex: 1,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 18,
    },

    linkText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
    },

    primaryButton: {
        minHeight: 54,
        borderRadius: 14,
        backgroundColor: colors.accent,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.md,
    },

    primaryButtonText: {
        color: colors.onAccent,
        fontSize: 16,
        fontWeight: "700",
    },

    dividerWrapper: {
        flexDirection: "row",
        alignItems: "center",
        marginVertical: 26,
    },

    dividerLine: {
        flex: 1,
        height: 1,
        backgroundColor: colors.border,
    },

    dividerText: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 12,
        marginHorizontal: 12,
    },

    socialWrapper: {
        flexDirection: "row",
        justifyContent: "space-between",
        gap: 10,
    },

    socialButton: {
        flex: 1,
        minHeight: 56,
        minWidth: 0,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: radii.button,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        paddingHorizontal: 14,
        paddingVertical: spacing.sm,
    },

    socialText: {
        flexShrink: 1,
        color: colors.text,
        fontFamily: fonts.label,
        fontSize: 13,
        fontWeight: "500",
        textAlign: "center",
    },

    footerWrapper: {
        marginTop: 26,
        flexDirection: "row",
        justifyContent: "center",
        alignItems: "center",
    },

    footerText: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 13,
    },

    footerLink: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        marginLeft: 6,
    },
    
}));



