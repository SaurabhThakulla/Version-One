import { createThemedStyles } from "../theme";
/* DiaryScreen.css */

import { StyleSheet } from "react-native";
import { colors, fonts, inputStyle, radii, spacing, type } from "../theme";

export default createThemedStyles((colors) => ({
    container: {
        flex: 1,
        backgroundColor: colors.background,
        paddingHorizontal: spacing.lg,
    },

    scrollContent: {
        paddingBottom: 112,
    },

    header: {
        paddingTop: 6,
        paddingBottom: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
    },

    headerIconButton: {
        width: 38,
        height: 38,
        borderRadius: 13,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
    },

    headerCopy: {
        flex: 1,
    },

    headerEyebrow: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        letterSpacing: 0.8,
        textTransform: "uppercase",
    },

    title: {
        marginTop: 2,
        color: colors.textTertiary,
        fontFamily: fonts.display,
        fontSize: 24,
        lineHeight: 30,
    },

    headerRight: {
        flexDirection: "row",
        alignItems: "center",
        gap: 7,
    },

    streakBox: {
        height: 38,
        minWidth: 47,
        borderRadius: 13,
        paddingHorizontal: 10,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 4,
        backgroundColor: colors.accentStrong,
        borderWidth: 1,
        borderColor: colors.accentBorder,
    },

    streakText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        fontWeight: "700",
    },

    dateSelector: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        backgroundColor: colors.card,
        borderRadius: radii.large,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 6,
    },

    dateArrow: {
        width: 40,
        height: 40,
        borderRadius: 14,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: colors.elevated,
    },

    todayBox: {
        flex: 1,
        marginHorizontal: 10,
        minHeight: 42,
        borderRadius: 15,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 9,
        backgroundColor: colors.background,
        borderWidth: 1,
        borderColor: colors.border,
    },

    todayText: {
        color: colors.textTertiary,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
        fontWeight: "700",
    },

    todaySubText: {
        marginTop: 1,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 10,
    },

    calorieCard: {
        marginTop: 14,
        backgroundColor: colors.card,
        borderRadius: 24,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        padding: spacing.lg,
        overflow: "hidden",
    },

    calorieCardGlow: {
        position: "absolute",
        right: -54,
        top: -62,
        width: 160,
        height: 160,
        borderRadius: 80,
        backgroundColor: colors.accentStrong,
    },

    calorieHeaderRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },

    sectionEyebrow: {
        color: colors.accentSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        letterSpacing: 0.8,
        textTransform: "uppercase",
    },

    calorieHeading: {
        marginTop: 3,
        color: colors.textTertiary,
        fontFamily: fonts.heading,
        fontSize: 18,
        lineHeight: 24,
    },

    calorieGoalBtn: {
        borderRadius: radii.pill,
        paddingHorizontal: 12,
        paddingVertical: 8,
        backgroundColor: colors.accentStrong,
        borderWidth: 1,
        borderColor: colors.accentBorder,
    },

    calorieGoalBtnText: {
        fontSize: 10,
        color: colors.accentSecondary,
        fontFamily: fonts.labelStrong,
    },

    calorieTop: {
        marginTop: 18,
        flexDirection: "row",
        alignItems: "stretch",
        gap: 12,
    },

    calorieHero: {
        width: 132,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radii.large,
        paddingVertical: 10,
        backgroundColor: colors.background,
        borderWidth: 1,
        borderColor: colors.border,
    },

    calorieCopy: {
        flex: 1,
    },

    calorieBig: {
        color: colors.textTertiary,
        fontFamily: fonts.display,
        fontSize: 44,
        lineHeight: 50,
        fontWeight: "700",
    },

    goalText: {
        marginTop: 8,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 11,
        lineHeight: 15,
        textAlign: "center",
    },

    circleWrap: {
        width: 126,
        height: 126,
        justifyContent: "center",
        alignItems: "center",
    },

    circleCenter: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: "center",
        alignItems: "center",
    },

    circleText: {
        color: colors.textTertiary,
        fontFamily: fonts.heading,
        fontSize: 25,
        fontWeight: "700",
    },

    circleLabel: {
        marginTop: 1,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 10,
    },

    macroPanel: {
        flex: 1,
        borderRadius: radii.large,
        padding: 12,
        backgroundColor: colors.background,
        borderWidth: 1,
        borderColor: colors.border,
        justifyContent: "center",
        gap: 12,
    },

    macroRow: {
        gap: 6,
    },

    macroHeader: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 8,
    },

    macroLabel: {
        color: colors.textTertiary,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        fontWeight: "700",
    },

    macroValue: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 10,
    },

    macroTrack: {
        height: 6,
        borderRadius: radii.pill,
        backgroundColor: colors.border,
        overflow: "hidden",
    },

    macroFill: {
        height: "100%",
        borderRadius: radii.pill,
        backgroundColor: colors.accent,
    },

    calorieStatsRow: {
        marginTop: 12,
        flexDirection: "row",
        gap: 10,
    },

    calorieStatPill: {
        flex: 1,
        borderRadius: 15,
        paddingVertical: 10,
        paddingHorizontal: 12,
        backgroundColor: colors.background,
        borderWidth: 1,
        borderColor: colors.border,
    },

    statValue: {
        color: colors.textTertiary,
        fontFamily: fonts.bodyStrong,
        fontSize: 15,
    },

    statLabel: {
        marginTop: 2,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 10,
    },

    progressBg: {
        marginTop: 14,
        height: 7,
        borderRadius: radii.pill,
        backgroundColor: colors.border,
        overflow: "hidden",
    },

    progressFill: {
        height: "100%",
        backgroundColor: colors.accent,
        borderRadius: radii.pill,
    },

    sectionHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },


    sectionTitle: {
        marginTop: 2,
        color: colors.textTertiary,
        fontFamily: fonts.heading,
        fontSize: 18,
    },

    mealsList: {
        marginTop: 14,
        gap: 10,
    },

    mealCountText: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
    },

    mealCard: {
        backgroundColor: colors.card,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: colors.border,
        overflow: "hidden",
    },

    mealHeader: {
        minHeight: 70,
        paddingHorizontal: spacing.md,
        paddingVertical: 12,
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 10,
    },

    mealTitleRow: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
    },

    mealIconWrap: {
        width: 42,
        height: 42,
        borderRadius: 21,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentStrong,
        borderWidth: 1,
        borderColor: colors.accentBorder,
    },

    mealTitle: {
        color: colors.textTertiary,
        fontFamily: fonts.heading,
        fontSize: 14,
    },

    mealHelper: {
        marginTop: 3,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 9,
    },

    mealHeaderActions: {
        flexDirection: "row",
        alignItems: "center",
        gap: 7,
    },

    mealLoggedBadge: {
        minHeight: 28,
        borderRadius: radii.pill,
        paddingHorizontal: 9,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
    },

    mealLoggedText: {
        color: colors.accentSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 9,
    },

    mealNavigateButton: {
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.elevated,
        borderWidth: 1,
        borderColor: colors.accentBorder,
    },

    foodList: {
        backgroundColor: colors.background,
        borderTopWidth: 1,
        borderTopColor: colors.border,
    },

    foodRow: {
        padding: 10,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 10,
    },

    foodLeft: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
    },

    foodCopy: {
        flex: 1,
        paddingRight: 8,
    },

    foodNameRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
    },

    foodName: {
        flexShrink: 1,
        color: colors.textTertiary,
        fontFamily: fonts.bodyStrong,
        fontSize: 12,
        fontWeight: "700",
    },

    foodSubtitle: {
        marginTop: 2,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 9,
    },

    foodMacroText: {
        marginTop: 4,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 9,
    },

    foodRight: {
        alignItems: "flex-end",
    },

    foodActions: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },

    deleteFoodButton: {
        width: 30,
        height: 30,
        borderRadius: 10,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.elevated,
        borderWidth: 1,
        borderColor: colors.border,
    },

    foodKcal: {
        color: colors.accent,
        fontFamily: fonts.bodyStrong,
        fontSize: 13,
        fontWeight: "700",
    },

    foodKcalText: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 9,
    },

    loadingCard: {
        marginTop: 14,
        minHeight: 110,
        borderRadius: radii.large,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: "center",
        justifyContent: "center",
        gap: 9,
    },

    loadingText: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 12,
    },

    errorText: {
        color: colors.danger,
        fontSize: 12,
    },

    retryBtn: {
        borderRadius: 10,
        backgroundColor: colors.accent,
        paddingHorizontal: 14,
        paddingVertical: 8,
    },

    retryText: {
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 11,
        fontWeight: "700",
    },

    modalBackdrop: {
        flex: 1,
        justifyContent: "center",
        padding: 18,
        backgroundColor: colors.overlay,
    },

    modalCard: {
        maxHeight: "90%",
        borderRadius: radii.large,
        padding: spacing.lg,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
    },

    modalHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },

    modalEyebrow: {
        ...type.label,
        color: colors.accent,
        fontSize: 10,
    },

    modalTitle: {
        marginTop: 4,
        ...type.heading,
        color: colors.textTertiary,
    },

    modalCloseBtn: {
        width: 34,
        height: 34,
        borderRadius: 10,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.elevated,
    },

    modalDescription: {
        marginTop: 10,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 12,
    },

    inputLabel: {
        marginTop: 15,
        marginBottom: 6,
        ...type.label,
        color: colors.textTertiary,
        fontSize: 11,
    },

    modalInput: {
        ...inputStyle,
        minHeight: 48,
        borderRadius: radii.input,
        paddingHorizontal: 12,
        backgroundColor: colors.background,
        borderColor: colors.border,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 13,
    },

    servingRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },

    servingInput: {
        flex: 1,
    },

    unitPill: {
        minHeight: 43,
        borderRadius: 10,
        paddingHorizontal: 14,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.elevated,
    },

    unitText: {
        color: colors.textSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        fontWeight: "600",
    },

    modalErrorText: {
        marginTop: 11,
        color: colors.danger,
        fontSize: 11,
    },

    modalActions: {
        marginTop: 18,
        flexDirection: "row",
        justifyContent: "flex-end",
        gap: 9,
    },

    cancelBtn: {
        borderRadius: 10,
        paddingHorizontal: 15,
        paddingVertical: 11,
        backgroundColor: colors.elevated,
    },

    cancelBtnText: {
        color: colors.textTertiary,
        fontFamily: fonts.button,
        fontSize: 12,
        fontWeight: "700",
    },

    saveFoodBtn: {
        minWidth: 92,
        borderRadius: 10,
        paddingHorizontal: 15,
        paddingVertical: 11,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accent,
    },

    saveFoodBtnDisabled: {
        opacity: 0.65,
    },

    saveFoodBtnText: {
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 12,
        fontWeight: "700",
    },
}));
