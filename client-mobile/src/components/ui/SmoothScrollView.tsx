import React, { ReactNode, useEffect } from "react";
import {
    Platform,
    ScrollViewProps,
    StyleProp,
    ViewStyle,
} from "react-native";
import Animated, {
    type AnimatedScrollViewProps,
    useAnimatedStyle,
    useSharedValue,
    withSpring,
} from "react-native-reanimated";

type SmoothScrollViewProps = ScrollViewProps & {
    children: ReactNode;
    style?: StyleProp<ViewStyle>;
    withEntranceAnimation?: boolean;
    /**
     * Handle on the underlying ScrollView, for callers that need to drive it -
     * e.g. scrolling an input clear of the keyboard.
     */
    scrollRef?: AnimatedScrollViewProps["ref"];
};

const DEFAULT_DECELERATION_RATE =
    Platform.OS === "ios"
        ? 0.992
        : 0.985;

export default function SmoothScrollView({
    children,
    style,
    scrollRef,
    withEntranceAnimation = true,
    showsVerticalScrollIndicator = false,
    scrollEventThrottle = 16,
    decelerationRate = DEFAULT_DECELERATION_RATE,
    keyboardDismissMode = "on-drag",
    overScrollMode = "never",
    bounces = false,
    alwaysBounceVertical = false,
    contentInsetAdjustmentBehavior = "automatic",
    ...props
}: SmoothScrollViewProps) {
    const entranceProgress = useSharedValue(withEntranceAnimation ? 0 : 1);

    useEffect(() => {
        if (!withEntranceAnimation) {
            return;
        }

        entranceProgress.value = withSpring(1, {
            damping: 18,
            mass: 0.9,
            stiffness: 150,
        });
    }, [entranceProgress, withEntranceAnimation]);

    const animatedStyle = useAnimatedStyle(() => ({
        opacity: entranceProgress.value,
        transform: [
            {
                translateY: 14 * (1 - entranceProgress.value),
            },
        ],
    }));

    return (
        <Animated.ScrollView
            {...props}
            ref={scrollRef}
            style={[animatedStyle, style]}
            showsVerticalScrollIndicator={showsVerticalScrollIndicator}
            scrollEventThrottle={scrollEventThrottle}
            decelerationRate={decelerationRate}
            keyboardDismissMode={keyboardDismissMode}
            overScrollMode={overScrollMode}
            bounces={bounces}
            alwaysBounceVertical={alwaysBounceVertical}
            contentInsetAdjustmentBehavior={contentInsetAdjustmentBehavior}
        >
            {children}
        </Animated.ScrollView>
    );
}
