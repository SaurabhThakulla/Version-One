import { createThemedStyles } from "../styling/theme";
import React, { useEffect, useRef } from "react";
import {
    ImageBackground,
    StyleSheet,
    View,
    Animated,
    Easing,
} from "react-native";
import { colors } from "../styling/theme";

export default function SplashScreen() {
    const logo = require("../../assets/splash-icon.png");

    const rotateAnim = useRef(new Animated.Value(0)).current;
    const scaleAnim = useRef(new Animated.Value(0.92)).current;
    const fadeAnim = useRef(new Animated.Value(0.7)).current;

    useEffect(function () {
        Animated.loop(
            Animated.sequence([
                Animated.timing(rotateAnim, {
                    toValue: 1.2,
                    duration: 4000,
                    easing: Easing.inOut(Easing.ease),
                    useNativeDriver: true,
                }),
                Animated.timing(rotateAnim, {
                    toValue: -1,
                    duration: 2500,
                    easing: Easing.inOut(Easing.ease),
                    useNativeDriver: true,
                }),
            ])
        ).start();

        Animated.loop(
            Animated.sequence([
                Animated.timing(scaleAnim, {
                    toValue: 1.2,
                    duration: 4000,
                    easing: Easing.inOut(Easing.ease),
                    useNativeDriver: true,
                }),
            ])
        ).start();

        Animated.loop(
            Animated.sequence([
                Animated.timing(fadeAnim, {
                    toValue: 1,
                    duration: 1500,
                    useNativeDriver: true,
                }),
                Animated.timing(fadeAnim, {
                    toValue: 1,
                    duration: 1500,
                    useNativeDriver: true,
                }),
            ])
        ).start();
    }, []);
    return (
        <View style={styles.root}>
            <Animated.View
                style={{
                    flex: 1,
                    width: "100%",
                    opacity: fadeAnim,
                    transform: [
                        { scale: scaleAnim },
                    ],
                }}
            >
                <ImageBackground
                    source={logo}
                    resizeMode="cover"
                    style={styles.image}
                />
            </Animated.View>
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    root: {
        flex: 1,
        alignItems: "center",
        justifyContent:"center",
        backgroundColor: colors.background,
    },

    image: {
        flex: 1,
        width: "100%",
        height: "90%",
    },
}));
