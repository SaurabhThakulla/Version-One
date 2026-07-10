import { createThemedStyles } from "../theme";
import { StyleSheet } from "react-native";
import { colors, fonts, radii, spacing } from "../theme";

export const styles = createThemedStyles((colors) => ({
    wrapper: {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        paddingHorizontal: 0,
        paddingTop: spacing.xs,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        backgroundColor: colors.card,
    },

    row: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        minHeight: 60,
        paddingHorizontal: spacing.md,
        paddingTop: spacing.sm,
        paddingBottom: spacing.sm,
        backgroundColor: "transparent",
    },

    navItem: {
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: 0,
        minWidth: 0,
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.xs,
        paddingHorizontal: 2,
        paddingBottom: spacing.xs,
    },

    iconWrap: {
        width: 30,
        height: 30,
        color: colors.textSecondary,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
    },

    activeIconWrap: {
        width: 32,
        height: 32,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
    },

    activeText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 9,
        lineHeight: 11,
        maxWidth: "100%",
        textAlign: "center",
    },

    inactiveText: {
        color: colors.accent,
        fontFamily: fonts.label,
        fontSize: 9,
        lineHeight: 11,
        maxWidth: "100%",
        textAlign: "center",
    },

    centerSlot: {
        flexGrow: 0,
        flexShrink: 0,
        flexBasis: 62,
        minWidth: 62,
        alignItems: "center",
    },

    centerGlow: {
        position: "absolute",
        top: 6,
        width: 64,
        height: 64,
        borderRadius: radii.pill,
        backgroundColor: colors.accentSoft,
    },

    centerButton: {
        width: 58,
        height: 58,
        borderRadius: 999,
        marginTop: -30,
        backgroundColor: colors.accent,
        alignItems: "center",
        justifyContent: "center",
    },
}));
