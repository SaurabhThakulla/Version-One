import React, { useEffect, useRef } from "react";
import {
    ImageBackground,
    StyleSheet,
    View,
    Animated,
    Easing,
} from "react-native";

export default function SplashScreen() {
    const logo = require("../../assets/splash-icon.png");

    const rotateAnim = useRef(new Animated.Value(0)).current;
    const scaleAnim = useRef(new Animated.Value(0.92)).current;
    const fadeAnim = useRef(new Animated.Value(0.7)).current;

    useEffect(function () {
        Animated.loop(
            Animated.sequence([
                Animated.timing(rotateAnim, {
                    toValue: 1,
                    duration: 2500,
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
                    toValue: 1,
                    duration: 1800,
                    easing: Easing.inOut(Easing.ease),
                    useNativeDriver: true,
                }),
                Animated.timing(scaleAnim, {
                    toValue: 0.92,
                    duration: 1800,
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
                    toValue: 0.7,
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

const styles = StyleSheet.create({
    root: {
        flex: 1,
        alignItems: "center",
        justifyContent:"center",
        backgroundColor: "#020617",
    },

    image: {
        flex: 1,
        width: "100%",
        height: "90%",
    },
});