import { StyleSheet } from "react-native";

export const styles = StyleSheet.create({

    container: {
        flex: 1,
        backgroundColor: "#050812",
        padding: 16,
    },

    backgroundGlowTop: {
        position: "absolute",
        width: 300,
        height: 300,
        backgroundColor: "rgba(117,182,255,0.12)",
        borderRadius: 999,
        top: -120,
        right: -120,
    },

    backgroundGlowBottom: {
        position: "absolute",
        width: 300,
        height: 300,
        backgroundColor: "rgba(184,248,79,0.08)",
        borderRadius: 999,
        bottom: -120,
        left: -120,
    },

    topbar: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: 22,
    },

    brandSub: {
        color: "#8E9BB6",
        fontSize: 12,
        marginBottom: 2,
    },

    brandTitle: {
        color: "#ECF1FF",
        fontSize: 22,
        fontWeight: "700",
    },

    bell: {
        width: 46,
        height: 46,
        borderRadius: 16,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "#131F36",
        borderWidth: 1,
        borderColor: "#31415F",
    },

    bellText: {
        color: "#ECF1FF",
        fontWeight: "700",
    },

    statsRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        marginBottom: 18,
    },

    statCard: {
        flex: 1,
        backgroundColor: "#0D1526",
        padding: 14,
        borderRadius: 20,
        marginHorizontal: 4,
        borderWidth: 1,
        borderColor: "rgba(94,119,168,0.18)",
    },

    statLabel: {
        color: "#8E9BB6",
        fontSize: 11,
        marginBottom: 8,
    },

    statValue: {
        color: "#ECF1FF",
        fontSize: 24,
        fontWeight: "700",
    },

    statSub: {
        color: "#ADC0DF",
        fontSize: 11,
        marginTop: 4,
    },

    quickCard: {
        backgroundColor: "#0D1526",
        borderRadius: 24,
        padding: 16,
        marginBottom: 18,
        borderWidth: 1,
        borderColor: "rgba(98,120,169,0.22)",
    },

    quickTitle: {
        color: "#ECF1FF",
        fontSize: 16,
        fontWeight: "700",
        marginBottom: 4,
    },

    quickDesc: {
        color: "#8E9BB6",
        fontSize: 12,
        marginBottom: 14,
    },

    inputShell: {
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: "#081224",
        borderRadius: 18,
        paddingLeft: 14,
        borderWidth: 1,
        borderColor: "rgba(100,122,168,0.22)",
    },

    input: {
        flex: 1,
        color: "#ECF1FF",
        height: 52,
    },

    addBtn: {
        width: 44,
        height: 44,
        borderRadius: 14,
        backgroundColor: "#C8FF4D",
        justifyContent: "center",
        alignItems: "center",
        marginRight: 4,
    },

    addBtnText: {
        fontSize: 22,
        fontWeight: "700",
        color: "#081108",
    },

    sectionHeader: {
        flexDirection: "row",
        justifyContent: "space-between",
        marginBottom: 14,
    },

    sectionTitle: {
        color: "#ECF1FF",
        fontSize: 14,
        fontWeight: "700",
    },

    sectionRight: {
        color: "#8E9BB6",
        fontSize: 12,
    },

    categoryCard: {
        backgroundColor: "#0D1526",
        borderRadius: 24,
        padding: 16,
        marginBottom: 14,
        borderWidth: 1,
        borderColor: "rgba(98,120,169,0.20)",
    },

    categoryTop: {
        flexDirection: "row",
        justifyContent: "space-between",
        marginBottom: 14,
    },

    categoryLeft: {
        flexDirection: "row",
        flex: 1,
    },

    categoryIcon: {
        width: 48,
        height: 48,
        borderRadius: 16,
        justifyContent: "center",
        alignItems: "center",
        marginRight: 12,
    },

    categoryIconText: {
        color: "#081108",
        fontWeight: "700",
    },

    categoryContent: {
        flex: 1,
    },

    categoryTitle: {
        color: "#ECF1FF",
        fontSize: 17,
        fontWeight: "700",
        marginBottom: 4,
    },

    categoryDescription: {
        color: "#8E9BB6",
        fontSize: 12,
    },

    badge: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        alignSelf: "flex-start",
    },

    badgeText: {
        fontSize: 11,
        fontWeight: "700",
    },

    progressTrack: {
        width: "100%",
        height: 8,
        borderRadius: 999,
        backgroundColor: "#25344F",
        overflow: "hidden",
    },

    progressFill: {
        height: "100%",
        borderRadius: 999,
    },

    cardMeta: {
        flexDirection: "row",
        justifyContent: "space-between",
        marginTop: 10,
    },

    metaText: {
        color: "#8E9BB6",
        fontSize: 11,
    },

});