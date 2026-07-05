import React from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { createThemedStyles, fonts, radii } from "../styling/theme";

type ActiveWorkoutBubbleProps = {
    visible: boolean;
    onPress: () => void;
};

export default function ActiveWorkoutBubble({ visible, onPress }: ActiveWorkoutBubbleProps) {
    const insets = useSafeAreaInsets();

    if (!visible) {
        return null;
    }

    return (
        <View
            pointerEvents="box-none"
            style={[
                styles.wrap,
                {
                    bottom: Math.max(insets.bottom, 12) + 78,
                },
            ]}
        >
            <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Continue workout"
                activeOpacity={0.86}
                style={styles.bubble}
                onPress={onPress}
            >
                <View style={styles.iconWrap}>
                    <Ionicons name="barbell-outline" size={18} color="#071525" />
                </View>
                <View style={styles.copy}>
                    <Text style={styles.label} numberOfLines={1} ellipsizeMode="tail">
                        Workout going on
                    </Text>
                    <Text style={styles.title} numberOfLines={1} ellipsizeMode="tail">
                        Continue workout
                    </Text>
                </View>
            </TouchableOpacity>
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    wrap: {
        position: "absolute",
        right: 16,
        zIndex: 90,
        elevation: 14,
    },
    bubble: {
        minHeight: 54,
        maxWidth: 230,
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        backgroundColor: colors.inverseSurface,
        paddingVertical: 8,
        paddingLeft: 9,
        paddingRight: 16,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        shadowColor: "#000",
        shadowOpacity: 0.28,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 10 },
    },
    iconWrap: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: colors.accent,
        alignItems: "center",
        justifyContent: "center",
    },
    copy: {
        minWidth: 0,
        flexShrink: 1,
    },
    label: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        textTransform: "uppercase",
    },
    title: {
        color: colors.inverseText,
        fontFamily: fonts.button,
        fontSize: 14,
        marginTop: 1,
    },
}));
