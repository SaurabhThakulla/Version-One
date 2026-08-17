import { useEffect, useState } from "react";
import {
    ActivityIndicator,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { refreshSubscriptionAccess } from "../../services/subscriptionAccess";
import { useAuthStore } from "../../store/authStore";
import {
    colors,
    createThemedStyles,
    fonts,
    spacing,
} from "../../styling/theme";

/**
 * How long to spin before admitting something is wrong. A verified member no
 * longer waits here at all -- the cached grant opens the app immediately -- so
 * reaching this point means either a first launch or a check with nothing to
 * fall back on, and a bare spinner with no way out is the worst thing to show.
 */
const SLOW_CHECK_MS = 6_000;

export default function SubscriptionAccessLoadingScreen() {
    const userId = useAuthStore((state) => state.user?.id ?? null);
    const [isSlow, setSlow] = useState(false);
    const [isRetrying, setRetrying] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => setSlow(true), SLOW_CHECK_MS);
        return () => clearTimeout(timer);
    }, []);

    const retry = async () => {
        if (!userId || isRetrying) return;

        setRetrying(true);
        try {
            await refreshSubscriptionAccess(userId);
        } finally {
            setRetrying(false);
        }
    };

    return (
        <SafeAreaView style={styles.safe}>
            <View style={styles.body}>
                <ActivityIndicator size="large" color={colors.accent} />
                <Text style={styles.title}>Checking membership</Text>
                <Text style={styles.copy}>
                    {isSlow
                        ? "This is taking longer than usual. You may be offline -- check your connection and try again."
                        : "Aurax Fit will open after the server confirms your access."}
                </Text>

                {isSlow ? (
                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel="Check membership again"
                        accessibilityState={{ disabled: isRetrying }}
                        disabled={isRetrying}
                        style={[styles.retry, isRetrying && styles.retryBusy]}
                        onPress={() => void retry()}
                    >
                        <Text style={styles.retryLabel}>
                            {isRetrying ? "Checking..." : "Try again"}
                        </Text>
                    </TouchableOpacity>
                ) : null}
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
    retry: {
        marginTop: spacing.lg,
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.xl,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: colors.accent,
    },
    retryBusy: { opacity: 0.58 },
    retryLabel: {
        fontFamily: fonts.body,
        fontSize: 14,
        color: colors.accent,
    },
}));
