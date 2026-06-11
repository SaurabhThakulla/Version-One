/* DiaryScreen.css */

import { StyleSheet } from "react-native";
import { colors, fonts, inputStyle, radii, spacing, type } from "../theme";

export default StyleSheet.create({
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
        color: colors.text,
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
        backgroundColor: colors.accentSoft,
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
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },

    todayText: {
        color: colors.text,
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
        borderColor: colors.border,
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
        backgroundColor: colors.accentSoft,
    },

    calorieHeaderRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },

    sectionEyebrow: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        letterSpacing: 0.8,
        textTransform: "uppercase",
    },

    calorieHeading: {
        marginTop: 3,
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
        lineHeight: 24,
    },

    calorieGoalBtn: {
        borderRadius: radii.pill,
        paddingHorizontal: 12,
        paddingVertical: 8,
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
    },

    calorieGoalBtnText: {
        fontSize: 10,
        color: colors.accent,
        fontFamily: fonts.labelStrong,
    },

    calorieTop: {
        marginTop: 18,
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 14,
    },

    calorieCopy: {
        flex: 1,
    },

    calorieBig: {
        color: colors.text,
        fontFamily: fonts.display,
        fontSize: 44,
        lineHeight: 50,
        fontWeight: "700",
    },

    goalText: {
        marginTop: 4,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 17,
    },

    circleWrap: {
        width: 74,
        height: 74,
        justifyContent: "center",
        alignItems: "center",
    },

    circleCenter: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: "center",
        alignItems: "center",
    },

    circleText: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 17,
        fontWeight: "700",
    },

    circleLabel: {
        marginTop: -2,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 9,
    },

    calorieStatsRow: {
        marginTop: 18,
        flexDirection: "row",
        gap: 10,
    },

    calorieStatPill: {
        flex: 1,
        borderRadius: 15,
        paddingVertical: 10,
        paddingHorizontal: 12,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },

    statValue: {
        color: colors.text,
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

    macrosCard: {
        marginTop: 12,
        backgroundColor: colors.card,
        borderRadius: 22,
        padding: 18,
        borderWidth: 1,
        borderColor: colors.border,
    },

    macroRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        gap: 12,
    },

    sectionHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },


    sectionTitle: {
        marginTop: 2,
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
    },

    verticalLine: {
        width: 1,
        height: 35,
        backgroundColor: colors.border,
    },

    macroItem: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },

    kcalBadge: {
        minHeight: 34,
        paddingHorizontal: 10,
        borderRadius: radii.pill,
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
    },

    kcalBadgeText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
    },

    energySummary: {
        marginTop: 16,
        minHeight: 72,
        borderRadius: 16,
        paddingHorizontal: 12,
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },

    energyStat: {
        flex: 1,
        minWidth: 0,
        flexDirection: "row",
        alignItems: "center",
        gap: 9,
    },

    energyIconWrap: {
        width: 34,
        height: 34,
        borderRadius: 12,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
    },

    energyCopy: {
        flex: 1,
        minWidth: 0,
    },

    energyLabel: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 9,
    },

    energyValue: {
        marginTop: 2,
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 15,
    },

    energyUnit: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 9,
    },

    energyDivider: {
        width: 1,
        height: 34,
        marginHorizontal: 11,
        backgroundColor: colors.border,
    },

    macroBarHeader: {
        marginTop: 17,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
    },

    macroBarTitle: {
        color: colors.textSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
    },

    macroBarMeta: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 9,
    },

    macroBar: {
        marginTop: 9,
        height: 9,
        borderRadius: radii.pill,
        backgroundColor: colors.border,
        overflow: "hidden",
    },

    macroBarFill: {
        width: "100%",
        height: "100%",
        flexDirection: "row",
        borderRadius: radii.pill,
        overflow: "hidden",
    },

    proteinFill: {
        backgroundColor: colors.accent,
    },

    carbsFill: {
        backgroundColor: "#5CCEFF",
    },

    fatFill: {
        backgroundColor: "#C78CFF",
    },

    macroGrid: {
        marginTop: 14,
        flexDirection: "row",
        alignItems: "stretch",
        gap: 6,
    },

    macroTile: {
        flex: 1,
        minWidth: 0,
        minHeight: 112,
        borderRadius: 16,
        paddingHorizontal: 10,
        paddingVertical: 11,
        alignItems: "flex-start",
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },

    macroIconWrap: {
        width: 30,
        height: 30,
        borderRadius: 11,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
    },

    macroValue: {
        marginTop: 10,
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 15,
        fontWeight: "700",
    },

    macroSub: {
        marginTop: 2,
        color: colors.textSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
    },

    macroDetail: {
        marginTop: 2,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 8,
    },

    mealsList: {
        marginTop: 14,
        gap: 11,
    },

    mealCountText: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
    },

    mealCard: {
        backgroundColor: colors.card,
        borderRadius: radii.large,
        padding: spacing.md,
        borderWidth: 1,
        borderColor: colors.border,
    },

    mealHeader: {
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
        width: 38,
        height: 38,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
    },

    mealTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 15,
    },

    mealHelper: {
        marginTop: 1,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 10,
    },

    mealKcalPill: {
        minWidth: 70,
        alignItems: "flex-end",
    },

    mealKcal: {
        color: colors.accent,
        fontFamily: fonts.bodyStrong,
        fontSize: 14,
        fontWeight: "700",
    },

    kcalSmall: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 9,
        fontWeight: "500",
    },

    emptyMealBox: {
        marginTop: 12,
        borderRadius: 16,
        padding: 14,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderStyle: "dashed",
        borderColor: colors.borderStrong,
    },

    emptyMealTitle: {
        color: colors.textSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
    },

    emptyMealText: {
        marginTop: 4,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 10,
        lineHeight: 15,
    },

    foodList: {
        marginTop: 12,
        borderRadius: 16,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        overflow: "hidden",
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
        color: colors.text,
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

    mealActionRow: {
        marginTop: 12,
        flexDirection: "row",
        gap: 8,
    },

    addFoodBtn: {
        flex: 1,
        minHeight: 44,
        borderRadius: 14,
        justifyContent: "center",
        alignItems: "center",
        flexDirection: "row",
        gap: 6,
        backgroundColor: colors.accent,
    },

    addMealBtn: {
        flex: 1,
        minHeight: 44,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        borderRadius: 14,
        justifyContent: "center",
        alignItems: "center",
        flexDirection: "row",
        gap: 6,
        backgroundColor: colors.accentSoft,
    },

    addFoodText: {
        color: colors.background,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        fontWeight: "700",
    },

    addMealText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        fontWeight: "700",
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
        color: "#ff9b9b",
        fontSize: 12,
    },

    retryBtn: {
        borderRadius: 10,
        backgroundColor: colors.accent,
        paddingHorizontal: 14,
        paddingVertical: 8,
    },

    retryText: {
        color: colors.background,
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
        color: colors.text,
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
        color: colors.text,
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
        color: "#ff9b9b",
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
        color: colors.text,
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
        color: colors.background,
        fontFamily: fonts.button,
        fontSize: 12,
        fontWeight: "700",
    },
});
