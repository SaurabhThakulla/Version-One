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
};

export default function CustomButton({
    title,
    onPress,
}: Props) {
    const scale = useSharedValue(1);
    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));

    return (
        <Animated.View style={animatedStyle}>
            <TouchableOpacity
                onPress={onPress}
                onPressIn={() => {
                    scale.value = withSpring(0.97, { damping: 20, stiffness: 400 });
                }}
                onPressOut={() => {
                    scale.value = withSpring(1, { damping: 20, stiffness: 400 });
                }}
                style={styles.button}
                activeOpacity={0.88}
            >
                <Text style={styles.text}>
                    {title}
                </Text>
            </TouchableOpacity>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    button: {
        height: 52,
        minWidth: 120,
        backgroundColor: colors.accent,
        borderRadius: radii.button,

        alignItems: "center",
        justifyContent: "center",
    },

    text: {
        color: colors.background,
        fontFamily: fonts.button,
        fontSize: 15,
    },
});
