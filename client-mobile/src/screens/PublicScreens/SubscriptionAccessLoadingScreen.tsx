import { ActivityIndicator, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
    colors,
    createThemedStyles,
    fonts,
    spacing,
} from "../../styling/theme";

export default function SubscriptionAccessLoadingScreen() {
    return (
        <SafeAreaView style={styles.safe}>
            <View style={styles.body}>
                <ActivityIndicator size="large" color={colors.accent} />
                <Text style={styles.title}>Checking membership</Text>
                <Text style={styles.copy}>
                    Aurax Fit will open after the server confirms your access.
                </Text>
            </View>
        </SafeAreaView>
    );
}

const styles = createThemedStyles((colors) => ({
    safe: { flex: 1, backgroundColor: colors.background },
    body: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        padding: spacing.xxl,
    },
    title: {
        fontFamily: fonts.heading,
        fontSize: 20,
        color: colors.text,
        marginTop: spacing.lg,
    },
    copy: {
        fontFamily: fonts.body,
        fontSize: 14,
        lineHeight: 21,
        color: colors.textSecondary,
        textAlign: "center",
        marginTop: spacing.sm,
    },
}));
