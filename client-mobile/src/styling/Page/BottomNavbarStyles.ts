import { createThemedStyles } from "../theme";
import { fonts, radii, spacing } from "../theme";

export const styles = createThemedStyles((colors) => ({
    wrapper: {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 30,
        paddingHorizontal: spacing.md,
        paddingTop: spacing.sm,
        backgroundColor: "transparent",
    },

    row: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        minHeight: 66,
        paddingHorizontal: spacing.xs,
        paddingVertical: 6,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: radii.large,
        backgroundColor: colors.card,
        shadowColor: "#000000",
        shadowOffset: { width: 0, height: -3 },
        shadowOpacity: 0.12,
        shadowRadius: 10,
        elevation: 8,
    },

    navItem: {
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: 0,
        minWidth: 0,
        minHeight: 52,
        alignItems: "center",
        justifyContent: "center",
        gap: 1,
        paddingHorizontal: spacing.xs,
        borderRadius: radii.card,
    },

    // Wraps a tab's icon and label when a tutorial can point at it. Laid out
    // like the tab itself, so the tab looks the same either way.
    tabTarget: {
        alignSelf: "stretch",
        alignItems: "center",
        justifyContent: "center",
        gap: 1,
    },

    activeNavItem: {
        backgroundColor: "transparent",
    },

    pressedItem: {
        opacity: 0.65,
        transform: [{ scale: 0.96 }],
    },

    iconWrap: {
        width: 29,
        height: 29,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
    },

    activeIconWrap: {
        width: 34,
        height: 34,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "transparent",
    },

    // Unread dot over a tab icon. The card-coloured ring keeps it readable
    // where it overlaps the icon underneath.
    badgeDot: {
        position: "absolute",
        top: 0,
        right: 0,
        width: 11,
        height: 11,
        borderRadius: radii.pill,
        backgroundColor: colors.accentSecondary,
        borderWidth: 2,
        borderColor: colors.card,
    },

    activeText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        lineHeight: 13,
        maxWidth: "100%",
        textAlign: "center",
    },

    inactiveText: {
        color: colors.textMuted,
        fontFamily: fonts.label,
        fontSize: 10,
        lineHeight: 13,
        maxWidth: "100%",
        textAlign: "center",
    },

    centerSlot: {
        flexGrow: 0,
        flexShrink: 0,
        flexBasis: 60,
        minWidth: 60,
        minHeight: 52,
        alignItems: "center",
        justifyContent: "center",
    },

    centerGlow: {
        position: "absolute",
        top: -13,
        width: 62,
        height: 62,
        borderRadius: radii.pill,
        backgroundColor: colors.accentSoft,
    },

    // Holds the button's raise, so the tutorial measures it where it shows.
    centerTarget: {
        marginTop: -20,
        borderRadius: radii.pill,
    },

    centerButton: {
        width: 54,
        height: 54,
        borderRadius: radii.pill,
        borderWidth: 4,
        borderColor: colors.card,
        backgroundColor: colors.accent,
        alignItems: "center",
        justifyContent: "center",
        shadowColor: colors.accent,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 10,
    },
}));
