import { createThemedStyles } from "../../styling/theme";
import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";

import { colors } from "../../styling/theme";
import type { UserRole } from "../../types/user";

type PremiumVerificationTickProps = {
    role?: UserRole | null;
    size?: number;
};

export default function PremiumVerificationTick({
    role,
    size = 16,
}: PremiumVerificationTickProps) {
    if (role !== "premium" && role !== "admin") {
        return null;
    }

    return (
        <View
            accessibilityLabel="Verified account"
            accessibilityRole="image"
            style={styles.container}
        >
            <Ionicons name="checkmark-circle" size={size} color={colors.success} />
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    container: {
        alignItems: "center",
        justifyContent: "center",
    },
}));
