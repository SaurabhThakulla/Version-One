/* DiaryScreen.css */

import { StyleSheet } from "react-native";

export default StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: "#020617",
        paddingHorizontal: 9,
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
        borderRadius: 9,
        paddingHorizontal: 9,
        flexDirection: "row",
        gap: 4,
        backgroundColor: "#0f172a",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.08)",
        justifyContent: "center",
        alignItems: "center",
    },

    backBtnText: {
        color: "#fff",
        fontSize: 11,
        fontWeight: "700",
    },

    title: {
        flex: 1,
        marginLeft: 9,
        color: "#fff",
        fontSize: 18,
        fontWeight: "700",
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
        color: "#ffbe3b",
        fontSize: 12,
        fontWeight: "700",
    },

    dateSelector: {
        marginTop: 13,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        backgroundColor: "#0b1325",
        borderRadius: 11,
        padding: 4,
    },

    dateArrow: {
        width: 24,
        height: 24,
        borderRadius: 8,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "#121c31",
    },

    todayBox: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
    },

    todayText: {
        color: "#fff",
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
        backgroundColor: "#4f46e5",
    },

    premiumBtnText: {
        color: "#fff",
        fontSize: 9,
        fontWeight: "700",
    },

    calorieCard: {
        marginTop: 12,
        backgroundColor: "#5b4cf0",
        borderRadius: 17,
        padding: 14,
    },

    calorieHeading: {
        color: "#d8d5ff",
        fontSize: 9,
        letterSpacing: 1,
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
        backgroundColor: "rgba(255,255,255,0.14)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.18)",
    },

    calorieGoalBtnText: {
        fontSize: 9,
        fontWeight: "700",
    },

    calorieTop: {
        marginTop: 9,
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
    },

    calorieBig: {
        color: "#fff",
        fontSize: 36,
        fontWeight: "700",
    },

    goalText: {
        marginTop: 4,
        color: "#e0ddff",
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
        color: "#fff",
        fontSize: 16,
        fontWeight: "700",
    },

    progressLabels: {
        marginTop: 14,
        flexDirection: "row",
        justifyContent: "space-between",
    },

    progressText: {
        color: "#e4e4ff",
        fontSize: 8,
    },

    progressBg: {
        marginTop: 6,
        height: 5,
        borderRadius: 10,
        backgroundColor: "rgba(255,255,255,0.15)",
        overflow: "hidden",
    },

    progressFill: {
        width: "24%",
        height: "100%",
        backgroundColor: "#89f0c7",
        borderRadius: 10,
    },

    macrosCard: {
        marginTop: 11,
        backgroundColor: "#091120",
        borderRadius: 14,
        padding: 12,
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.06)",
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
        color: "#fff",
        fontSize: 11,
        fontWeight: "700",
    },

    macroLabel: {
        color: "#d5d9e5",
        fontSize: 7,
    },

    macroSub: {
        color: "#d5d9e5",
        fontSize: 7,
    },

    macroPercent: {
        color: "#9ba6b8",
        fontSize: 7,
    },

    verticalLine: {
        width: 1,
        height: 35,
        backgroundColor: "rgba(255,255,255,0.08)",
    },

    macroBar: {
        marginTop: 11,
        height: 4,
        borderRadius: 10,
        backgroundColor: "rgba(255,255,255,0.08)",
        overflow: "hidden",
    },

    macroBarFill: {
        height: "100%",
        flexDirection: "row",
        borderRadius: 10,
        overflow: "hidden",
    },

    bluePart: {
        backgroundColor: "#51d4ff",
    },

    yellowPart: {
        backgroundColor: "#ffd94d",
    },

    purplePart: {
        backgroundColor: "#c86bff",
    },

    untrackedCaloriesPart: {
        backgroundColor: "rgba(255,255,255,0.24)",
    },

    mealCard: {
        marginTop: 11,
        backgroundColor: "#091120",
        borderRadius: 14,
        padding: 11,
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.06)",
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
        color: "#fff",
        fontSize: 12,
        fontWeight: "700",
    },

    mealKcal: {
        color: "#4d7dff",
        fontSize: 11,
        fontWeight: "700",
    },

    kcalSmall: {
        color: "#d1d5db",
        fontSize: 8,
        fontWeight: "500",
    },

    foodRow: {
        marginTop: 11,
        paddingTop: 9,
        borderTopWidth: 1,
        borderTopColor: "rgba(255,255,255,0.05)",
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
        color: "#fff",
        fontSize: 10,
        fontWeight: "600",
    },

    foodSubtitle: {
        marginTop: 2,
        color: "#9ca3af",
        fontSize: 8,
    },

    foodRight: {
        alignItems: "flex-end",
    },

    foodKcal: {
        color: "#4d7dff",
        fontSize: 12,
        fontWeight: "700",
    },

    foodKcalText: {
        color: "#d1d5db",
        fontSize: 8,
    },

    addFoodBtn: {
        marginTop: 12,
        borderWidth: 1,
        borderStyle: "dashed",
        borderColor: "rgba(255,255,255,0.12)",
        borderRadius: 9,
        paddingVertical: 9,
        justifyContent: "center",
        alignItems: "center",
        flexDirection: "row",
        gap: 5,
    },

    addFoodText: {
        color: "#3b82f6",
        fontSize: 11,
        fontWeight: "600",
    },

    emptyMealText: {
        marginTop: 12,
        color: "#8f9ab2",
        fontSize: 10,
    },

    loadingCard: {
        marginTop: 11,
        minHeight: 90,
        borderRadius: 14,
        backgroundColor: "#091120",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.06)",
        alignItems: "center",
        justifyContent: "center",
        gap: 9,
    },

    loadingText: {
        color: "#d1d5db",
        fontSize: 11,
    },

    errorText: {
        color: "#ff9b9b",
        fontSize: 11,
    },

    retryBtn: {
        borderRadius: 8,
        backgroundColor: "#4f46e5",
        paddingHorizontal: 13,
        paddingVertical: 7,
    },

    retryText: {
        color: "#fff",
        fontSize: 10,
        fontWeight: "700",
    },

    modalBackdrop: {
        flex: 1,
        justifyContent: "center",
        padding: 18,
        backgroundColor: "rgba(2,6,23,0.78)",
    },

    modalCard: {
        maxHeight: "90%",
        borderRadius: 16,
        padding: 16,
        backgroundColor: "#091120",
        borderWidth: 1,
        borderColor: "rgba(111,133,255,0.35)",
    },

    modalHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },

    modalEyebrow: {
        color: "#89f0c7",
        fontSize: 10,
        fontWeight: "700",
        letterSpacing: 0.8,
        textTransform: "uppercase",
    },

    modalTitle: {
        marginTop: 4,
        color: "#fff",
        fontSize: 20,
        fontWeight: "700",
    },

    modalCloseBtn: {
        width: 34,
        height: 34,
        borderRadius: 10,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#121c31",
    },

    modalDescription: {
        marginTop: 10,
        color: "#9ca3af",
        fontSize: 12,
    },

    inputLabel: {
        marginTop: 15,
        marginBottom: 6,
        color: "#d1d5db",
        fontSize: 11,
        fontWeight: "600",
    },

    modalInput: {
        minHeight: 43,
        borderRadius: 10,
        paddingHorizontal: 12,
        color: "#fff",
        fontSize: 13,
        backgroundColor: "#0f172a",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.09)",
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
        borderRadius: 10,
        padding: 8,
        justifyContent: "center",
        backgroundColor: "#0f172a",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.09)",
    },

    searchResultsList: {
        flexGrow: 0,
    },

    searchHintText: {
        color: "#8f9ab2",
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
        backgroundColor: "#121c31",
        borderWidth: 1,
        borderColor: "transparent",
    },

    searchResultCardSelected: {
        borderColor: "#89f0c7",
        backgroundColor: "#14283a",
    },

    searchResultCopy: {
        flex: 1,
    },

    searchResultName: {
        color: "#fff",
        fontSize: 11,
        fontWeight: "700",
    },

    searchResultBrand: {
        marginTop: 3,
        color: "#9ca3af",
        fontSize: 9,
    },

    searchResultNutrition: {
        marginTop: 4,
        color: "#89f0c7",
        fontSize: 9,
        fontWeight: "600",
    },

    selectFoodText: {
        color: "#79a8ff",
        fontSize: 10,
        fontWeight: "700",
    },

    selectFoodTextSelected: {
        color: "#89f0c7",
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
        backgroundColor: "#121c31",
        borderWidth: 1,
        borderColor: "transparent",
    },

    servingOptionBtnSelected: {
        borderColor: "#89f0c7",
        backgroundColor: "#14283a",
    },

    servingOptionText: {
        color: "#bfc7d5",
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
        backgroundColor: "#121c31",
    },

    unitText: {
        color: "#bfc7d5",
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
        backgroundColor: "#121c31",
    },

    cancelBtnText: {
        color: "#d1d5db",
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
        backgroundColor: "#4f46e5",
    },

    saveFoodBtnDisabled: {
        opacity: 0.65,
    },

    saveFoodBtnText: {
        color: "#fff",
        fontSize: 12,
        fontWeight: "700",
    },

});
