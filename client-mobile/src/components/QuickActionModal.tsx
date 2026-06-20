import { createThemedStyles } from "../styling/theme";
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
import { colors, fonts, radii, spacing, type } from "../styling/theme";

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
    onOpenBarcodeScan: () => void;
    onOpenMealScan: () => void;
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
    onOpenBarcodeScan,
    onOpenMealScan,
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
            color: colors.accent,
            glow: colors.accentSoft,
            action: onOpenDiary,
        },
        {
            title: "Barcode Scan",
            subtitle: "Scan Your Groceries",
            icon: "qrcode-scan",
            color: colors.accent,
            glow: colors.accentSoft,
            action: onOpenBarcodeScan,
        },
        {
            title: "Voice Log",
            subtitle: "Share a quick progress note",
            icon: "microphone-outline",
            color: colors.accent,
            glow: colors.accentSoft,
            action: onOpenPosts,
        },
        {
            title: "Meal Scan",
            subtitle: "Snap a photo for AI macros",
            icon: "camera-outline",
            color: colors.accent,
            glow: colors.accentSoft,
            action: onOpenMealScan,
        },
    ];

    const trackerActions: TrackerAction[] = [
        {
            title: "Water",
            subtitle: "Hydration",
            value: "1.2 / 2.5 L",
            icon: "water",
            color: colors.accent,
            dots: 8,
            activeDots: 4,
            action: onOpenHydration,
        },
        {
            title: "Steps",
            subtitle: "Track movement",
            value: "840 / 2,000",
            icon: "footsteps",
            color: colors.accent,
            action: onOpenSteps,
        },
        {
            title: "Exercise",
            subtitle: "Start your workout",
            value: "Burn Some Calories",
            icon: "flame",
            color: colors.accent,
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

                                    <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
                                </View>
                            </TouchableOpacity>
                        ))}
                    </View>

                </Animated.View>
            </Animated.View>
        </Modal>
    );
}

const styles = createThemedStyles((colors) => ({
    modalRoot: {
        flex: 1,
        justifyContent: "flex-end",
        paddingHorizontal: spacing.md,
        paddingBottom: 100,
        backgroundColor: colors.overlay,
    },

    sheet: {
        width: "100%",
        padding: spacing.md,
        borderRadius: radii.large,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        gap: spacing.sm,
    },

    actionGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: spacing.sm,
    },

    primaryCard: {
        width: "48.3%",
        minHeight: 100,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.elevated,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.md,
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
    },

    primaryIcon: {
        width: 46,
        height: 46,
        borderRadius: 23,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: colors.border,
    },

    primaryCopy: {
        width: "100%",
        minWidth: 0,
        alignItems: "center",
        justifyContent: "center",
    },

    primaryTitle: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 14,
        lineHeight: 18,
        textAlign: "center",
    },

    primarySubtitle: {
        marginTop: 2,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 11,
        lineHeight: 14,
        textAlign: "center",
    },

    trackerCard: {
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.elevated,
        overflow: "hidden",
    },

    trackerRow: {
        minHeight: 64,
        paddingHorizontal: spacing.lg,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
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
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 14,
        fontWeight: "800",
    },

    trackerSubtitle: {
        marginTop: 1,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 11,
    },

    trackerRight: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
    },

    trackerValue: {
        fontSize: 12,
        fontFamily: fonts.bodyStrong,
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
        borderColor: colors.accentBorder,
        backgroundColor: colors.accentSoft,
    },
}));
