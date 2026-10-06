import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import * as ExpoSplashScreen from "expo-splash-screen";

export default function SplashScreen() {
    const logo = require("../../assets/splash-icon.png");

    // Single, slow zoom that gently breathes in and out — seamless takeover from native splash
    const scaleAnim = useRef(new Animated.Value(1)).current;

    useEffect(function () {
        // Native splash is held until this React view mounts. Dismiss it now
        // so the transition to the animated logo is instantaneous with zero flicker.
        ExpoSplashScreen.hideAsync().catch(() => {});

        const animation = Animated.loop(
            Animated.sequence([
                Animated.timing(scaleAnim, {
                    toValue: 1.14,
                    duration: 2800,
                    easing: Easing.inOut(Easing.ease),
                    useNativeDriver: true,
                }),
                Animated.timing(scaleAnim, {
                    toValue: 1,
                    duration: 2800,
                    easing: Easing.inOut(Easing.ease),
                    useNativeDriver: true,
                }),
            ])
        );

        animation.start();

        return () => {
            animation.stop();
        };
    }, [scaleAnim]);

    return (
        <View style={styles.root}>
            <Animated.Image
                source={logo}
                resizeMode="contain"
                style={[styles.logo, { transform: [{ scale: scaleAnim }] }]}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#050B17",
    },
    // Matches the Android 12+ / iOS native splash icon dimensions (~160-180dp)
    // so there is no jarring jump between the OS splash and the React animated splash.
    logo: {
        width: 175,
        height: 175,
        maxWidth: "46%",
        maxHeight: "46%",
    },
});

