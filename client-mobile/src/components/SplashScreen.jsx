import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";

export default function SplashScreen() {
    const logo = require("../../assets/splash-icon.png");

    // Single, slow zoom that gently breathes in and out — nothing else.
    const scaleAnim = useRef(new Animated.Value(1)).current;

    useEffect(function () {
        Animated.loop(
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
        ).start();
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
    logo: {
        width: "62%",
        height: "62%",
    },
});
