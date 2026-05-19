import { StyleSheet } from "react-native";

export const styles = StyleSheet.create({

    container: {
        flex: 1,
        backgroundColor: "#030712",
        paddingHorizontal: 18,
        paddingTop: 20,
    },

    statsRow: {
        flexDirection: "row",
        gap: 14,
        marginBottom: 24,
    },

    statCard: {
        flex: 1,
        backgroundColor: "#0F172A",
        borderRadius: 24,
        paddingVertical: 20,
        paddingHorizontal: 18,
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.06)",

        shadowColor: "#84CC16",
        shadowOffset: {
            width: 0,
            height: 10,
        },
        shadowOpacity: 0.12,
        shadowRadius: 20,
        elevation: 8,
    },

    statLabel: {
        color: "#94A3B8",
        fontSize: 13,
        fontWeight: "500",
        letterSpacing: 0.4,
    },

    statValue: {
        color: "#FFFFFF",
        fontSize: 32,
        fontWeight: "800",
        marginTop: 8,
    },

    composer: {
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: "#0F172A",
        padding: 10,
        borderRadius: 22,
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.06)",

        shadowColor: "#000",
        shadowOffset: {
            width: 0,
            height: 6,
        },
        shadowOpacity: 0.18,
        shadowRadius: 14,
        elevation: 5,
    },

    input: {
        flex: 1,
        color: "#FFFFFF",
        fontSize: 15,
        paddingHorizontal: 10,
        fontWeight: "500",
    },

    addButton: {
        width: 52,
        height: 52,
        borderRadius: 18,
        backgroundColor: "#B8F84F",
        justifyContent: "center",
        alignItems: "center",

        shadowColor: "#B8F84F",
        shadowOffset: {
            width: 0,
            height: 8,
        },
        shadowOpacity: 0.35,
        shadowRadius: 16,
        elevation: 10,
    },

    addButtonText: {
        fontSize: 28,
        fontWeight: "800",
        color: "#000000",
        marginTop: -2,
    },

    taskList: {
        paddingTop: 24,
        gap: 14,
        paddingBottom: 120,
    },

    taskCard: {
        backgroundColor: "#0F172A",
        borderRadius: 24,
        padding: 16,
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.05)",

        shadowColor: "#000",
        shadowOffset: {
            width: 0,
            height: 6,
        },
        shadowOpacity: 0.18,
        shadowRadius: 12,
        elevation: 4,
    },

    taskDone: {
        opacity: 0.55,
        transform: [{ scale: 0.98 }],
    },

    taskLeft: {
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        flex: 1,
    },

    checkButton: {
        width: 28,
        height: 28,
        borderRadius: 10,
        borderWidth: 2,
        borderColor: "#334155",
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "#111827",
    },

    checkButtonDone: {
        backgroundColor: "#B8F84F",
        borderColor: "#B8F84F",
    },

    checkText: {
        color: "#000000",
        fontSize: 13,
        fontWeight: "800",
    },

    taskName: {
        color: "#F8FAFC",
        fontSize: 16,
        fontWeight: "600",
        flex: 1,
        lineHeight: 22,
    },

    taskNameDone: {
        textDecorationLine: "line-through",
        color: "#94A3B8",
    },

    taskTag: {
        fontSize: 11,
        color: "#38BDF8",
        fontWeight: "700",
        backgroundColor: "rgba(56,189,248,0.12)",
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        overflow: "hidden",
    },

});