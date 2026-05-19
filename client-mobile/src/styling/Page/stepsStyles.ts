// stepCounterStyles.js

import { StyleSheet } from "react-native";

export const styles = StyleSheet.create({

    container: {
        backgroundColor: "#09090f",
    },

    scrollContent: {
        padding: 14,
        paddingBottom: 120,
    },
 
    avatarText: {
        color: "#000",
        fontWeight: "700",
    },

    ringSection: {
        alignItems: "center",
        marginBottom: 24,
    },

    ringContainer: {
        width: 200,
        height: 200,
        justifyContent: "center",
        alignItems: "center",
        position: "relative",
    },

    svg: {
        transform: [{ rotate: "-90deg" }],
    },

    ringGlow: {
        position: "absolute",
        width: 160,
        height: 160,
        borderRadius: 999,
        backgroundColor: "rgba(0,255,135,0.08)",
    },

    ringInner: {
        position: "absolute",
        alignItems: "center",
    },

    ringSteps: {
        fontSize: 36,
        fontWeight: "800",
        color: "#fff",
    },

    ringLabel: {
        fontSize: 12,
        color: "##00ff87",
        textTransform: "uppercase",
        marginTop: 4,
    },

    ringGoal: {
        fontSize: 13,
        color: "#00ff87",
        fontWeight: "600",
        marginTop: 4,
    },

    progressPill: {
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: "#111120",
        borderRadius: 999,
        paddingVertical: 10,
        paddingHorizontal: 16,
        marginTop: 18,
        width: "100%",
        gap: 10,
    },

    progressText: {
        color: "##00ff87",
        fontSize: 12,
    },

    progressTrack: {
        flex: 1,
        height: 6,
        backgroundColor: "#1e1e35",
        borderRadius: 99,
        overflow: "hidden",
    },

    progressFill: {
        height: "100%",
        backgroundColor: "#00ff87",
        borderRadius: 99,
    },

    progressPct: {
        color: "#00ff87",
        fontWeight: "700",
        fontSize: 13,
    },

    sectionLabel: {
        color: "##00ff87",
        fontSize: 13,
        fontWeight: "700",
        marginBottom: 14,
        textTransform: "uppercase",
    },

    statsGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "space-between",
        gap: 12,
        marginBottom: 24,
    },

    statCard: {
        width: "48%",
        borderRadius: 20,
        padding: 16,
    },

    greenCard: {
        backgroundColor: "#0d2818",
    },

    blueCard: {
        backgroundColor: "#0a1a2e",
    },

    purpleCard: {
        backgroundColor: "#130f2e",
    },

    orangeCard: {
        backgroundColor: "#1f1208",
    },

    statIcon: {
        width: 38,
        height: 38,
        borderRadius: 12,
        justifyContent: "center",
        alignItems: "center",
        marginBottom: 12,
    },

    greenIcon: {
        backgroundColor: "rgba(0,255,135,0.15)",
    },

    blueIcon: {
        backgroundColor: "rgba(0,196,255,0.15)",
    },

    purpleIcon: {
        backgroundColor: "rgba(167,139,250,0.15)",
    },

    orangeIcon: {
        backgroundColor: "rgba(251,146,60,0.15)",
    },

    statValue: {
        fontSize: 24,
        fontWeight: "800",
        color: "#fff",
    },

    greenUnit: {
        color: "#00ff87",
    },

    blueUnit: {
        color: "#00c4ff",
    },

    purpleUnit: {
        color: "#a78bfa",
    },

    orangeUnit: {
        color: "#fb923c",
    },

    statLabel: {
        color: "##00ff87",
        fontSize: 12,
        marginTop: 4,
    },

    statDelta: {
        color: "#4ade80",
        fontSize: 11,
        marginTop: 4,
    },

    chartCard: {
        backgroundColor: "#0d0d1a",
        borderRadius: 24,
        padding: 18,
        marginBottom: 20,
    },

    chartHeader: {
        flexDirection: "row",
        justifyContent: "space-between",
        marginBottom: 20,
    },

    chartTitle: {
        color: "#fff",
        fontSize: 15,
        fontWeight: "700",
    },

    chartAvg: {
        color: "##00ff87",
        fontSize: 12,
    },

    chartAvgHighlight: {
        color: "#00ff87",
    },

    barsWrap: {
        flexDirection: "row",
        alignItems: "flex-end",
        height: 120,
        gap: 8,
    },

    barCol: {
        flex: 1,
        alignItems: "center",
    },

    barOuter: {
        flex: 1,
        width: "100%",
        justifyContent: "flex-end",
    },

    barFill: {
        width: "100%",
        borderRadius: 8,
    },

    todayBar: {
        backgroundColor: "#00ff87",
    },

    doneBar: {
        backgroundColor: "#00ff87",
    },

    lowBar: {
        backgroundColor: "##00ff87",
    },

    barDay: {
        color: "##00ff87",
        fontSize: 10,
        marginTop: 6,
    },

    todayBarDay: {
        color: "#00ff87",
        fontWeight: "700",
    },

    achievementCard: {
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: "##00ff87",
        borderRadius: 22,
        padding: 18,
        marginBottom: 20,
        gap: 14,
    },

    achievementIcon: {
        width: 56,
        height: 56,
        borderRadius: 18,
        backgroundColor: "rgba(167,139,250,0.15)",
        alignItems: "center",
        justifyContent: "center",
    },

    achievementTitle: {
        color: "##00ff87",
        fontSize: 16,
        fontWeight: "700",
    },

    badge: {
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        gap: 4,
        backgroundColor: "rgba(167,139,250,0.15)",
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        marginVertical: 6,
    },

    badgeText: {
        color: "#a78bfa",
        fontSize: 11,
        fontWeight: "600",
    },

    achievementMsg: {
        color: "##00ff87",
        fontSize: 12,
        lineHeight: 18,
    },

    motiveCard: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        backgroundColor: "#0a1a10",
        borderRadius: 20,
        padding: 16,
        marginBottom: 40,
    },

    motiveIcon: {
        width: 44,
        height: 44,
        borderRadius: 14,
        backgroundColor: "rgba(0,255,135,0.12)",
        alignItems: "center",
        justifyContent: "center",
    },

    motiveText: {
        flex: 1,
        color: "##00ff87",
        fontSize: 13,
        lineHeight: 20,
        fontStyle: "italic",
    },

});