import React, { useEffect, useState } from "react";
import { Text, View } from "react-native";
import Animated, {
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";

import { colors, createThemedStyles, fonts } from "../../styling/theme";

type ScanProgressProps = {
    /** Rough time the AI usually needs; the bar is paced to it. */
    expectedMs: number;
    /** Shown in order as the bar advances -- what the AI is "doing". */
    steps: string[];
    /** Smaller type and spacing for inline use (the diary composer). */
    compact?: boolean;
};

// The scan reports no real progress, so the bar is paced to how long a scan
// usually takes: it moves quickly at first, eases toward HOLD_AT by
// `expectedMs`, and then creeps rather than filling -- a bar that reaches 100%
// and sits there reads as frozen. The step labels are what keep people
// waiting instead of backing out: each one says something is happening.
const HOLD_AT = 0.9;
const CREEP_TO = 0.97;
const SLOW_HINT_AFTER = 1.35;

export default function ScanProgress({ expectedMs, steps, compact = false }: ScanProgressProps) {
    const progress = useSharedValue(0);
    const [elapsedMs, setElapsedMs] = useState(0);

    useEffect(() => {
        progress.value = withTiming(
            HOLD_AT,
            { duration: expectedMs, easing: Easing.out(Easing.cubic) },
            (finished) => {
                if (finished) {
                    progress.value = withTiming(CREEP_TO, {
                        duration: expectedMs * 2,
                        easing: Easing.linear,
                    });
                }
            }
        );

        const startedAt = Date.now();
        const timer = setInterval(() => setElapsedMs(Date.now() - startedAt), 250);
        return () => clearInterval(timer);
    }, [expectedMs, progress]);

    const fillStyle = useAnimatedStyle(() => ({
        width: `${progress.value * 100}%`,
    }));

    const fraction = elapsedMs / expectedMs;
    const stepIndex = Math.min(steps.length - 1, Math.floor(fraction * steps.length));
    const isSlow = fraction >= SLOW_HINT_AFTER;
    // Mirrors the bar's two timings so the number and the fill agree.
    const shown =
        fraction < 1
            ? HOLD_AT * (1 - (1 - fraction) ** 3)
            : HOLD_AT + (CREEP_TO - HOLD_AT) * Math.min(1, (fraction - 1) / 2);
    const percent = Math.round(shown * 100);

    return (
        <View
            style={[styles.root, compact && styles.rootCompact]}
            accessibilityRole="progressbar"
            accessibilityLabel={steps[stepIndex]}
            accessibilityValue={{ min: 0, max: 100, now: percent }}
        >
            <View style={styles.labelRow}>
                <Text style={[styles.step, compact && styles.stepCompact]} numberOfLines={1}>
                    {isSlow ? "Taking a little longer than usual…" : `${steps[stepIndex]}…`}
                </Text>
                <Text style={[styles.percent, compact && styles.percentCompact]}>{percent}%</Text>
            </View>
            <View style={[styles.track, compact && styles.trackCompact]}>
                <Animated.View style={[styles.fill, fillStyle]} />
            </View>
            {!compact ? (
                <View style={styles.dots}>
                    {steps.map((label, index) => (
                        <View
                            key={label}
                            style={[styles.dot, index <= stepIndex && styles.dotDone]}
                        />
                    ))}
                </View>
            ) : null}
        </View>
    );
}

const styles = createThemedStyles((themeColors) => ({
    root: {
        width: "100%",
        maxWidth: 320,
        gap: 10,
    },
    rootCompact: {
        maxWidth: undefined,
        gap: 6,
    },
    labelRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },
    step: {
        flex: 1,
        color: themeColors.text,
        fontFamily: fonts.body,
        fontSize: 15,
    },
    stepCompact: {
        color: themeColors.textSecondary,
        fontSize: 12,
    },
    percent: {
        color: themeColors.accent,
        fontFamily: fonts.label,
        fontSize: 14,
        fontVariant: ["tabular-nums"],
    },
    percentCompact: {
        fontSize: 12,
    },
    track: {
        height: 8,
        borderRadius: 999,
        backgroundColor: themeColors.accentSoft,
        overflow: "hidden",
    },
    trackCompact: {
        height: 5,
    },
    fill: {
        height: "100%",
        borderRadius: 999,
        backgroundColor: colors.accent,
    },
    dots: {
        flexDirection: "row",
        justifyContent: "center",
        gap: 6,
    },
    dot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: themeColors.border,
    },
    dotDone: {
        backgroundColor: themeColors.accent,
    },
}));
