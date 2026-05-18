import React from "react";
import {
    View,
    Text,
    TouchableOpacity,
    Image,
    StyleSheet,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";
import { useAuthStore } from "../store/authStore";

const logo = require("../../assets/logo.png");

export default function TopNavbar() {
    const user = useAuthStore((state) => state.user);
    
    const fullName = user?.username || "User";
    const firstName = fullName.split(" ")[0];

    return (
        <View style={styles.topNavbar}>
            <View style={styles.header}>
                <View style={styles.brandRow}>
                    <View style={styles.logoFrame}>
                        <Image
                            source={logo}
                            style={styles.logoImage}
                        />
                    </View>

                    <Text style={styles.headerHeading}>
                        Welcome {firstName}
                    </Text>
                </View>

                <TouchableOpacity
                    activeOpacity={0.85}
                    style={styles.notificationButton}
                >
                    <Ionicons
                        name="notifications"
                        size={18}
                        color="#FFD45A"
                    />

                    <View style={styles.notificationDot} />
                </TouchableOpacity>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    topNavbar: {
        width: "100%",
        alignSelf: "stretch",
        marginBottom: 14,
    },
    header: {
        width: "100%",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    brandRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        flex: 1,
        marginRight: 12,
    },
    logoFrame: {
        width: 50,
        height: 50,
        borderRadius: 25,
        overflow: "hidden",
        backgroundColor: "#B8F84F",
        elevation: 8,
        shadowColor: "#B8F84F",
        shadowOpacity: 0.22,
        shadowRadius: 16,
        shadowOffset: {
            width: 0,
            height: 8,
        },
    },
    logoImage: {
        width: "100%",
        height: "100%",
    },
    headerHeading: {
        color: "#F5F7FF",
        fontSize: 18,
        fontWeight: "700",
        letterSpacing: 0.2,
    },
    notificationButton: {
        width: 44,
        height: 44,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: "#31415F",
        backgroundColor: "#16233C",
        alignItems: "center",
        justifyContent: "center",
    },
    notificationDot: {
        position: "absolute",
        top: 8,
        right: 8,
        width: 8,
        height: 8,
        borderRadius: 999,
        backgroundColor: "#B8F84F",
    },
});