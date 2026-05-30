import React, { useEffect, useRef, useState } from "react";
import {
    Animated,
    Easing,
    Modal,
    Pressable,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import {
    Ionicons,
    MaterialCommunityIcons,
} from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type MaterialIconName = React.ComponentProps<typeof MaterialCommunityIcons>["name"];
type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

type QuickActionModalProps = {
    visible: boolean;
    onClose: () => void;
    onOpenDiary: () => void;
    onOpenTasks: () => void;
    onOpenWorkout: () => void;
    onOpenPosts: () => void;
    onOpenHome: () => void;
    onOpenSteps: () => void;
    onOpenHydration: () => void;
};

type PrimaryAction = {
    title: string;
    subtitle: string;
    icon: MaterialIconName;
    color: string;
    glow: string;
    action: () => void;
};

type TrackerAction = {
    title: string;
    subtitle: string;
    value: string;
    icon: IoniconName;
    color: string;
    dots?: number;
    activeDots?: number;
    action: () => void;
};

export default function QuickActionModal({
    visible,
    onClose,
    onOpenDiary,
    onOpenTasks,
    onOpenWorkout,
    onOpenPosts,
    onOpenHome,
    onOpenSteps,
    onOpenHydration,
}: QuickActionModalProps) {
    const insets = useSafeAreaInsets();
    const [isClosing, setIsClosing] = useState(false);
    const backdropOpacity = useRef(new Animated.Value(0)).current;
    const sheetTranslateY = useRef(new Animated.Value(280)).current;

    useEffect(() => {
        if (!visible) {
            setIsClosing(false);
            return;
        }

        setIsClosing(false);
        backdropOpacity.setValue(0);
        sheetTranslateY.setValue(280);

        Animated.parallel([
            Animated.timing(backdropOpacity, {
                toValue: 1,
                duration: 190,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }),
            Animated.timing(sheetTranslateY, {
                toValue: 0,
                duration: 260,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }),
        ]).start();
    }, [backdropOpacity, sheetTranslateY, visible]);

    const closeSheet = (afterClose?: () => void) => {
        if (isClosing) return;

        setIsClosing(true);

        Animated.parallel([
            Animated.timing(backdropOpacity, {
                toValue: 0,
                duration: 170,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: true,
            }),
            Animated.timing(sheetTranslateY, {
                toValue: 280,
                duration: 220,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: true,
            }),
        ]).start(() => {
            onClose();
            afterClose?.();
        });
    };

    const runAction = (action: () => void) => {
        closeSheet(action);
    };

    const primaryActions: PrimaryAction[] = [
        {
            title: "Log Food",
            subtitle: "Open your diary and add meals",
            icon: "silverware-fork-knife",
            color: "#C8FF63",
            glow: "rgba(200,255,99,0.13)",
            action: onOpenDiary,
        },
        {
            title: "Barcode Scan",
            subtitle: "Scan Your Groceries",
            icon: "qrcode-scan",
            color: "#FF4F9A",
            glow: "rgba(255,79,154,0.13)",
            action: onOpenTasks,
        },
        {
            title: "Voice Log",
            subtitle: "Share a quick progress note",
            icon: "microphone-outline",
            color: "#B36BFF",
            glow: "rgba(179,107,255,0.14)",
            action: onOpenPosts,
        },
        {
            title: "Meal Scan",
            subtitle: "Open nutrition tracking",
            icon: "camera-outline",
            color: "#2DE8E0",
            glow: "rgba(45,232,224,0.13)",
            action: onOpenDiary,
        },
    ];

    const trackerActions: TrackerAction[] = [
        {
            title: "Water",
            subtitle: "Hydration",
            value: "1.2 / 2.5 L",
            icon: "water",
            color: "#4AA7FF",
            dots: 8,
            activeDots: 4,
            action: onOpenHydration,
        },
        {
            title: "Steps",
            subtitle: "Track movement",
            value: "840 / 2,000",
            icon: "footsteps",
            color: "#25D5A5",
            action: onOpenSteps,
        },
        {
            title: "Exercise",
            subtitle: "Start your workout",
            value: "Burn Some Calories",
            icon: "flame",
            color: "#FF7A32",
            action: onOpenWorkout,
        },
    ];

    return (
        <Modal
            visible={visible}
            transparent
            animationType="none"
            onRequestClose={() => closeSheet()}
        >
            <Animated.View
                style={[
                    styles.modalRoot,
                    { paddingBottom: Math.max(insets.bottom + 88, 104) },
                    { opacity: backdropOpacity },
                ]}
            >
                <Pressable style={StyleSheet.absoluteFill} onPress={() => closeSheet()} />

                <Animated.View
                    style={[
                        styles.sheet,
                        { transform: [{ translateY: sheetTranslateY }] },
                    ]}
                >
                    <View style={styles.actionGrid}>
                        {primaryActions.map((item) => (
                            <TouchableOpacity
                                key={item.title}
                                activeOpacity={0.86}
                                style={styles.primaryCard}
                                onPress={() => runAction(item.action)}
                            >
                                <View style={[styles.primaryIcon, { backgroundColor: item.glow }]}>
                                    <MaterialCommunityIcons name={item.icon} size={22} color={item.color} />
                                </View>

                                <View style={styles.primaryCopy}>
                                    <Text style={styles.primaryTitle}>{item.title}</Text>
                                    <Text style={styles.primarySubtitle}>{item.subtitle}</Text>
                                </View>
                            </TouchableOpacity>
                        ))}
                    </View>

                    <View style={styles.trackerCard}>
                        {trackerActions.map((item, index) => (
                            <TouchableOpacity
                                key={item.title}
                                activeOpacity={0.86}
                                style={[
                                    styles.trackerRow,
                                    index === trackerActions.length - 1 && styles.lastTrackerRow,
                                ]}
                                onPress={() => runAction(item.action)}
                            >
                                <View style={styles.trackerLeft}>
                                    <Ionicons name={item.icon} size={19} color={item.color} />
                                    <View>
                                        <Text style={styles.trackerTitle}>{item.title}</Text>
                                        <Text style={styles.trackerSubtitle}>{item.subtitle}</Text>
                                    </View>
                                </View>

                                <View style={styles.trackerRight}>
                                    {item.dots ? (
                                        <View style={styles.dotRow}>
                                            {Array.from({ length: item.dots }).map((_, dotIndex) => (
                                                <View
                                                    key={`${item.title}-${dotIndex}`}
                                                    style={[
                                                        styles.dot,
                                                        dotIndex < (item.activeDots ?? 0) && {
                                                            backgroundColor: item.color,
                                                            borderColor: item.color,
                                                        },
                                                    ]}
                                                />
                                            ))}
                                        </View>
                                    ) : (
                                        <Text style={[styles.trackerValue, { color: item.color }]}>
                                            {item.value}
                                        </Text>
                                    )}

                                    <Ionicons name="chevron-forward" size={18} color="#8A96AD" />
                                </View>
                            </TouchableOpacity>
                        ))}
                    </View>

                </Animated.View>
            </Animated.View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    modalRoot: {
        flex: 1,
        justifyContent: "flex-end",
        paddingHorizontal: 10,
        paddingBottom: 100,
        backgroundColor: "rgba(2, 6, 14, 0.58)",
    },

    sheet: {
        width: "100%",
        padding: 10,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: "rgba(96, 117, 152, 0.22)",
        backgroundColor: "#000000",
        gap: 8,
    },

    actionGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
    },

    primaryCard: {
        width: "48.3%",
        minHeight: 100,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: "rgba(96, 117, 152, 0.24)",
        backgroundColor: "#0D1524",
        paddingHorizontal: 12,
        paddingVertical: 12,
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
    },

    primaryIcon: {
        width: 46,
        height: 46,
        borderRadius: 23,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: "rgba(255,255,255,0.05)",
    },

    primaryCopy: {
        width: "100%",
        minWidth: 0,
        alignItems: "center",
        justifyContent: "center",
    },

    primaryTitle: {
        color: "#F5F7FF",
        fontSize: 14,
        lineHeight: 18,
        fontWeight: "800",
        textAlign: "center",
    },

    primarySubtitle: {
        marginTop: 2,
        color: "#8F9DB5",
        fontSize: 11,
        lineHeight: 14,
        textAlign: "center",
    },

    trackerCard: {
        borderRadius: 14,
        borderWidth: 1,
        borderColor: "rgba(96, 117, 152, 0.24)",
        backgroundColor: "#0D1524",
        overflow: "hidden",
    },

    trackerRow: {
        minHeight: 56,
        paddingHorizontal: 14,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        borderBottomWidth: 1,
        borderBottomColor: "rgba(96, 117, 152, 0.14)",
    },

    lastTrackerRow: {
        borderBottomWidth: 0,
    },

    trackerLeft: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        flex: 1,
    },

    trackerTitle: {
        color: "#F5F7FF",
        fontSize: 14,
        fontWeight: "800",
    },

    trackerSubtitle: {
        marginTop: 1,
        color: "#8F9DB5",
        fontSize: 11,
    },

    trackerRight: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
    },

    trackerValue: {
        fontSize: 12,
        fontWeight: "800",
    },

    dotRow: {
        flexDirection: "row",
        gap: 6,
    },

    dot: {
        width: 10,
        height: 10,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: "rgba(142, 155, 185, 0.36)",
        backgroundColor: "rgba(142, 155, 185, 0.08)",
    },
});
