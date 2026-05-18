import { StyleSheet } from "react-native";

export const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: "#09090D",
    },

    scrollContainer: {
        paddingHorizontal: 18,
        paddingTop: 8,
        paddingBottom: 120,
    },

    statsRow: {
        flexDirection: "row",
        gap: 10,
        marginVertical: 16,
    },

    statCard: {
        flex: 1,
        backgroundColor: "rgba(255,255,255,0.03)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.07)",
        borderRadius: 16,
        padding: 12,
    },

    statLabel: {
        color: "#ade0a0",
        fontSize: 9,
        fontWeight: "700",
        textTransform: "uppercase",
        letterSpacing: 0.8,
        marginBottom: 6,
    },

    statValue: {
        color: "#F0F4FF",
        fontSize: 26,
        fontWeight: "800",
        lineHeight: 28,
        marginBottom: 4,
    },

    statNote: {
        color: "#ade0a0",
        fontSize: 9,
        lineHeight: 14,
    },

    sectionHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 20,
        marginBottom: 14,
    },

    sectionTitle: {
        color: "#F0F4FF",
        fontSize: 22,
        fontWeight: "700",
    },

    sectionRight: {
        color: "#ade0a0",
        fontSize: 12,
    },

    categoryCard: {
        backgroundColor: "rgba(255,255,255,0.03)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.07)",
        borderRadius: 20,
        padding: 16,
        marginBottom: 12,
        overflow: "hidden",
    },

    backgroundGlowTop: {
        position: "absolute",
        top: -110,
        left: -60,
        width: 220,
        height: 220,
        borderRadius: 999,
        backgroundColor: "rgba(30, 70, 126, 0.28)",
    },

    backgroundGlowLeft: {
        position: "absolute",
        left: -130,
        top: 300,
        width: 260,
        height: 260,
        borderRadius: 999,
        backgroundColor: "rgba(184, 248, 79, 0.10)",
    },

    backgroundGlowRight: {
        position: "absolute",
        right: -120,
        top: 520,
        width: 220,
        height: 220,
        borderRadius: 999,
        backgroundColor: "rgba(96, 160, 255, 0.12)",
    },


    categoryShine: {
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        height: 1,
    },

    categoryTop: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginBottom: 14,
    },

    categoryIcon: {
        width: 46,
        height: 46,
        borderRadius: 14,
        justifyContent: "center",
        alignItems: "center",
    },

    categoryIconText: {
        color: "#09090D",
        fontWeight: "800",
        fontSize: 13,
    },

    categoryContent: {
        flex: 1,
    },

    categoryTitle: {
        color: "#F0F4FF",
        fontSize: 15,
        fontWeight: "700",
        marginBottom: 3,
    },

    categoryDescription: {
        color: "#ade0a0",
        fontSize: 11,
        lineHeight: 16,
    },

    taskBadge: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        borderWidth: 1,
    },

    taskBadgeText: {
        fontSize: 10,
        fontWeight: "700",
    },

    progressBar: {
        width: "100%",
        height: 5,
        backgroundColor: "rgba(255,255,255,0.06)",
        borderRadius: 999,
        overflow: "hidden",
        marginBottom: 9,
    },

    progressFill: {
        height: "100%",
        borderRadius: 999,
    },

    progressBottom: {
        flexDirection: "row",
        justifyContent: "space-between",
    },

    progressText: {
        color: "#ade0a0",
        fontSize: 10,
    },
});