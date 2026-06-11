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

    sectionEyebrow: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 9,
        textTransform: "uppercase",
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
        gap: 5,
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
        borderRadius: 10,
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
        gap: 8,
    },

    macroTile: {
        flex: 1,
        minWidth: 0,
        minHeight: 126,
        borderRadius: 16,
        padding: 12,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },

    macroTileHeader: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 4,
    },

    macroIconWrap: {
        width: 30,
        height: 30,
        borderRadius: 11,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
    },

    macroPercent: {
        fontFamily: fonts.labelStrong,
        fontSize: 9,
    },

    macroValue: {
        marginTop: 12,
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 16,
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

    macroMiniBar: {
        marginTop: 10,
        height: 4,
        borderRadius: radii.pill,
        backgroundColor: colors.border,
        overflow: "hidden",
    },

    macroMiniFill: {
        height: "100%",
        borderRadius: radii.pill,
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

    foodCopy: {
        flex: 1,
        paddingRight: 8,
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

    mealActionRow: {
        marginTop: 12,
        flexDirection: "row",
        gap: 8,
    },

    addFoodBtn: {
        flex: 1,
        minHeight: 42,
        borderRadius: radii.button,
        justifyContent: "center",
        alignItems: "center",
        flexDirection: "row",
        gap: 5,
        backgroundColor: colors.accent,
    },

    addMealBtn: {
        flex: 1,
        minHeight: 42,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        borderRadius: radii.button,
        justifyContent: "center",
        alignItems: "center",
        flexDirection: "row",
        gap: 5,
        backgroundColor: colors.accentSoft,
    },

    addFoodText: {
        color: colors.background,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        fontWeight: "700",
    },

    addMealText: {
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

    addFoodSheet: {
        width: "100%",
        maxHeight: "94%",
        borderRadius: radii.large,
        paddingTop: 8,
        paddingHorizontal: spacing.lg,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        overflow: "hidden",
    },

    sheetBackdrop: {
        justifyContent: "flex-end",
    },

    sheetHandle: {
        width: 42,
        height: 4,
        marginBottom: 10,
        borderRadius: radii.pill,
        alignSelf: "center",
        backgroundColor: colors.borderStrong,
    },

    sheetTitleCopy: {
        flex: 1,
        paddingRight: 12,
    },

    addModeTabs: {
        marginTop: 16,
        padding: 4,
        borderRadius: radii.input,
        flexDirection: "row",
        gap: 4,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },

    addModeTab: {
        flex: 1,
        minHeight: 42,
        borderRadius: 9,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
    },

    addModeTabActive: {
        backgroundColor: colors.accent,
    },

    addModeTabText: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
    },

    addModeTabTextActive: {
        color: colors.background,
    },

    sheetBody: {
        flexGrow: 0,
        flexShrink: 1,
        marginTop: 14,
    },

    sheetBodyContent: {
        paddingBottom: 14,
    },

    sheetSectionTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 17,
    },

    sheetSectionDescription: {
        marginTop: 4,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 11,
        lineHeight: 17,
    },

    resultActionCircle: {
        width: 30,
        height: 30,
        borderRadius: 15,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
    },

    resultActionCircleSelected: {
        backgroundColor: colors.accent,
        borderColor: colors.accent,
    },

    selectedFoodPanel: {
        marginTop: 12,
        borderRadius: radii.card,
        padding: spacing.md,
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
    },

    selectedFoodHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },

    selectedFoodLabel: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 8,
        letterSpacing: 0.7,
    },

    selectedFoodName: {
        marginTop: 3,
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 13,
    },

    selectedFoodCalories: {
        color: colors.accent,
        fontFamily: fonts.bodyStrong,
        fontSize: 12,
    },

    quickServingRow: {
        flexDirection: "row",
        gap: 7,
    },

    quickServingButton: {
        flex: 1,
        minHeight: 38,
        borderRadius: 9,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.elevated,
        borderWidth: 1,
        borderColor: colors.border,
    },

    quickServingButtonActive: {
        backgroundColor: colors.accent,
        borderColor: colors.accent,
    },

    quickServingText: {
        color: colors.textSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
    },

    quickServingTextActive: {
        color: colors.background,
    },

    savedMealsIntro: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },

    savedMealsIntroCopy: {
        flex: 1,
    },

    buildMealShortcut: {
        minHeight: 38,
        paddingHorizontal: 12,
        borderRadius: 10,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
        backgroundColor: colors.accent,
    },

    buildMealShortcutText: {
        color: colors.background,
        fontFamily: fonts.button,
        fontSize: 10,
    },

    sheetLoadingState: {
        minHeight: 160,
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
    },

    emptySavedMeals: {
        minHeight: 180,
        marginTop: 16,
        padding: 24,
        borderRadius: radii.card,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderStyle: "dashed",
        borderColor: colors.accentBorder,
    },

    emptySavedMealsTitle: {
        marginTop: 10,
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 15,
    },

    emptySavedMealsText: {
        marginTop: 6,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 11,
        lineHeight: 17,
        textAlign: "center",
    },

    savedMealCard: {
        marginTop: 12,
        padding: spacing.md,
        borderRadius: radii.card,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },

    savedMealTopRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
    },

    savedMealIcon: {
        width: 38,
        height: 38,
        borderRadius: 11,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
    },

    savedMealCopy: {
        flex: 1,
    },

    savedMealName: {
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 13,
    },

    savedMealIngredients: {
        marginTop: 3,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 10,
        lineHeight: 14,
    },

    savedMealNutrition: {
        alignItems: "flex-end",
    },

    savedMealCalories: {
        color: colors.accent,
        fontFamily: fonts.bodyStrong,
        fontSize: 14,
    },

    savedMealKcal: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 9,
    },

    savedMealFooter: {
        marginTop: 12,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
    },

    savedMealMeta: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 9,
    },

    addSavedMealButton: {
        minWidth: 112,
        minHeight: 36,
        paddingHorizontal: 12,
        borderRadius: 9,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
        backgroundColor: colors.accent,
    },

    addSavedMealButtonText: {
        color: colors.background,
        fontFamily: fonts.button,
        fontSize: 10,
    },

    builderSummaryRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },

    builderCalories: {
        marginTop: 15,
        marginBottom: 6,
        color: colors.accent,
        fontFamily: fonts.bodyStrong,
        fontSize: 11,
    },

    emptyBuilderBasket: {
        minHeight: 82,
        borderRadius: radii.input,
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderStyle: "dashed",
        borderColor: colors.borderStrong,
    },

    builderItemCard: {
        marginBottom: 8,
        padding: 10,
        borderRadius: radii.input,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },

    builderItemTop: {
        marginBottom: 8,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },

    builderItemName: {
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 11,
    },

    builderItemCalories: {
        marginTop: 2,
        color: colors.accent,
        fontFamily: fonts.body,
        fontSize: 9,
    },

    removeBuilderItem: {
        width: 32,
        height: 32,
        borderRadius: 9,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(255, 69, 58, 0.10)",
    },

    builderQuantityInput: {
        flex: 1,
        minHeight: 42,
    },

    sheetFeedback: {
        marginHorizontal: 2,
        marginBottom: 8,
        color: "#ff9b9b",
        fontFamily: fonts.body,
        fontSize: 11,
    },

    sheetFooter: {
        paddingTop: 10,
        paddingBottom: 14,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        flexDirection: "row",
        justifyContent: "flex-end",
        gap: 9,
        backgroundColor: colors.card,
    },

    sheetPrimaryButton: {
        flex: 1,
        minHeight: 46,
        borderRadius: 11,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        backgroundColor: colors.accent,
    },

    sheetPrimaryButtonText: {
        color: colors.background,
        fontFamily: fonts.button,
        fontSize: 12,
    },

    saveMealOnlyButton: {
        minHeight: 46,
        paddingHorizontal: 16,
        borderRadius: 11,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.elevated,
        borderWidth: 1,
        borderColor: colors.borderStrong,
    },

    saveMealOnlyButtonText: {
        color: colors.text,
        fontFamily: fonts.button,
        fontSize: 11,
    },

});
