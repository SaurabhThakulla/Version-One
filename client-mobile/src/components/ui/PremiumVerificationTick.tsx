import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";

import type { UserRole } from "../../types/user";

type PremiumVerificationTickProps = {
    role?: UserRole | null;
    size?: number;
};

export default function PremiumVerificationTick({
    role,
    size = 16,
}: PremiumVerificationTickProps) {
    if (role !== "premium") {
        return null;
    }

    return (
        <View
            accessibilityLabel="Premium verified account"
            accessibilityRole="image"
            style={styles.container}
        >
            <Ionicons name="checkmark-circle" size={size} color="#4EA1FF" />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        alignItems: "center",
        justifyContent: "center",
    },
});
