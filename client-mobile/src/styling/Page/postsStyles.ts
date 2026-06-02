import { StyleSheet } from "react-native";

export const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: "#09090D",
    },

    backgroundGlowGreen: {
        position: "absolute",
        left: -80,
        top: 240,
        zIndex: -1,
        width: 180,
        height: 180,
        borderRadius: 999,
        backgroundColor: "rgba(184,248,79,0.10)",
    },

    backgroundGlowBlue: {
        position: "absolute",
        right: -60,
        bottom: 120,
        zIndex: -1,
        width: 160,
        height: 160,
        borderRadius: 999,
        backgroundColor: "rgba(80,140,255,0.10)",
    },

    scrollContainer: {
        paddingHorizontal: 18,
        paddingBottom: 120,
        paddingTop: 8,
    },

    header: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        zIndex: -1,
        paddingVertical: 14,
        marginBottom: 4,
        borderBottomWidth: 1,
        borderBottomColor: "rgba(255,255,255,0.05)",
    },

    headerLeft: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
    },

    logoBox: {
        width: 42,
        height: 42,
        borderRadius: 15,

        backgroundColor: "#C8F53B",

        alignItems: "center",
        justifyContent: "center",
    },

    logoText: {
        color: "black",
        fontWeight: "700",
        fontSize: 14,
    },

    communityText: {
        color: "#8C8CA1",
        textTransform: "uppercase",
        letterSpacing: 1.3,
        fontSize: 7,
    },

    appTitle: {
        color: "white",
        fontSize: 24,
        fontWeight: "700",
    },

    searchWrapper: {
        marginTop: 18,
    },

    searchBox: {
        height: 48,
        borderRadius: 18,
        zIndex: -1,
        backgroundColor: "rgba(255,255,255,0.05)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.05)",
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 16,
        gap: 12,
    },

    searchInput: {
        flex: 1,
        color: "white",
        fontSize: 12,
    },

    createActionWrap: {
        marginTop: 18,
    },

    sectionHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",

        marginTop: 4,
        marginBottom: 16,
    },

    sectionTitle: {
        color: "white",
        fontSize: 24,
        fontWeight: "700",
    },

    trendingBadge: {
        paddingHorizontal: 10,
        paddingVertical: 6,

        borderRadius: 999,

        backgroundColor: "rgba(200,245,59,0.1)",

        borderWidth: 1,
        borderColor: "rgba(200,245,59,0.2)",
    },

    trendingText: {
        color: "#C8F53B",
        fontSize: 8,
        fontWeight: "600",
    },

    postsWrapper: {
        gap: 16,
    },

    postCard: {
        backgroundColor: "rgba(255,255,255,0.03)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.07)",
        borderRadius: 20,
        padding: 16,
        overflow: "hidden",
    },

    postCardShine: {
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        height: 1,
        backgroundColor: "rgba(200,245,59,0.12)",
    },

    postTop: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 12,
    },

    authorRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
    },

    voteRow: {
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: "rgba(255,255,255,0.04)",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.07)",
        borderRadius: 10,
        overflow: "hidden",
    },

    voteButton: {
        width: 32,
        height: 30,
        alignItems: "center",
        justifyContent: "center",
    },

    voteCount: {
        color: "white",
        fontWeight: "700",
        fontSize: 12,
        paddingHorizontal: 10,
        height: 30,
        textAlignVertical: "center",
        borderLeftWidth: 1,
        borderRightWidth: 1,
        borderColor: "rgba(255,255,255,0.07)",
    },

    postBottom: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: 14,
    },

    actionsRight: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },

    actionBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.06)",
        backgroundColor: "rgba(255,255,255,0.03)",
    },

    bottomActionText: {
        color: "#555870",
        fontSize: 11,
    },

    tagBadge: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
        borderWidth: 1,
    },

    avatarBox: {
        width: 34,
        height: 34,
        borderRadius: 10,
        alignItems: "center",
        justifyContent: "center",
    },

    avatarText: {
        color: "#09090D",
        fontWeight: "700",
        fontSize: 13,
    },

    authorName: {
        color: "#F0F4FF",
        fontSize: 13,
        fontWeight: "600",
    },

    authorNameRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
    },

    postTime: {
        color: "#ade0a0",
        fontSize: 11,
        marginTop: 1,
    },

    postTitle: {
        color: "#F0F4FF",
        fontSize: 15,
        fontWeight: "700",
        lineHeight: 21,
        marginBottom: 7,
    },

    postDescription: {
        color: "#ade0a0",
        fontSize: 12,
        lineHeight: 18,
    },
});
