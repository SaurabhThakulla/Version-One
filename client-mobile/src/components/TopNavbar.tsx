import { createThemedStyles } from "../styling/theme";
import React, { useEffect, useRef } from "react";
import {
    Animated,
    Easing,
    View,
    Text,
    TouchableOpacity,
    Image,
    StyleSheet,
    StyleProp,
    ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useNavigation } from "@react-navigation/native";
import { useAuthStore } from "../store/authStore";
import { RootStackParamList } from "../types/types";
import { colors, fonts, radii, spacing } from "../styling/theme";

const logo = require("../../assets/logo.png");

type TopNavbarProps = {
    containerStyle?: StyleProp<ViewStyle>;
};

export default function TopNavbar({ containerStyle }: TopNavbarProps) {
    const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
    const user = useAuthStore((state) => state.user);
    const rewardPromptProgress = useRef(new Animated.Value(0)).current;

    const fullName = user?.username || "User";
    const firstName = fullName.split(" ")[0];

    useEffect(() => {
        const animation = Animated.loop(
            Animated.sequence([
                Animated.delay(10_000),
                Animated.timing(rewardPromptProgress, {
                    toValue: 1,
                    duration: 600,
                    easing: Easing.inOut(Easing.cubic),
                    useNativeDriver: true,
                }),
                Animated.delay(10_000),
                Animated.timing(rewardPromptProgress, {
                    toValue: 0,
                    duration: 600,
                    easing: Easing.inOut(Easing.cubic),
                    useNativeDriver: true,
                }),
            ])
        );

        animation.start();

        return () => {
            animation.stop();
            rewardPromptProgress.stopAnimation();
        };
    }, [rewardPromptProgress]);

    const rewardsOpacity = rewardPromptProgress.interpolate({
        inputRange: [0, 0.45, 1],
        outputRange: [1, 0, 0],
    });
    const adPromptOpacity = rewardPromptProgress.interpolate({
        inputRange: [0, 0.55, 1],
        outputRange: [0, 0, 1],
    });
    const rewardsTranslateY = rewardPromptProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [0, -8],
    });
    const adPromptTranslateY = rewardPromptProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [8, 0],
    });

    return (
        <View style={[styles.topNavbar, containerStyle]}>
            <View style={styles.header}>
                <View style={styles.brandRow}>
                    <View style={styles.logoFrame}>
                        <Image source={logo} style={styles.logoImage} />
                    </View>

                    <View style={styles.brandCopy}>
                        <Text style={styles.brandName} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} ellipsizeMode="tail">
                            Aurax.Fit
                        </Text>
                        <Text style={styles.headerHeading} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} ellipsizeMode="tail">
                            Welcome {firstName}
                        </Text>
                    </View>
                </View>

                <TouchableOpacity
                    activeOpacity={0.85}
                    style={styles.notificationButton}
                    accessibilityRole="button"
                    accessibilityLabel="Open rewards and watch an ad to earn coins"
                    onPress={() => navigation.navigate("Main", { initialTab: "Shop" })}
                >
                    <Animated.View
                        style={[
                            styles.rewardMessage,
                            {
                                opacity: rewardsOpacity,
                                transform: [{ translateY: rewardsTranslateY }],
                            },
                        ]}
                    >
                        <Ionicons name="gift-outline" size={15} color={colors.accent} />
                        <Text style={styles.shopText}>Rewards</Text>
                    </Animated.View>

                    <Animated.View
                        style={[
                            styles.rewardMessage,
                            {
                                opacity: adPromptOpacity,
                                transform: [{ translateY: adPromptTranslateY }],
                            },
                        ]}
                    >
                        <Ionicons name="play-circle-outline" size={15} color={colors.accent} />
                        <Text style={[styles.shopText, styles.adPromptText]} numberOfLines={2}>
                            Watch ad to{"\n"}earn coins
                        </Text>
                    </Animated.View>
                </TouchableOpacity>
            </View>
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    topNavbar: {
        width: "100%",
        alignSelf: "stretch",
        marginBottom: spacing.md,
    },
    header: {
        width: "100%",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: spacing.md,
    },
    brandRow: {
        flex: 1,
        minWidth: 0,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
    },
    logoFrame: {
        flexShrink: 0,
        minWidth: 42,
        minHeight: 42,
        maxWidth: 50,
        aspectRatio: 1,
        borderRadius: radii.pill,
        overflow: "hidden",
    },
    logoImage: { width: "100%", height: "100%" },
    headerHeading: {
        minWidth: 0,
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 15,
        letterSpacing: 0.2,
    },
    brandCopy: {
        flex: 1,
        minWidth: 0,
    },
    brandName: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        letterSpacing: 0.4,
        marginBottom: 2,
    },
    notificationButton: {
        flexShrink: 0,
        width: 104,
        height: 38,
        borderRadius: radii.button,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        backgroundColor: colors.card,
        overflow: "hidden",
    },
    rewardMessage: {
        ...StyleSheet.absoluteFillObject,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingHorizontal: 7,
    },
    coinStack: {
        width: 36,
        height: 36,
        alignItems: "center",
        justifyContent: "center",
    },
    smallCoin: {
        position: "absolute",
        width: 20,
        height: 20,
        borderRadius: 10,
        backgroundColor: colors.warning,
        borderWidth: 1,
        borderColor: colors.warning,
        transform: [{ translateX: -4 }, { translateY: -4 }],
    },
    smallCoinOverlap: {
        position: "absolute",
        width: 20,
        height: 20,
        borderRadius: 10,
        backgroundColor: colors.warning,
        borderWidth: 1,
        borderColor: colors.warning,
        transform: [{ translateX: 4 }, { translateY: 4 }],
        opacity: 0.95,
    },
    shopText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        textAlign: "center",
        flexShrink: 1,
    },
    adPromptText: {
        fontSize: 9,
        lineHeight: 11,
    },
}));
