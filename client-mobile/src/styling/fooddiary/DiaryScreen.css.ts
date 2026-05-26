/* DiaryScreen.css */

import { StyleSheet } from "react-native";

export default StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: "#020617",
        paddingHorizontal: 18,
    },

    header: {
        marginTop: 12,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },

    backBtn: {
        width: 58,
        height: 58,
        borderRadius: 18,
        backgroundColor: "#0f172a",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.08)",
        justifyContent: "center",
        alignItems: "center",
    },

    title: {
        flex: 1,
        marginLeft: 18,
        color: "#fff",
        fontSize: 36,
        fontWeight: "700",
    },

    headerRight: {
        flexDirection: "row",
        alignItems: "center",
        gap: 18,
    },

    streakBox: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
    },

    streakIcon: {
        fontSize: 20,
    },

    streakText: {
        color: "#ffbe3b",
        fontSize: 24,
        fontWeight: "700",
    },

    dateSelector: {
        marginTop: 26,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        backgroundColor: "#0b1325",
        borderRadius: 22,
        padding: 8,
    },

    dateArrow: {
        width: 48,
        height: 48,
        borderRadius: 16,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "#121c31",
    },

    todayBox: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
    },

    todayText: {
        color: "#fff",
        fontSize: 26,
        fontWeight: "600",
    },

    premiumCard: {
        marginTop: 24,
        borderRadius: 30,
        padding: 24,
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        backgroundColor: "#08101f",
        borderWidth: 1,
        borderColor: "rgba(111,133,255,0.25)",
    },

    premiumSmall: {
        color: "#d1d5db",
        fontSize: 18,
    },

    premiumTitle: {
        marginTop: 8,
        color: "#3b82f6",
        fontSize: 42,
        fontWeight: "700",
    },

    premiumDesc: {
        marginTop: 8,
        color: "#d1d5db",
        fontSize: 18,
    },

    crownSection: {
        alignItems: "center",
        gap: 18,
    },

    crown: {
        fontSize: 42,
    },

    premiumBtn: {
        paddingHorizontal: 28,
        paddingVertical: 16,
        borderRadius: 20,
        backgroundColor: "#4f46e5",
    },

    premiumBtnText: {
        color: "#fff",
        fontSize: 18,
        fontWeight: "700",
    },

    calorieCard: {
        marginTop: 24,
        backgroundColor: "#5b4cf0",
        borderRadius: 34,
        padding: 28,
    },

    calorieHeading: {
        color: "#d8d5ff",
        fontSize: 18,
        letterSpacing: 1,
    },

    calorieTop: {
        marginTop: 18,
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
    },

    calorieBig: {
        color: "#fff",
        fontSize: 72,
        fontWeight: "700",
    },

    goalText: {
        marginTop: 8,
        color: "#e0ddff",
        fontSize: 20,
    },

    circleWrap: {
        width: 130,
        height: 130,
        borderRadius: 65,
        borderWidth: 12,
        borderColor: "rgba(255,255,255,0.12)",
        justifyContent: "center",
        alignItems: "center",
    },

    circle: {
        width: 92,
        height: 92,
        borderRadius: 46,
        justifyContent: "center",
        alignItems: "center",
    },

    circleText: {
        color: "#fff",
        fontSize: 32,
        fontWeight: "700",
    },

    progressLabels: {
        marginTop: 28,
        flexDirection: "row",
        justifyContent: "space-between",
    },

    progressText: {
        color: "#e4e4ff",
        fontSize: 16,
    },

    progressBg: {
        marginTop: 12,
        height: 10,
        borderRadius: 20,
        backgroundColor: "rgba(255,255,255,0.15)",
        overflow: "hidden",
    },

    progressFill: {
        width: "24%",
        height: "100%",
        backgroundColor: "#89f0c7",
        borderRadius: 20,
    },

    macrosCard: {
        marginTop: 22,
        backgroundColor: "#091120",
        borderRadius: 28,
        padding: 24,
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
        gap: 10,
    },

    macroValue: {
        color: "#fff",
        fontSize: 22,
        fontWeight: "700",
    },

    macroLabel: {
        color: "#d5d9e5",
        fontSize: 14,
    },

    macroSub: {
        color: "#d5d9e5",
        fontSize: 14,
    },

    macroPercent: {
        color: "#9ba6b8",
        fontSize: 14,
    },

    verticalLine: {
        width: 1,
        height: 70,
        backgroundColor: "rgba(255,255,255,0.08)",
    },

    macroBar: {
        marginTop: 22,
        flexDirection: "row",
        height: 8,
        borderRadius: 20,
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
        marginTop: 22,
        backgroundColor: "#091120",
        borderRadius: 28,
        padding: 22,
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
        gap: 10,
    },

    mealEmoji: {
        fontSize: 28,
    },

    mealTitle: {
        color: "#fff",
        fontSize: 24,
        fontWeight: "700",
    },

    mealKcal: {
        color: "#4d7dff",
        fontSize: 22,
        fontWeight: "700",
    },

    foodRow: {
        marginTop: 22,
        paddingTop: 18,
        borderTopWidth: 1,
        borderTopColor: "rgba(255,255,255,0.05)",
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
    },

    foodLeft: {
        flexDirection: "row",
        alignItems: "center",
        gap: 16,
    },

    foodImage: {
        width: 72,
        height: 72,
        borderRadius: 18,
    },

    foodName: {
        color: "#fff",
        fontSize: 20,
        fontWeight: "600",
    },

    foodSubtitle: {
        marginTop: 4,
        color: "#9ca3af",
        fontSize: 16,
    },

    foodRight: {
        alignItems: "flex-end",
    },

    foodKcal: {
        color: "#4d7dff",
        fontSize: 24,
        fontWeight: "700",
    },

    foodKcalText: {
        color: "#d1d5db",
        fontSize: 16,
    },

    addFoodBtn: {
        marginTop: 24,
        borderWidth: 1,
        borderStyle: "dashed",
        borderColor: "rgba(255,255,255,0.12)",
        borderRadius: 18,
        paddingVertical: 18,
        justifyContent: "center",
        alignItems: "center",
        flexDirection: "row",
        gap: 10,
    },

    addFoodText: {
        color: "#3b82f6",
        fontSize: 22,
        fontWeight: "600",
    },

    bottomNav: {
        position: "absolute",
        bottom: 0,
        left: 0,
        right: 0,
        height: 100,
        backgroundColor: "#091120",
        borderTopLeftRadius: 34,
        borderTopRightRadius: 34,
        borderTopWidth: 1,
        borderColor: "rgba(255,255,255,0.06)",
        flexDirection: "row",
        justifyContent: "space-around",
        alignItems: "center",
        paddingBottom: 10,
    },

    navItem: {
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
    },

    navText: {
        color: "#8f9ab2",
        fontSize: 15,
    },

    activeLine: {
        width: 30,
        height: 3,
        borderRadius: 20,
        backgroundColor: "#3b82f6",
        marginTop: 4,
    },

    plusBtn: {
        width: 86,
        height: 86,
        borderRadius: 43,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "#4f46e5",
        marginTop: -40,
    },
});