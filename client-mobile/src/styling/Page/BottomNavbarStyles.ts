import { StyleSheet } from "react-native";

export const styles = StyleSheet.create({
    wrapper: {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        paddingHorizontal: 0,
        paddingTop: 2,
        borderTopWidth: 1,
        borderTopColor: "rgba(35, 52, 87, 0.95)",
        backgroundColor: "rgba(7, 18, 37, 0.98)",
    },

    row: {
        flexDirection: "row",
        alignItems: "flex-end",
        justifyContent: "space-between",
        gap: 6,
        minHeight: 62,
        paddingHorizontal: 18,
        paddingTop: 10,
        paddingBottom: 8,
        backgroundColor: "transparent",
    },

    navItem: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
        paddingBottom: 2,
    },

    iconWrap: {
        width: 30,
        height: 30,
        borderRadius: 15,
        alignItems: "center",
        justifyContent: "center",
    },

    activeIconWrap: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(200,255,99,0.08)",
        shadowColor: "#B8F84F",
        shadowOpacity: 0.18,
        shadowRadius: 10,
        shadowOffset: {
            width: 0,
            height: 2,
        },
    },

    activeText: {
        color: "#C8FF63",
        fontSize: 11,
        fontWeight: "600",
    },

    inactiveText: {
        color: "#8C97B2",
        fontSize: 11,
        fontWeight: "500",
    },

    centerSlot: {
        flex: 1,
        alignItems: "center",
    },

    centerGlow: {
        position: "absolute",
        top: 6,
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: "rgba(184,248,79,0.18)",
    },

    centerButton: {
        width: 58,
        height: 58,
        borderRadius: 999,
        marginTop: -30,
        backgroundColor: "#C8FF63",
        alignItems: "center",
        justifyContent: "center",
        shadowColor: "#B8F84F",
        shadowOpacity: 0.42,
        shadowRadius: 22,
        shadowOffset: {
            width: 0,
            height: 10,
        },
        elevation: 18,
    },
});
