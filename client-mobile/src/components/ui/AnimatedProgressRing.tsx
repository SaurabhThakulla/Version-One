import React, { useEffect } from "react";
import Svg, { Circle } from "react-native-svg";
import Animated, {
    Easing,
    useAnimatedProps,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";

import { colors } from "../../styling/theme";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type AnimatedProgressRingProps = {
    progress: number;
    size: number;
    strokeWidth?: number;
    progressColor?: string;
    trackColor?: string;
    duration?: number;
};

export default function AnimatedProgressRing({
    progress,
    size,
    strokeWidth = 3,
    progressColor = colors.accent,
    trackColor = colors.border,
    duration = 800,
}: AnimatedProgressRingProps) {
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const reveal = useSharedValue(0);

    useEffect(() => {
        reveal.value = 0;
        reveal.value = withTiming(Math.max(0, Math.min(progress, 100)) / 100, {
            duration,
            easing: Easing.out(Easing.cubic),
        });
    }, [duration, progress, reveal]);

    const animatedProps = useAnimatedProps(() => ({
        strokeDashoffset: circumference * (1 - reveal.value),
    }));

    return (
        <Svg width={size} height={size}>
            <Circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                stroke={trackColor}
                strokeWidth={strokeWidth}
                fill="none"
            />
            <AnimatedCircle
                animatedProps={animatedProps}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                stroke={progressColor}
                strokeWidth={strokeWidth}
                fill="none"
                strokeLinecap="round"
                strokeDasharray={`${circumference} ${circumference}`}
                rotation="-90"
                origin={`${size / 2}, ${size / 2}`}
            />
        </Svg>
    );
}
