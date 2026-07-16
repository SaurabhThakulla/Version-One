import { createThemedStyles } from "../styling/theme";
import React, { useEffect, useRef, useState } from "react";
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
    const [showAdPrompt, setShowAdPrompt] = useState(false);
    const rewardLabelOpacity = useRef(new Animated.Value(1)).current;
    const rewardLabelTranslateY = useRef(new Animated.Value(0)).current;

    const fullName = user?.username || "User";
    const firstName = fullName.split(" ")[0];

    useEffect(() => {
        const rotateRewardLabel = () => {
            Animated.parallel([
                Animated.timing(rewardLabelOpacity, {
                    toValue: 0,
                    duration: 180,
                    easing: Easing.out(Easing.quad),
                    useNativeDriver: true,
                }),
                Animated.timing(rewardLabelTranslateY, {
                    toValue: -4,
                    duration: 180,
                    easing: Easing.out(Easing.quad),
                    useNativeDriver: true,
                }),
            ]).start(({ finished }) => {
                if (!finished) return;

                setShowAdPrompt((current) => !current);
                rewardLabelTranslateY.setValue(4);

                Animated.parallel([
                    Animated.timing(rewardLabelOpacity, {
                        toValue: 1,
                        duration: 220,
                        easing: Easing.out(Easing.quad),
                        useNativeDriver: true,
                    }),
                    Animated.timing(rewardLabelTranslateY, {
                        toValue: 0,
                        duration: 220,
                        easing: Easing.out(Easing.quad),
                        useNativeDriver: true,
                    }),
                ]).start();
            });
        };

        const interval = setInterval(rotateRewardLabel, 10_000);

        return () => {
            clearInterval(interval);
            rewardLabelOpacity.stopAnimation();
            rewardLabelTranslateY.stopAnimation();
        };
    }, [rewardLabelOpacity, rewardLabelTranslateY]);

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
                    accessibilityLabel={showAdPrompt ? "Watch an ad to earn coins" : "Open rewards"}
                    onPress={() => navigation.navigate("Main", { initialTab: "Shop" })}
                >
                    <Ionicons
                        name={showAdPrompt ? "play-circle-outline" : "gift-outline"}
                        size={18}
                        color={colors.accent}
                    />
                    <Animated.Text
                        style={[
                            styles.shopText,
                            {
                                opacity: rewardLabelOpacity,
                                transform: [{ translateY: rewardLabelTranslateY }],
                            },
                        ]}
                        numberOfLines={2}
                        adjustsFontSizeToFit
                        minimumFontScale={0.72}
                    >
                        {showAdPrompt ? "Watch ad to earn coins" : "Rewards"}
                    </Animated.Text>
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
        maxWidth: "48%",
        minHeight: 42,
        borderRadius: radii.button,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        backgroundColor: colors.card,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 10,
        paddingVertical: 8,
        flexDirection: "row",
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
        minWidth: 0,
        color: colors.accent,
        marginLeft: spacing.sm,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        lineHeight: 14,
        textAlign: "center",
        flexShrink: 1,
    },
}));
