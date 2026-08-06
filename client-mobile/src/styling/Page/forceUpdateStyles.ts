import { createThemedStyles, fonts, radii, spacing, type } from "../theme";

export const styles = createThemedStyles((colors) => ({
    safe: { flex: 1, backgroundColor: colors.background },
    content: {
        flex: 1,
        paddingHorizontal: spacing.xl,
        alignItems: "center",
        justifyContent: "center",
    },
    logo: {
        width: 64,
        height: 64,
        borderRadius: 16,
    },
    title: {
        ...type.display,
        color: colors.text,
        textAlign: "center",
        marginTop: spacing.xl,
    },
    message: {
        ...type.body,
        color: colors.textSecondary,
        textAlign: "center",
        marginTop: spacing.sm,
    },
    versionRow: {
        ...type.caption,
        color: colors.textMuted,
        textAlign: "center",
        marginTop: spacing.lg,
    },
    primary: {
        minHeight: 54,
        width: "100%",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radii.pill,
        backgroundColor: colors.accent,
        marginTop: spacing.xxl,
        paddingHorizontal: spacing.lg,
    },
    primaryDisabled: {
        opacity: 0.6,
    },
    primaryText: {
        fontFamily: fonts.button,
        fontSize: 15,
        color: colors.onAccent,
    },
}));
