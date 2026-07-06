import { createThemedStyles } from "../../styling/theme";
import {
    Text,
    TouchableOpacity,
    StyleSheet,
} from "react-native";
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSpring,
} from "react-native-reanimated";
import { colors, fonts, radii } from "../../styling/theme";

type Props = {
    title: string;
    onPress?: () => void;
    disabled?: boolean;
};

export default function CustomButton({
    title,
    onPress,
    disabled = false,
}: Props) {
    const scale = useSharedValue(1);
    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));

    return (
        <Animated.View style={animatedStyle}>
            <TouchableOpacity
                onPress={onPress}
                disabled={disabled}
                onPressIn={() => {
                    scale.value = withSpring(0.97, { damping: 20, stiffness: 400 });
                }}
                onPressOut={() => {
                    scale.value = withSpring(1, { damping: 20, stiffness: 400 });
                }}
                style={[styles.button, disabled && styles.buttonDisabled]}
                activeOpacity={0.88}
            >
                <Text style={styles.text} numberOfLines={1} ellipsizeMode="tail">
                    {title}
                </Text>
            </TouchableOpacity>
        </Animated.View>
    );
}

const styles = createThemedStyles((colors) => ({
    button: {
        minHeight: 52,
        minWidth: 120,
        paddingHorizontal: 18,
        paddingVertical: 12,
        backgroundColor: colors.accent,
        borderRadius: radii.button,

        alignItems: "center",
        justifyContent: "center",
    },

    buttonDisabled: {
        opacity: 0.55,
    },

    text: {
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 15,
        textAlign: "center",
    },
}));
