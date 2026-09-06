import { useEffect, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";

import SplashScreen from "../../components/SplashScreen";
import { refreshSubscriptionAccess } from "../../services/subscriptionAccess";
import { useAuthStore } from "../../store/authStore";
import { fonts, spacing } from "../../styling/theme";

/**
 * The access check, shown as nothing at all.
 *
 * This used to be a panel of its own -- a spinner, the words "Checking access",
 * and a line about waiting for the server -- which turned an internal step into
 * a screen the user had to read and get past. Opening the app is not a moment
 * to explain bookkeeping. A verified member never reaches this state anyway,
 * because the cached grant opens the app immediately; everyone else is here for
 * a fraction of a second while a request completes.
 *
 * So it shows the launch splash, which is what was on screen a moment ago. The
 * check finishes and the app opens, or it fails and the paywall takes over, and
 * either way the user saw one continuous launch.
 */

/**
 * How long before admitting something is wrong.
 *
 * A check that drags this long has almost certainly hit a dead connection on a
 * first launch, with no cached grant to fall back on. A splash that never ends
 * is worse than a sentence explaining why, so the escape hatch is kept -- just
 * behind the delay, rather than in front of every launch.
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
        <View style={styles.root}>
            <SplashScreen />

            {isSlow ? (
                <View style={styles.slowFooter} pointerEvents="box-none">
                    <Text style={styles.copy}>
                        This is taking longer than usual. Check your connection.
                    </Text>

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
                </View>
            ) : null}
        </View>
    );
}

/**
 * Fixed colours rather than theme tokens: this sits on the splash, which paints
 * its own dark ground on both themes, so a themed colour here would be the one
 * thing on screen that flips.
 */
const SPLASH_TEXT = "#8A94A6";
const SPLASH_ACCENT = "#E2E8F5";

const styles = {
    root: { flex: 1 },
    slowFooter: {
        position: "absolute" as const,
        left: 0,
        right: 0,
        bottom: spacing.xxl,
        alignItems: "center" as const,
        paddingHorizontal: spacing.xxl,
        gap: spacing.md,
    },
    copy: {
        fontFamily: fonts.body,
        fontSize: 13,
        lineHeight: 19,
        color: SPLASH_TEXT,
        textAlign: "center" as const,
    },
    retry: {
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.xl,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: SPLASH_ACCENT,
    },
    retryBusy: { opacity: 0.58 },
    retryLabel: {
        fontFamily: fonts.body,
        fontSize: 14,
        color: SPLASH_ACCENT,
    },
};
