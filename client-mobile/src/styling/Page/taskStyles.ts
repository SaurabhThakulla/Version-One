import { createThemedStyles } from "../theme";
import { StyleSheet } from "react-native";
import { colors, fonts, radii, spacing, type } from "../theme";

export const styles = createThemedStyles((colors) => ({

    container: {
        flex: 1,
        backgroundColor: colors.background,
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.xl,
    },

    statsRow: {
        flexDirection: "row",
        gap: spacing.md,
        marginBottom: spacing.xxl,
    },

    statCard: {
        flex: 1,
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.sm,
    },

    statLabel: {
        ...type.label,
        color: colors.textTertiary,
    },

    statValue: {
        color: colors.text,
        fontFamily: fonts.display,
        fontSize: 36,
        marginTop: spacing.sm,
    },

    composer: {
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: colors.card,
        padding: 10,
        borderRadius: 22,
        borderWidth: 1,
        borderColor: colors.border,

    },

    input: {
        flex: 1,
        color: colors.text,
        fontSize: 15,
        paddingHorizontal: 10,
        fontWeight: "500",
    },

    addButton: {
        width: 52,
        height: 52,
        borderRadius: 18,
        backgroundColor: colors.accent,
        justifyContent: "center",
        alignItems: "center",

    },

    addButtonText: {
        fontSize: 28,
        fontWeight: "800",
        color: colors.onAccent,
        marginTop: -2,
    },

    taskList: {
        paddingTop: spacing.sm,
        paddingBottom: 120,
    },

    taskCard: {
        minHeight: 64,
        height: 64,
        backgroundColor: colors.card,
        paddingHorizontal: spacing.lg,
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        borderWidth: 1,
        borderColor: colors.border,
    },

    taskDone: {
        opacity: 0.6,
    },

    taskLeft: {
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        flex: 1,
    },

    checkButton: {
        width: 24,
        height: 24,
        borderRadius: 6,
        borderWidth: 1.5,
        borderColor: colors.borderStrong,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "transparent",
        overflow: "hidden",
    },

    checkButtonFill: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: colors.accent,
    },

    checkButtonDone: {
        backgroundColor: colors.accent,
        borderColor: colors.accent,
    },

    checkText: {
        color: colors.onAccent,
        fontSize: 13,
        fontWeight: "800",
    },

    taskName: {
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 15,
        flex: 1,
        lineHeight: 22,
    },

    taskNameDone: {
        textDecorationLine: "line-through",
        color: colors.textTertiary,
    },

    taskTag: {
        fontSize: 11,
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        backgroundColor: colors.accentSoft,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        overflow: "hidden",
    },

}));
