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
        paddingVertical: 8,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },

    backBtn: {
        height: 36,
        borderRadius: radii.small,
        paddingHorizontal: 9,
        flexDirection: "row",
        gap: 4,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        justifyContent: "center",
        alignItems: "center",
    },

    backBtnText: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        fontWeight: "700",
    },

    title: {
        flex: 1,
        marginLeft: 9,
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 20,
    },

    headerRight: {
        flexDirection: "row",
        alignItems: "center",
        gap: 9,
    },

    streakBox: {
        flexDirection: "row",
        alignItems: "center",
        gap: 2,
    },

    streakIcon: {
        fontSize: 10,
    },

    streakText: {
        color: colors.accent,
        fontSize: 12,
        fontWeight: "700",
    },

    dateSelector: {
        marginTop: 13,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        backgroundColor: colors.card,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 4,
    },

    dateArrow: {
        width: 24,
        height: 24,
        borderRadius: 8,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: colors.elevated,
    },

    todayBox: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
    },

    todayText: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
        fontWeight: "600",
    },

    premiumCard: {
        marginTop: 12,
        borderRadius: 15,
        padding: 12,
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        backgroundColor: "#08101f",
        borderWidth: 1,
        borderColor: "rgba(111,133,255,0.25)",
    },

    premiumSmall: {
        color: "#d1d5db",
        fontSize: 9,
    },

    premiumTitle: {
        marginTop: 4,
        color: "#3b82f6",
        fontSize: 21,
        fontWeight: "700",
    },

    premiumDesc: {
        marginTop: 4,
        color: "#d1d5db",
        fontSize: 9,
    },

    crownSection: {
        alignItems: "center",
        gap: 9,
    },

    crown: {
        fontSize: 21,
    },

    premiumBtn: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 10,
        backgroundColor: colors.accent,
    },

    premiumBtnText: {
        color: "#fff",
        fontSize: 9,
        fontWeight: "700",
    },

    calorieCard: {
        marginTop: 12,
        backgroundColor: colors.card,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        padding: spacing.lg,
    },

    calorieHeading: {
        ...type.label,
        color: colors.textTertiary,
        fontSize: 11,
    },

    calorieHeaderRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },

    calorieGoalBtn: {
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 6,
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
    },

    calorieGoalBtnText: {
        fontSize: 9,
        color: colors.accent,
        fontFamily: fonts.labelStrong,
    },

    calorieTop: {
        marginTop: 9,
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
    },

    calorieBig: {
        color: colors.text,
        fontFamily: fonts.display,
        fontSize: 36,
        fontWeight: "700",
    },

    goalText: {
        marginTop: 4,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 10,
    },

    circleWrap: {
        width: 65,
        height: 65,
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
        fontSize: 16,
        fontWeight: "700",
    },

    progressLabels: {
        marginTop: 14,
        flexDirection: "row",
        justifyContent: "space-between",
    },

    progressText: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 8,
    },

    progressBg: {
        marginTop: 6,
        height: 5,
        borderRadius: 10,
        backgroundColor: colors.border,
        overflow: "hidden",
    },

    progressFill: {
        width: "24%",
        height: "100%",
        backgroundColor: colors.accent,
        borderRadius: 10,
    },

    macrosCard: {
        marginTop: 11,
        backgroundColor: colors.card,
        borderRadius: radii.card,
        padding: spacing.md,
        borderWidth: 1,
        borderColor: colors.border,
    },

    macroRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
    },

    macroItem: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
    },

    macroValue: {
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 11,
        fontWeight: "700",
    },

    macroLabel: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 7,
    },

    macroSub: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 7,
    },

    macroPercent: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 7,
    },

    verticalLine: {
        width: 1,
        height: 35,
        backgroundColor: colors.border,
    },

    macroBar: {
        marginTop: 11,
        height: 3,
        borderRadius: 10,
        backgroundColor: colors.border,
        overflow: "hidden",
    },

    macroBarFill: {
        height: "100%",
        flexDirection: "row",
        borderRadius: 10,
        overflow: "hidden",
    },

    bluePart: {
        backgroundColor: colors.accent,
    },

    yellowPart: {
        backgroundColor: colors.accent,
        opacity: 0.72,
    },

    purplePart: {
        backgroundColor: colors.accent,
        opacity: 0.44,
    },

    untrackedCaloriesPart: {
        backgroundColor: colors.border,
    },

    mealCard: {
        marginTop: 11,
        backgroundColor: colors.card,
        borderRadius: radii.card,
        padding: spacing.md,
        borderWidth: 1,
        borderColor: colors.border,
    },

    mealHeader: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
    },

    mealTitleRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
    },

    mealEmoji: {
        fontSize: 14,
    },

    mealTitle: {
        ...type.label,
        color: colors.textTertiary,
        fontSize: 12,
    },

    mealKcal: {
        color: colors.accent,
        fontFamily: fonts.bodyStrong,
        fontSize: 11,
        fontWeight: "700",
    },

    kcalSmall: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 8,
        fontWeight: "500",
    },

    foodRow: {
        marginTop: 11,
        paddingTop: 9,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
    },

    foodLeft: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },

    foodCopy: {
        flex: 1,
        paddingRight: 8,
    },

    foodImage: {
        width: 36,
        height: 36,
        borderRadius: 9,
    },

    foodName: {
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 10,
        fontWeight: "600",
    },

    foodSubtitle: {
        marginTop: 2,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 8,
    },

    foodRight: {
        alignItems: "flex-end",
    },

    foodKcal: {
        color: colors.accent,
        fontFamily: fonts.bodyStrong,
        fontSize: 12,
        fontWeight: "700",
    },

    foodKcalText: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 8,
    },

    addFoodBtn: {
        marginTop: 12,
        borderWidth: 1,
        borderStyle: "dashed",
        borderColor: colors.borderStrong,
        borderRadius: radii.small,
        paddingVertical: 9,
        justifyContent: "center",
        alignItems: "center",
        flexDirection: "row",
        gap: 5,
    },

    addFoodText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        fontWeight: "600",
    },

    emptyMealText: {
        marginTop: 12,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 10,
    },

    loadingCard: {
        marginTop: 11,
        minHeight: 90,
        borderRadius: radii.card,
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
        fontSize: 11,
    },

    errorText: {
        color: "#ff9b9b",
        fontSize: 11,
    },

    retryBtn: {
        borderRadius: 8,
        backgroundColor: colors.accent,
        paddingHorizontal: 13,
        paddingVertical: 7,
    },

    retryText: {
        color: colors.background,
        fontFamily: fonts.button,
        fontSize: 10,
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

    searchInputWrap: {
        flexDirection: "row",
        alignItems: "center",
    },

    searchInput: {
        flex: 1,
        paddingRight: 42,
    },

    searchIconWrap: {
        position: "absolute",
        right: 0,
        width: 42,
        alignItems: "center",
        justifyContent: "center",
    },

    searchResultsFrame: {
        minHeight: 72,
        maxHeight: 244,
        borderRadius: radii.input,
        padding: 8,
        justifyContent: "center",
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },

    searchResultsList: {
        flexGrow: 0,
    },

    searchHintText: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 11,
        textAlign: "center",
    },

    searchResultCard: {
        marginBottom: 7,
        borderRadius: 9,
        padding: 9,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        backgroundColor: colors.elevated,
        borderWidth: 1,
        borderColor: "transparent",
    },

    searchResultCardSelected: {
        borderColor: colors.accent,
        backgroundColor: colors.accentSoft,
    },

    searchResultCopy: {
        flex: 1,
    },

    searchResultName: {
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 11,
        fontWeight: "700",
    },

    searchResultBrand: {
        marginTop: 3,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 9,
    },

    searchResultNutrition: {
        marginTop: 4,
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 9,
        fontWeight: "600",
    },

    selectFoodText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        fontWeight: "700",
    },

    selectFoodTextSelected: {
        color: colors.accent,
    },

    servingRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },

    servingOptionRow: {
        gap: 7,
    },

    servingOptionBtn: {
        borderRadius: 9,
        paddingHorizontal: 12,
        paddingVertical: 8,
        backgroundColor: colors.elevated,
        borderWidth: 1,
        borderColor: "transparent",
    },

    servingOptionBtnSelected: {
        borderColor: "#89f0c7",
        backgroundColor: "#14283a",
    },

    servingOptionText: {
        color: colors.textSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        fontWeight: "700",
    },

    servingOptionTextSelected: {
        color: "#89f0c7",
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
