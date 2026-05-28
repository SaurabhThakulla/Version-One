/* DiaryScreen.css */

import { StyleSheet } from "react-native";

export default StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: "#020617",
        paddingHorizontal: 9,
    },

    header: {
        marginTop: 6,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },

    backBtn: {
        width: 29,
        height: 29,
        borderRadius: 9,
        backgroundColor: "#0f172a",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.08)",
        justifyContent: "center",
        alignItems: "center",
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
        borderRadius: 33,
        borderWidth: 6,
        borderColor: "rgba(255,255,255,0.12)",
        justifyContent: "center",
        alignItems: "center",
    },

    circle: {
        width: 46,
        height: 46,
        borderRadius: 23,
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
        flexDirection: "row",
        height: 4,
        borderRadius: 10,
        overflow: "hidden",
    },

    bluePart: {
        width: "33%",
        backgroundColor: "#51d4ff",
    },

    yellowPart: {
        width: "34%",
        backgroundColor: "#ffd94d",
    },

    purplePart: {
        width: "33%",
        backgroundColor: "#c86bff",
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
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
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

    bottomNav: {
        position: "absolute",
        bottom: 0,
        left: 0,
        right: 0,
        height: 50,
        backgroundColor: "#091120",
        borderTopLeftRadius: 17,
        borderTopRightRadius: 17,
        borderTopWidth: 1,
        borderColor: "rgba(255,255,255,0.06)",
        flexDirection: "row",
        justifyContent: "space-around",
        alignItems: "center",
        paddingBottom: 5,
    },

    navItem: {
        alignItems: "center",
        justifyContent: "center",
        gap: 3,
    },

    activeIcon: {
        fontSize: 9,
    },

    activeNavText: {
        color: "#3b82f6",
        fontSize: 8,
        fontWeight: "600",
    },

    navText: {
        color: "#8f9ab2",
        fontSize: 8,
    },

    activeLine: {
        width: 15,
        height: 2,
        borderRadius: 10,
        backgroundColor: "#3b82f6",
        marginTop: 2,
    },

    plusBtn: {
        width: 43,
        height: 43,
        borderRadius: 22,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "#4f46e5",
        marginTop: -20,
    },
});