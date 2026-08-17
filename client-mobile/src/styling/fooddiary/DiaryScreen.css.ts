import { StyleSheet } from "react-native";

import { createThemedStyles } from "../theme";
import { fonts, inputStyle, radii, spacing, type } from "../theme";

export default createThemedStyles((colors) => {
    const diaryColors = {
        background: colors.background,
        card: colors.card,
        elevated: colors.elevated,
        elevatedBlue: colors.accentSoft,
        border: colors.border,
        borderSoft: colors.borderSoft,
        track: colors.border,
        text: colors.text,
        muted: colors.textMuted,
        faint: colors.textTertiary,
        protein: colors.accent,
        carbs: colors.warning,
        fat: colors.success,
        actionBg: colors.accentSoft,
        actionBorder: colors.accentBorder,
        actionText: colors.accent,
        mutedBg: colors.surfaceMuted,
        selectedText: colors.onAccent,
    } as const;

    return {
    container: {
        flex: 1,
        backgroundColor: diaryColors.background,
        paddingHorizontal: 8,
    },

    // Clears the bottom navbar and provides stable space when keyboard opens.
    scrollContent: {
        paddingTop: 8,
        paddingBottom: 280,
    },

    header: {
        paddingTop: 4,
        paddingBottom: 10,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },

    headerIconButton: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: diaryColors.card,
        borderWidth: 1,
        borderColor: diaryColors.border,
    },

    headerCopy: {
        flex: 1,
        minWidth: 0,
    },

    headerEyebrow: {
        color: diaryColors.faint,
        fontFamily: fonts.labelStrong,
        fontSize: 9,
        lineHeight: 11,
        letterSpacing: 1,
        textTransform: "uppercase",
    },

    title: {
        marginTop: 1,
        color: diaryColors.text,
        fontFamily: fonts.display,
        fontSize: 21,
        lineHeight: 24,
    },

    datePill: {
        minHeight: 34,
        minWidth: 72,
        borderRadius: 12,
        paddingHorizontal: 10,
        paddingVertical: 7,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
        backgroundColor: diaryColors.card,
        borderWidth: 1,
        borderColor: diaryColors.border,
    },

    datePillText: {
        flexShrink: 1,
        color: diaryColors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        lineHeight: 15,
    },

    calorieCard: {
        marginTop: 4,
        backgroundColor: diaryColors.card,
        borderRadius: 17,
        borderWidth: 1,
        borderColor: diaryColors.border,
        paddingHorizontal: 13,
        paddingTop: 13,
        paddingBottom: 12,
        overflow: "hidden",
    },

    calorieHeaderRow: {
        flexDirection: "row",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: 10,
    },

    sectionEyebrow: {
        color: diaryColors.faint,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        lineHeight: 13,
        letterSpacing: 0.8,
        textTransform: "uppercase",
    },

    calorieHeading: {
        marginTop: 3,
        color: diaryColors.text,
        fontFamily: fonts.heading,
        fontSize: 16,
        lineHeight: 20,
    },

    calorieGoalBtn: {
        minHeight: 28,
        borderRadius: 11,
        paddingHorizontal: 10,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
        backgroundColor: diaryColors.actionBg,
        borderWidth: 1,
        borderColor: diaryColors.actionBorder,
    },

    calorieGoalBtnText: {
        color: diaryColors.actionText,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        lineHeight: 13,
    },

    calorieTop: {
        marginTop: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
    },

    calorieRingBlock: {
        width: 88,
        alignItems: "center",
        justifyContent: "center",
    },

    circleWrap: {
        width: 86,
        height: 86,
        justifyContent: "center",
        alignItems: "center",
    },

    circleCenter: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: "center",
        alignItems: "center",
        paddingTop: 2,
    },

    circleText: {
        color: diaryColors.text,
        fontFamily: fonts.display,
        fontSize: 22,
        lineHeight: 25,
    },

    circleLabel: {
        marginTop: 1,
        color: diaryColors.muted,
        fontFamily: fonts.body,
        fontSize: 9,
        lineHeight: 11,
    },

    targetStats: {
        flex: 1,
        gap: 9,
    },

    targetStatRow: {
        minHeight: 22,
        flexDirection: "row",
        alignItems: "center",
        gap: 9,
    },

    targetStatIcon: {
        width: 22,
        height: 22,
        borderRadius: 7,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
    },

    targetStatIconBase: {
        backgroundColor: diaryColors.mutedBg,
        borderColor: diaryColors.border,
    },

    targetStatIconFood: {
        backgroundColor: colors.accentSoft,
        borderColor: colors.accentBorder,
    },

    targetStatIconExercise: {
        backgroundColor: colors.successSoft,
        borderColor: colors.successBorder,
    },

    targetStatIconSteps: {
        backgroundColor: colors.warningSoft,
        borderColor: colors.warningBorder,
    },

    targetStatLabel: {
        flex: 1,
        color: diaryColors.muted,
        fontFamily: fonts.body,
        fontSize: 11,
        lineHeight: 14,
    },

    targetStatValue: {
        color: diaryColors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 12,
        lineHeight: 15,
        textAlign: "right",
    },

    cardDivider: {
        height: 1,
        marginTop: 11,
        marginBottom: 9,
        backgroundColor: diaryColors.borderSoft,
    },

    macroSummaryRow: {
        flexDirection: "row",
        gap: 7,
    },

    macroSummaryItem: {
        flex: 1,
        minWidth: 0,
    },

    macroTextLine: {
        minHeight: 12,
        flexDirection: "row",
        alignItems: "baseline",
        gap: 3,
    },

    macroLabel: {
        color: diaryColors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        lineHeight: 12,
    },

    macroValue: {
        flexShrink: 1,
        color: diaryColors.faint,
        fontFamily: fonts.body,
        fontSize: 9,
        lineHeight: 11,
    },

    macroTrack: {
        height: 4,
        marginTop: 5,
        borderRadius: radii.pill,
        backgroundColor: diaryColors.track,
        overflow: "hidden",
    },

    macroFill: {
        height: "100%",
        borderRadius: radii.pill,
    },

    macroFillProtein: {
        backgroundColor: diaryColors.protein,
    },

    macroFillCarbs: {
        backgroundColor: diaryColors.carbs,
    },

    macroFillFat: {
        backgroundColor: diaryColors.fat,
    },

    sectionHeader: {
        flexDirection: "row",
        alignItems: "flex-end",
        justifyContent: "space-between",
        gap: 12,
    },

    sectionTitle: {
        marginTop: 2,
        color: diaryColors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
        lineHeight: 22,
    },

    mealsList: {
        marginTop: 12,
        gap: 9,
    },

    mealCountText: {
        color: diaryColors.muted,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        lineHeight: 14,
    },

    mealCard: {
        backgroundColor: diaryColors.card,
        borderRadius: 15,
        borderWidth: 1,
        borderColor: diaryColors.border,
        overflow: "hidden",
    },

    mealCardLogged: {
        padding: 10,
    },

    loggedMealHeader: {
        minHeight: 36,
        flexDirection: "row",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: 9,
    },

    mealTitleRow: {
        flex: 1,
        minWidth: 0,
        flexDirection: "row",
        alignItems: "center",
        gap: 9,
    },

    mealIconWrap: {
        width: 32,
        height: 32,
        borderRadius: 11,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
    },

    loggedMealTitleBlock: {
        flex: 1,
        minWidth: 0,
        paddingRight: 8,
    },

    mealTitle: {
        color: diaryColors.text,
        fontFamily: fonts.heading,
        fontSize: 13,
        lineHeight: 17,
    },

    emptyMealTitle: {
        fontSize: 17,
        lineHeight: 22,
    },

    mealProgressTrack: {
        height: 3,
        marginTop: 8,
        borderRadius: radii.pill,
        backgroundColor: diaryColors.track,
        overflow: "hidden",
    },

    mealProgressFill: {
        height: "100%",
        borderRadius: radii.pill,
        backgroundColor: colors.accent,
    },

    mealCaloriesBlock: {
        alignItems: "flex-end",
        minWidth: 46,
    },

    mealCaloriesText: {
        color: diaryColors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 12,
        lineHeight: 15,
    },

    mealGoalText: {
        marginTop: 2,
        color: diaryColors.faint,
        fontFamily: fonts.body,
        fontSize: 9,
        lineHeight: 11,
    },

    emptyMealRow: {
        minHeight: 65,
        paddingHorizontal: 11,
        paddingVertical: 10,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
    },

    emptyMealCopy: {
        flex: 1,
        minWidth: 0,
        alignSelf: "stretch",
        justifyContent: "center",
    },

    mealNavigateButton: {
        width: 34,
        height: 34,
        borderRadius: 12,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: diaryColors.elevatedBlue,
        borderWidth: 1,
        borderColor: diaryColors.actionBorder,
    },

    mealNavigateButtonOpen: {
        transform: [{ rotate: "45deg" }],
    },

    foodList: {
        marginTop: 8,
    },

    foodRow: {
        minHeight: 36,
        paddingTop: 7,
        paddingBottom: 8,
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 8,
    },

    foodCopy: {
        flex: 1,
        minWidth: 0,
    },

    foodNameRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
    },

    foodName: {
        flexShrink: 1,
        color: diaryColors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 12,
        lineHeight: 15,
    },

    foodSubtitle: {
        marginTop: 3,
        color: diaryColors.muted,
        fontFamily: fonts.body,
        fontSize: 9,
        lineHeight: 11,
    },

    foodActions: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },

    foodKcal: {
        color: diaryColors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 12,
        lineHeight: 15,
    },

    editFoodButton: {
        width: 25,
        height: 25,
        borderRadius: 8,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: diaryColors.actionBg,
        borderWidth: 1,
        borderColor: diaryColors.actionBorder,
    },

    deleteFoodButton: {
        width: 25,
        height: 25,
        borderRadius: 8,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: diaryColors.elevated,
        borderWidth: 1,
        borderColor: diaryColors.borderSoft,
    },

    addFoodBox: {
        minHeight: 34,
        marginTop: 2,
        borderRadius: 10,
        borderWidth: 1,
        borderStyle: "dashed",
        borderColor: colors.borderStrong,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
    },

    addFoodText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        lineHeight: 14,
    },

    // Sits in the meal card in place of the "Add food" box, so logging reads as
    // a chat line inside the card rather than a sheet over the screen.
    composerBlock: {
        marginTop: 7,
        gap: 7,
    },

    // The empty meal card has no padding of its own, so the composer carries it.
    composerBlockStandalone: {
        marginTop: 0,
        marginHorizontal: 11,
        marginBottom: 11,
    },

    composerHintRow: {
        minHeight: 22,
        paddingLeft: 3,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
    },

    composerHint: {
        flex: 1,
        minWidth: 0,
        color: diaryColors.muted,
        fontFamily: fonts.body,
        fontSize: 10,
        lineHeight: 13,
    },

    // Daily AI text-scan quota, shown under the input once known.
    composerUsageHint: {
        marginTop: 6,
        paddingLeft: 3,
        color: diaryColors.faint,
        fontFamily: fonts.body,
        fontSize: 10,
        lineHeight: 13,
    },

    // A recessed well rather than a raised chip, so it reads as somewhere to
    // type inside the card.
    foodComposer: {
        borderRadius: 13,
        paddingLeft: 12,
        paddingRight: 5,
        paddingVertical: 5,
        flexDirection: "row",
        alignItems: "flex-end",
        gap: 8,
        backgroundColor: diaryColors.background,
        borderWidth: 1,
        borderColor: diaryColors.actionBorder,
    },

    foodComposerInput: {
        flex: 1,
        minWidth: 0,
        minHeight: 32,
        maxHeight: 88,
        paddingTop: 7,
        paddingBottom: 7,
        color: diaryColors.text,
        fontFamily: fonts.body,
        fontSize: 13,
        lineHeight: 17,
        textAlignVertical: "top",
    },

    // The three ways into a meal, under the input box. Equal widths so no one
    // route reads as the default -- typing a description is one of three, not
    // the primary with two afterthoughts.
    composerActions: {
        marginTop: 8,
        flexDirection: "row",
        gap: 6,
    },

    composerActionBtn: {
        flex: 1,
        minWidth: 0,
        height: 30,
        paddingHorizontal: 6,
        borderRadius: 10,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
        backgroundColor: diaryColors.mutedBg,
        borderWidth: 1,
        borderColor: diaryColors.actionBorder,
    },

    composerActionText: {
        flexShrink: 1,
        color: diaryColors.text,
        fontFamily: fonts.label,
        fontSize: 10,
        lineHeight: 13,
    },

    composerSendBtn: {
        width: 32,
        height: 32,
        borderRadius: 11,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accent,
        shadowColor: colors.accent,
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.28,
        shadowRadius: 6,
        elevation: 3,
    },

    // Dropping the accent entirely reads better than a washed-out fill.
    composerSendBtnDisabled: {
        backgroundColor: diaryColors.mutedBg,
        shadowOpacity: 0,
        elevation: 0,
    },

    loadingCard: {
        marginTop: 12,
        minHeight: 104,
        borderRadius: 15,
        backgroundColor: diaryColors.card,
        borderWidth: 1,
        borderColor: diaryColors.border,
        alignItems: "center",
        justifyContent: "center",
        gap: 9,
    },

    loadingText: {
        color: diaryColors.text,
        fontFamily: fonts.body,
        fontSize: 13,
    },

    errorText: {
        color: colors.danger,
        fontFamily: fonts.body,
        fontSize: 13,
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
        fontSize: 12,
    },

    calendarBackdrop: {
        flex: 1,
        justifyContent: "center",
        padding: 18,
        backgroundColor: colors.overlay,
    },

    calendarCard: {
        borderRadius: 20,
        padding: 16,
        backgroundColor: diaryColors.card,
        borderWidth: 1,
        borderColor: diaryColors.border,
    },

    calendarHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },

    calendarEyebrow: {
        color: diaryColors.faint,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        lineHeight: 13,
        letterSpacing: 0.8,
        textTransform: "uppercase",
    },

    calendarTitle: {
        marginTop: 3,
        color: diaryColors.text,
        fontFamily: fonts.heading,
        fontSize: 19,
        lineHeight: 25,
    },

    calendarCloseBtn: {
        width: 40,
        height: 40,
        borderRadius: 14,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: diaryColors.actionBg,
        borderWidth: 1,
        borderColor: diaryColors.actionBorder,
        shadowColor: diaryColors.actionText,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.12,
        shadowRadius: 8,
        elevation: 2,
    },

    calendarControls: {
        marginTop: 16,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
    },

    calendarNavBtn: {
        width: 38,
        height: 34,
        borderRadius: 12,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: diaryColors.elevated,
        borderWidth: 1,
        borderColor: diaryColors.border,
    },

    calendarTodayBtn: {
        minHeight: 34,
        borderRadius: 12,
        paddingHorizontal: 18,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: diaryColors.actionBg,
        borderWidth: 1,
        borderColor: diaryColors.actionBorder,
    },

    calendarTodayText: {
        color: diaryColors.actionText,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
        lineHeight: 15,
    },

    weekdayRow: {
        marginTop: 16,
        flexDirection: "row",
    },

    weekdayText: {
        width: "14.285%",
        color: diaryColors.faint,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        lineHeight: 15,
        textAlign: "center",
    },

    calendarGrid: {
        marginTop: 8,
        flexDirection: "row",
        flexWrap: "wrap",
    },

    calendarDay: {
        width: "14.285%",
        minHeight: 40,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 12,
        borderWidth: 1,
        borderColor: "transparent",
    },

    calendarDayMuted: {
        opacity: 0.42,
    },

    calendarDayToday: {
        borderColor: colors.accentBorder,
        backgroundColor: colors.accentSoft,
    },

    calendarDayLogged: {
        backgroundColor: colors.accent,
        borderColor: colors.accent,
    },

    calendarDaySelected: {
        backgroundColor: colors.accent,
        borderColor: colors.accent,
    },

    calendarDayText: {
        color: diaryColors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
        lineHeight: 17,
    },

    calendarDayMutedText: {
        color: diaryColors.muted,
    },

    calendarDayLoggedText: {
        color: diaryColors.selectedText,
    },

    calendarDaySelectedText: {
        color: diaryColors.selectedText,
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
        backgroundColor: diaryColors.card,
        borderWidth: 1,
        borderColor: diaryColors.border,
    },
    sequencedModalContainer: {
        padding: spacing.lg,
    },
    sequencedModalCard: {
        width: "100%",
    },

    modalHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },

    modalEyebrow: {
        ...type.label,
        color: colors.accent,
        fontSize: 11,
    },

    modalTitle: {
        marginTop: 4,
        ...type.heading,
        color: diaryColors.text,
    },

    modalCloseBtn: {
        width: 34,
        height: 34,
        borderRadius: 10,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: diaryColors.elevated,
    },

    modalDescription: {
        marginTop: 10,
        color: diaryColors.text,
        fontFamily: fonts.body,
        fontSize: 13,
    },

    inputLabel: {
        marginTop: 15,
        marginBottom: 6,
        ...type.label,
        color: diaryColors.text,
        fontSize: 12,
    },

    modalInput: {
        ...inputStyle,
        minHeight: 48,
        borderRadius: radii.input,
        paddingHorizontal: 12,
        backgroundColor: diaryColors.background,
        borderColor: diaryColors.border,
        color: diaryColors.text,
        fontFamily: fonts.body,
        fontSize: 14,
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
        backgroundColor: diaryColors.elevated,
    },

    unitText: {
        color: diaryColors.muted,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
    },

    editFoodPreviewText: {
        marginTop: 8,
        color: diaryColors.muted,
        fontFamily: fonts.bodyStrong,
        fontSize: 12,
        lineHeight: 15,
    },

    // Keeps a sheet's header, error line and actions in place while its nutrient
    // fields scroll under them.
    sheetScroll: {
        flexShrink: 1,
        maxHeight: 340,
    },

    sheetScrollContent: {
        paddingBottom: 4,
    },

    nutrientSectionTitle: {
        marginTop: 16,
        ...type.label,
        color: diaryColors.faint,
        fontSize: 11,
    },

    nutrientGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        columnGap: 8,
    },

    nutrientField: {
        width: "48%",
        flexGrow: 1,
    },

    nutrientGoalHint: {
        marginTop: 6,
        color: diaryColors.muted,
        fontFamily: fonts.body,
        fontSize: 11,
        lineHeight: 15,
    },

    nutrientFieldLabel: {
        marginTop: 11,
        marginBottom: 5,
        color: diaryColors.muted,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
    },

    nutrientInput: {
        minHeight: 44,
        fontSize: 13,
    },

    microToggle: {
        marginTop: 16,
        alignSelf: "flex-start",
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 9,
        backgroundColor: diaryColors.actionBg,
        borderWidth: 1,
        borderColor: diaryColors.actionBorder,
    },

    microToggleText: {
        color: diaryColors.actionText,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
    },

    modalErrorText: {
        marginTop: 11,
        color: colors.danger,
        fontSize: 12,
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
        backgroundColor: diaryColors.elevated,
    },

    cancelBtnText: {
        color: diaryColors.text,
        fontFamily: fonts.button,
        fontSize: 13,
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
        fontSize: 13,
    },

    removeFoodBtn: {
        minWidth: 92,
        borderRadius: 10,
        paddingHorizontal: 15,
        paddingVertical: 11,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.danger,
    },

    removeFoodBtnText: {
        color: colors.onDanger,
        fontFamily: fonts.button,
        fontSize: 13,
    },
    };
});
