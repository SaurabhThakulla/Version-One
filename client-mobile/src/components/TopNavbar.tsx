import React from "react";
import { View, Text, TouchableOpacity, Image, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useNavigation } from "@react-navigation/native";
import { useAuthStore } from "../store/authStore";
import { RootStackParamList } from "../types/types";

const logo = require("../../assets/logo.png");

export default function TopNavbar() {
    const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
    const user = useAuthStore((state) => state.user);

    const fullName = user?.username || "User";
    const firstName = fullName.split(" ")[0];

    return (
        <View style={styles.topNavbar}>
            <View style={styles.header}>
                <View style={styles.brandRow}>
                    <View style={styles.logoFrame}>
                        <Image source={logo} style={styles.logoImage} />
                    </View>

                    <Text style={styles.headerHeading}>Welcome {firstName}</Text>
                </View>

                <TouchableOpacity
                    activeOpacity={0.85}
                    style={styles.notificationButton}
                    onPress={() => navigation.navigate("Main", { initialTab: "Shop" })}
                >
                    <Ionicons name="cart-outline" size={18} color="#C8FF4D" />
                    <Text style={styles.shopText}>Shop</Text>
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
        elevation: 8,
        shadowOpacity: 0.22,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 8 },
    },
    logoImage: { width: "100%", height: "100%" },
    headerHeading: {
        color: "#F5F7FF",
        fontSize: 18,
        fontWeight: "700",
        letterSpacing: 0.2,
    },
    notificationButton: {
        height: 44,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: "#31415F",
        backgroundColor: "#16233C",
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 10,
        flexDirection: "row",
    },
    coinStack: {
        width: 36,
        height: 36,
        alignItems: "center",
        justifyContent: "center",
    },
    smallCoin: {
        position: "absolute",
        width: 20,
        height: 20,
        borderRadius: 10,
        backgroundColor: "#FFD45A",
        borderWidth: 1,
        borderColor: "#D1A43A",
        transform: [{ translateX: -4 }, { translateY: -4 }],
        elevation: 2,
    },
    smallCoinOverlap: {
        position: "absolute",
        width: 20,
        height: 20,
        borderRadius: 10,
        backgroundColor: "#FFD45A",
        borderWidth: 1,
        borderColor: "#D1A43A",
        transform: [{ translateX: 4 }, { translateY: 4 }],
        elevation: 1,
        opacity: 0.95,
    },
    shopText: {
        color: "#C8FF4D",
        marginLeft: 8,
        fontWeight: "700",
    },
});
