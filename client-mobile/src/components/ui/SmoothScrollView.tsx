import React, { ReactNode, useEffect } from "react";
import {
    Platform,
    ScrollViewProps,
    StyleProp,
    ViewStyle,
} from "react-native";
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSpring,
} from "react-native-reanimated";

type SmoothScrollViewProps = ScrollViewProps & {
    children: ReactNode;
    style?: StyleProp<ViewStyle>;
    withEntranceAnimation?: boolean;
};

const DEFAULT_DECELERATION_RATE =
    Platform.OS === "ios"
        ? 0.992
        : 0.985;

export default function SmoothScrollView({
    children,
    style,
    withEntranceAnimation = true,
    showsVerticalScrollIndicator = false,
    scrollEventThrottle = 16,
    decelerationRate = DEFAULT_DECELERATION_RATE,
    keyboardDismissMode = "on-drag",
    overScrollMode,
    bounces,
    alwaysBounceVertical,
    contentInsetAdjustmentBehavior = "automatic",
    refreshControl,
    ...props
}: SmoothScrollViewProps) {
    const hasRefreshControl = Boolean(refreshControl);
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
            style={[animatedStyle, style]}
            showsVerticalScrollIndicator={showsVerticalScrollIndicator}
            scrollEventThrottle={scrollEventThrottle}
            decelerationRate={decelerationRate}
            keyboardDismissMode={keyboardDismissMode}
            overScrollMode={
                overScrollMode ?? (hasRefreshControl ? "always" : "never")
            }
            bounces={bounces ?? hasRefreshControl}
            alwaysBounceVertical={
                alwaysBounceVertical ?? hasRefreshControl
            }
            contentInsetAdjustmentBehavior={contentInsetAdjustmentBehavior}
            refreshControl={refreshControl}
        >
            {children}
        </Animated.ScrollView>
    );
}
