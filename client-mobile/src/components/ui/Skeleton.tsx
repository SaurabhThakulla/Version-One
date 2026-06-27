import { ReactNode, useEffect, useRef } from "react";
import {
    Animated,
    StyleProp,
    StyleSheet,
    View,
    ViewStyle,
} from "react-native";

import { createThemedStyles } from "../../styling/theme";

type SkeletonPulseProps = {
    children: ReactNode;
    style?: StyleProp<ViewStyle>;
};

type SkeletonBlockProps = {
    style?: StyleProp<ViewStyle>;
    radius?: number;
};

export function SkeletonPulse({ children, style }: SkeletonPulseProps) {
    const opacity = useRef(new Animated.Value(0.54)).current;

    useEffect(() => {
        const animation = Animated.loop(
            Animated.sequence([
                Animated.timing(opacity, {
                    toValue: 1,
                    duration: 720,
                    useNativeDriver: true,
                }),
                Animated.timing(opacity, {
                    toValue: 0.54,
                    duration: 720,
                    useNativeDriver: true,
                }),
            ])
        );

        animation.start();
        return () => animation.stop();
    }, [opacity]);

    return (
        <Animated.View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            pointerEvents="none"
            style={[style, { opacity }]}
        >
            {children}
        </Animated.View>
    );
}

export function SkeletonBlock({ style, radius = 8 }: SkeletonBlockProps) {
    return <View style={[styles.block, { borderRadius: radius }, style]} />;
}

const styles = createThemedStyles((colors) => ({
    block: {
        backgroundColor: colors.borderSoft,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
    },
}));
