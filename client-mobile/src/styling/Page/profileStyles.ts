import { StyleSheet } from "react-native";

export const styles = StyleSheet.create({

    container: {
        flex: 1,
        backgroundColor: "#09090D",
    },

    scrollContainer: {
        padding: 16,
        paddingBottom: 120,
    },

    heroCard: {
        backgroundColor: "rgba(255,255,255,0.03)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.07)",
        borderRadius: 24,
        padding: 20,
        marginBottom: 12,
        overflow: "hidden",
    },

    heroShine: {
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        height: 1,
        backgroundColor: "rgba(200,245,59,0.2)",
    },

    heroGlow: {
        position: "absolute",
        top: -60,
        right: -60,
        width: 180,
        height: 180,
        borderRadius: 999,
        backgroundColor: "rgba(200,245,59,0.05)",
    },

    eyebrow: {
        color: "#ade0a0",
        fontSize: 9,
        fontWeight: "700",
        letterSpacing: 1.2,
        textTransform: "uppercase",
        marginBottom: 16,
    },

    profileRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 16,
    },

    avatar: {
        width: 64,
        height: 64,
        borderRadius: 18,
        backgroundColor: "#C8FF4D",
        alignItems: "center",
        justifyContent: "center",
    },

    avatarText: {
        color: "#09090D",
        fontSize: 20,
        fontWeight: "800",
    },

    profileInfo: {
        flex: 1,
    },

    profileName: {
        color: "#F0F4FF",
        fontSize: 22,
        fontWeight: "700",
        marginBottom: 8,
    },

    badges: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6,
        marginBottom: 6,
    },

    badge: {
        backgroundColor: "rgba(200,245,59,0.08)",
        borderWidth: 1,
        borderColor: "rgba(200,245,59,0.2)",
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 3,
    },

    badgeText: {
        color: "#C8FF4D",
        fontSize: 10,
        fontWeight: "600",
    },

    tasksDone: {
        color: "#ade0a0",
        fontSize: 11,
    },

    xpWrap: {
        marginTop: 16,
    },

    xpLabel: {
        flexDirection: "row",
        justifyContent: "space-between",
        marginBottom: 6,
    },

    xpText: {
        color: "#ade0a0",
        fontSize: 10,
    },

    xpValue: {
        color: "#C8FF4D",
        fontSize: 10,
        fontWeight: "700",
    },

    xpTrack: {
        height: 5,
        borderRadius: 999,
        overflow: "hidden",
        backgroundColor: "rgba(255,255,255,0.06)",
    },

    xpFill: {
        width: "62%",
        height: "100%",
        backgroundColor: "#C8FF4D",
    },

    miniGrid: {
        flexDirection: "row",
        gap: 10,
        marginBottom: 12,
    },

    miniCard: {
        flex: 1,
        backgroundColor: "rgba(255,255,255,0.03)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.07)",
        borderRadius: 20,
        padding: 16,
    },

    cardLabel: {
        color: "#ade0a0",
        fontSize: 9,
        fontWeight: "700",
        textTransform: "uppercase",
        marginBottom: 8,
    },

    cardValue: {
        color: "#F0F4FF",
        fontSize: 32,
        fontWeight: "800",
        marginBottom: 10,
    },

    miniTrack: {
        height: 4,
        borderRadius: 999,
        overflow: "hidden",
        backgroundColor: "rgba(255,255,255,0.06)",
        marginBottom: 6,
    },

    miniFill: {
        width: "70%",
        height: "100%",
        backgroundColor: "#C8FF4D",
    },

    subText: {
        color: "#ade0a0",
        fontSize: 10,
    },

    detailCard: {
        backgroundColor: "rgba(255,255,255,0.03)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.07)",
        borderRadius: 22,
        padding: 16,
        marginBottom: 12,
        overflow: "hidden",
    },

    detailHeader: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "flex-start",
        gap: 12,
        marginBottom: 8,
    },

    detailTitle: {
        color: "#F0F4FF",
        fontSize: 16,
        fontWeight: "800",
    },

    detailSubtitle: {
        color: "#8C97B2",
        fontSize: 11,
        marginTop: 3,
    },

    detailBadge: {
        borderWidth: 1,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
        backgroundColor: "rgba(255,255,255,0.03)",
    },

    detailBadgeText: {
        fontSize: 10,
        fontWeight: "800",
        textTransform: "uppercase",
    },

    detailChartWrap: {
        alignItems: "center",
        marginTop: 2,
        marginBottom: 4,
    },

    metricGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
    },

    metricPill: {
        width: "48%",
        borderRadius: 14,
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.07)",
        backgroundColor: "rgba(5,10,20,0.38)",
        paddingHorizontal: 10,
        paddingVertical: 9,
    },

    metricLabel: {
        color: "#8C97B2",
        fontSize: 10,
        fontWeight: "700",
        textTransform: "uppercase",
    },

    metricValue: {
        marginTop: 4,
        fontSize: 16,
        fontWeight: "900",
    },

    chartCard: {
        backgroundColor: "rgba(255,255,255,0.03)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.07)",
        borderRadius: 20,
        padding: 16,
        marginBottom: 12,
    },

    chartHeader: {
        flexDirection: "row",
        justifyContent: "space-between",
        marginBottom: 20,
    },

    chartTitle: {
        color: "#F0F4FF",
        fontSize: 15,
        fontWeight: "700",
    },

    chartSub: {
        color: "#ade0a0",
        fontSize: 11,
    },

    bars: {
        flexDirection: "row",
        alignItems: "flex-end",
        justifyContent: "space-between",
        height: 140,
        gap: 6,
    },

    barWrap: {
        flex: 1,
        alignItems: "center",
        gap: 6,
    },

    barTrack: {
        flex: 1,
        width: "100%",
        backgroundColor: "rgba(255,255,255,0.05)",
        borderRadius: 6,
        justifyContent: "flex-end",
        overflow: "hidden",
    },

    barFill: {
        width: "100%",
        backgroundColor: "#C8FF4D",
        borderRadius: 6,
    },

    activeBarFill: {
        backgroundColor: "#C8FF4D",
    },

    barValue: {
        color: "#C8FF4D",
        fontSize: 9,
        fontWeight: "700",
    },

    barDay: {
        color: "#ade0a0",
        fontSize: 9,
    },

    activeBarText: {
        color: "#C8FF4D",
    },

    postsCard: {
        backgroundColor: "rgba(255,255,255,0.03)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.07)",
        borderRadius: 20,
        padding: 16,
    },

    postsHeader: {
        flexDirection: "row",
        justifyContent: "space-between",
        marginBottom: 14,
    },

    postsTitle: {
        color: "#F0F4FF",
        fontSize: 15,
        fontWeight: "700",
    },

    postsCount: {
        color: "#555870",
        fontSize: 11,
    },

    postItem: {
        paddingVertical: 12,
        borderTopWidth: 1,
        borderTopColor: "rgba(255,255,255,0.05)",
    },

    postTopRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        marginBottom: 6,
    },

    postTag: {
        backgroundColor: "rgba(200,245,59,0.08)",
        borderWidth: 1,
        borderColor: "rgba(200,245,59,0.15)",
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 3,
    },

    postTagText: {
        color: "#C8FF4D",
        fontSize: 9,
        fontWeight: "700",
        textTransform: "uppercase",
    },

    dietTag: {
        backgroundColor: "rgba(80,140,255,0.08)",
        borderColor: "rgba(80,140,255,0.15)",
    },

    dietTagText: {
        color: "#6B9FFF",
    },

    postTime: {
        color: "#555870",
        fontSize: 10,
    },

    postTitle: {
        color: "#F0F4FF",
        fontSize: 13,
        fontWeight: "600",
        lineHeight: 20,
        marginBottom: 6,
    },

    postMeta: {
        flexDirection: "row",
        gap: 12,
    },

    votes: {
        color: "#C8FF4D",
        fontSize: 10,
    },

    metaText: {
        color: "#ade0a0",
        fontSize: 10,
    },

});
