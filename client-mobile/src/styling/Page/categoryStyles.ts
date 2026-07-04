import { createThemedStyles } from "../theme";
import { StyleSheet } from "react-native";
import { colors, fonts, radii, type } from "../theme";

export const styles = createThemedStyles((colors) => ({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },

    scrollContainer: {
        paddingHorizontal: 18,
        paddingTop: 8,
        paddingBottom: 120,
        alignItems: "stretch",
    },

    statsRow: {
        flexDirection: "row",
        gap: 10,
        marginVertical: 16,
        alignItems: "center",
        marginHorizontal: -18,
    },

    statCard: {
        flex: 1,
        minWidth: 0,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.homeCardSurface,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 12,
    },

    statLabel: {
        ...type.label,
        color: colors.textTertiary,
        fontSize: 10,
        marginBottom: 6,
        textAlign: "center",
    },

    statValue: {
        color: colors.text,
        fontFamily: fonts.display,
        fontSize: 28,
        lineHeight: 28,
        marginBottom: 4,
        textAlign: "center",
    },

    statNote: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 9,
        lineHeight: 14,
        textAlign: "center",
    },

    actionCard: {
        marginHorizontal: -18,
    },

    sectionHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 20,
        marginBottom: 14,
    },

    sectionTitle: {
        ...type.heading,
        color: colors.text,
    },

    sectionRight: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 12,
    },

    categoryCard: {
        width: "100%",
        backgroundColor: colors.homeCardSurface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: radii.card,
        padding: 16,
        marginBottom: 12,
        overflow: "hidden",
    },

    categoryCardWrap: {
        position: "relative",
        marginHorizontal: -18,
    },

    categoryCardWrapActive: {
        zIndex: 20,
    },

    backgroundGlowTop: {
        position: "absolute",
        top: -110,
        left: -60,
        width: 220,
        height: 220,
        borderRadius: 999,
        backgroundColor: "transparent",
    },

    backgroundGlowLeft: {
        position: "absolute",
        left: -130,
        top: 300,
        width: 260,
        height: 260,
        borderRadius: 999,
        backgroundColor: "transparent",
    },

    backgroundGlowRight: {
        position: "absolute",
        right: -120,
        top: 520,
        width: 220,
        height: 220,
        borderRadius: 999,
        backgroundColor: "transparent",
    },


    categoryShine: {
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        height: 1,
    },

    categoryTop: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginBottom: 14,
    },

    categoryIcon: {
        width: 46,
        height: 46,
        borderRadius: 14,
        justifyContent: "center",
        alignItems: "center",
    },

    categoryIconText: {
        color: colors.onAccent,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
    },

    categoryContent: {
        flex: 1,
        paddingRight: 36,
    },

    categoryTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 15,
        marginBottom: 3,
    },

    categoryDescription: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 11,
        lineHeight: 16,
    },

    taskBadge: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        borderWidth: 1,
    },

    taskBadgeText: {
        fontSize: 10,
        fontWeight: "700",
    },

    progressBar: {
        width: "100%",
        height: 3,
        backgroundColor: colors.border,
        borderRadius: 999,
        overflow: "hidden",
        marginBottom: 9,
    },

    progressFill: {
        height: "100%",
        borderRadius: 999,
    },

    progressBottom: {
        flexDirection: "row",
        justifyContent: "space-between",
    },

    progressText: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 10,
    },

    categoryMenuButton: {
        position: "absolute",
        top: 12,
        right: 12,
        zIndex: 12,
        width: 34,
        height: 34,
        borderRadius: radii.input,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surfaceMuted,
        borderWidth: 1,
        borderColor: colors.border,
    },

    categoryMenu: {
        position: "absolute",
        top: 48,
        right: 12,
        zIndex: 14,
        width: 136,
        borderRadius: radii.input,
        overflow: "hidden",
        backgroundColor: colors.surfaceMuted,
        borderWidth: 1,
        borderColor: colors.borderStrong,
    },

    categoryMenuItem: {
        minHeight: 42,
        paddingHorizontal: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 9,
    },

    categoryMenuDivider: {
        height: 1,
        backgroundColor: colors.border,
    },

    categoryMenuText: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
    },

    categoryMenuDangerText: {
        color: colors.danger,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
    },

    modalRoot: {
        flex: 1,
        backgroundColor: colors.overlay,
        justifyContent: "center",
        padding: 20,
    },

    modalCard: {
        borderRadius: 18,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.homeCardSurface,
        padding: 18,
    },

    modalTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
        fontWeight: "800",
        marginBottom: 8,
    },

    modalText: {
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 13,
        lineHeight: 18,
        marginBottom: 14,
    },

    editInput: {
        minHeight: 48,
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.background,
        color: colors.text,
        paddingHorizontal: 13,
        fontFamily: fonts.body,
        fontSize: 14,
    },

    modalActions: {
        marginTop: 16,
        flexDirection: "row",
        justifyContent: "flex-end",
        gap: 10,
    },

    modalCancelButton: {
        minHeight: 42,
        paddingHorizontal: 14,
        borderRadius: radii.button,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
    },

    modalCancelText: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
    },

    modalPrimaryButton: {
        minHeight: 42,
        paddingHorizontal: 16,
        borderRadius: radii.button,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accent,
    },

    modalPrimaryText: {
        color: colors.onAccent,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
    },

    actionDisabled: {
        opacity: 0.55,
    },
}));
