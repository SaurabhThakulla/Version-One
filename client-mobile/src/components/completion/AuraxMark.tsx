import { useEffect, useRef } from "react";
import { Animated, Easing, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from "react-native-svg";

import { colors } from "../../styling/theme";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export type AuraxMarkProps = {
    size?: number;
    /** Skips the reveal, e.g. when the mark is shown in a static context. */
    disabled?: boolean;
};

/**
 * The Aurax mark: a ring that draws itself, with the chevron rising inside it.
 *
 * Fast on purpose. The whole reveal is under a second because it stands between
 * the user and their results, and a celebration that has to be waited out stops
 * being one.
 */
export default function AuraxMark({ size = 108, disabled = false }: AuraxMarkProps) {
    const ringProgress = useRef(new Animated.Value(disabled ? 1 : 0)).current;
    const markScale = useRef(new Animated.Value(disabled ? 1 : 0.6)).current;
    const markOpacity = useRef(new Animated.Value(disabled ? 1 : 0)).current;
    const glow = useRef(new Animated.Value(disabled ? 1 : 0)).current;

    const stroke = 5;
    const radius = (size - stroke) / 2;
    const circumference = 2 * Math.PI * radius;

    useEffect(() => {
        if (disabled) {
            return;
        }

        const animation = Animated.parallel([
            Animated.timing(ringProgress, {
                toValue: 1,
                duration: 620,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: false,
            }),
            Animated.sequence([
                Animated.delay(160),
                Animated.spring(markScale, {
                    toValue: 1,
                    damping: 11,
                    stiffness: 160,
                    mass: 0.6,
                    useNativeDriver: true,
                }),
            ]),
            Animated.sequence([
                Animated.delay(160),
                Animated.timing(markOpacity, {
                    toValue: 1,
                    duration: 240,
                    useNativeDriver: true,
                }),
            ]),
            Animated.timing(glow, {
                toValue: 1,
                duration: 700,
                easing: Easing.out(Easing.quad),
                useNativeDriver: true,
            }),
        ]);

        animation.start();
        return () => animation.stop();
    }, [disabled, glow, markOpacity, markScale, ringProgress]);

    const strokeDashoffset = ringProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [circumference, 0],
    });

    return (
        <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
            <Animated.View
                pointerEvents="none"
                style={{
                    position: "absolute",
                    width: size * 1.6,
                    height: size * 1.6,
                    borderRadius: size,
                    backgroundColor: colors.accentSoft,
                    opacity: glow.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, 1],
                    }),
                    transform: [
                        {
                            scale: glow.interpolate({
                                inputRange: [0, 1],
                                outputRange: [0.6, 1],
                            }),
                        },
                    ],
                }}
            />

            <Svg width={size} height={size}>
                <Defs>
                    <LinearGradient id="auraxMarkRing" x1="0" y1="0" x2="1" y2="1">
                        <Stop offset="0" stopColor={colors.accentSecondary} />
                        <Stop offset="1" stopColor={colors.accent} />
                    </LinearGradient>
                </Defs>
                <Circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke={colors.border}
                    strokeWidth={stroke}
                    fill="none"
                />
                <AnimatedCircle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke="url(#auraxMarkRing)"
                    strokeWidth={stroke}
                    fill="none"
                    strokeLinecap="round"
                    strokeDasharray={`${circumference} ${circumference}`}
                    strokeDashoffset={strokeDashoffset}
                    rotation="-90"
                    origin={`${size / 2}, ${size / 2}`}
                />
            </Svg>

            <Animated.View
                style={{
                    position: "absolute",
                    opacity: markOpacity,
                    transform: [{ scale: markScale }],
                }}
            >
                <Svg width={size * 0.5} height={size * 0.5} viewBox="0 0 48 48">
                    {/* The Aurax chevron: an upward stroke, read as both an "A"
                        and a rising trend line. */}
                    <Path
                        d="M8 38 L24 10 L40 38"
                        stroke={colors.text}
                        strokeWidth={5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        fill="none"
                    />
                    <Path
                        d="M17 30 L31 30"
                        stroke={colors.accentSecondary}
                        strokeWidth={5}
                        strokeLinecap="round"
                        fill="none"
                    />
                </Svg>
            </Animated.View>
        </View>
    );
}
