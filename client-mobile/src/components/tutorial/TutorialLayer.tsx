import { Ionicons } from "@expo/vector-icons";
import { useIsFocused } from "@react-navigation/native";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { tutorialTargetRegistry } from "./TutorialTarget";
import { getTutorial, type TutorialTargetId } from "./tutorials";
import { getCurrentStep, useTutorialStore } from "../../store/tutorialStore";
import { colors, createThemedStyles, fonts, radii, spacing } from "../../styling/theme";
import { useThemeStore } from "../../store/themeStore";

type Rect = { x: number; y: number; width: number; height: number };

type TutorialLayerProps = {
    /** The targets rendered on this screen. The layer ignores every other step. */
    targets: TutorialTargetId[];
};

const HOLE_PADDING = 6;
const MEASURE_INTERVAL_MS = 250;

/**
 * The spotlight for one screen. Placed as the screen's last child, it dims
 * everything except the current step's real control, which stays tappable
 * through the gap. One per screen rather than one for the app, so it sits
 * above that screen's content whatever the navigator does with modals.
 */
export default function TutorialLayer({ targets }: TutorialLayerProps) {
    useThemeStore((state) => state.scheme);
    const isFocused = useIsFocused();
    const activeId = useTutorialStore((state) => state.activeId);
    const stepIndex = useTutorialStore((state) => state.stepIndex);
    const next = useTutorialStore((state) => state.next);
    const back = useTutorialStore((state) => state.back);
    const skip = useTutorialStore((state) => state.skip);

    const step = getCurrentStep({ activeId, stepIndex });
    const tutorial = getTutorial(activeId);
    const isOurs = Boolean(step && isFocused && targets.includes(step.target));

    const layerRef = useRef<View>(null);
    const [layerSize, setLayerSize] = useState({ width: 0, height: 0 });
    const [rect, setRect] = useState<Rect | null>(null);

    // Re-measured on a timer rather than once: the target moves when the user
    // scrolls, the keyboard opens or a list finishes loading.
    useEffect(() => {
        if (!isOurs || !step) {
            setRect(null);
            return;
        }

        let cancelled = false;
        const measure = () => {
            const target = tutorialTargetRegistry.get(step.target);
            const layer = layerRef.current;
            if (!target || !layer) {
                if (!cancelled) setRect(null);
                return;
            }
            layer.measureInWindow((lx, ly) => {
                target.measureInWindow((x, y, width, height) => {
                    if (cancelled) return;
                    const nextRect = width > 0 && height > 0
                        ? { x: x - lx, y: y - ly, width, height }
                        : null;
                    setRect((current) =>
                        current &&
                        nextRect &&
                        Math.abs(current.x - nextRect.x) < 1 &&
                        Math.abs(current.y - nextRect.y) < 1 &&
                        Math.abs(current.width - nextRect.width) < 1 &&
                        Math.abs(current.height - nextRect.height) < 1
                            ? current
                            : nextRect
                    );
                });
            });
        };

        measure();
        const timer = setInterval(measure, MEASURE_INTERVAL_MS);
        return () => {
            cancelled = true;
            clearInterval(timer);
        };
    }, [isOurs, step]);

    const pulse = useRef(new Animated.Value(0)).current;
    useEffect(() => {
        if (!isOurs) return;
        const loop = Animated.loop(
            Animated.sequence([
                Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.out(Easing.quad), useNativeDriver: true }),
                Animated.timing(pulse, { toValue: 0, duration: 700, easing: Easing.in(Easing.quad), useNativeDriver: true }),
            ])
        );
        loop.start();
        return () => loop.stop();
    }, [isOurs, pulse]);

    if (!isOurs || !step || !tutorial) {
        return null;
    }

    const { width: W, height: H } = layerSize;
    const hole = rect
        ? {
            x: rect.x - HOLE_PADDING,
            y: rect.y - HOLE_PADDING,
            width: rect.width + HOLE_PADDING * 2,
            height: rect.height + HOLE_PADDING * 2,
        }
        : null;
    // Off screen (scrolled away) counts as not found: nothing to spotlight,
    // and the user needs to be able to scroll to it.
    const isVisible = Boolean(
        hole && H > 0 && hole.y + hole.height > 0 && hole.y < H
    );
    const bubbleBelow = hole ? hole.y + hole.height / 2 < H / 2 : false;
    const isLast = stepIndex >= tutorial.steps.length - 1;

    const bubble = (
        <View
            style={[
                styles.bubble,
                isVisible && hole
                    ? bubbleBelow
                        ? { top: hole.y + hole.height + 12 }
                        : { bottom: H - hole.y + 12 }
                    : { bottom: spacing.xl },
            ]}
        >
            <View style={styles.bubbleHeader}>
                <Text style={styles.bubbleEyebrow}>
                    {tutorial.title} · {stepIndex + 1}/{tutorial.steps.length}
                </Text>
                <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Skip tutorial"
                    hitSlop={10}
                    onPress={skip}
                >
                    <Text style={styles.skipText}>Skip</Text>
                </TouchableOpacity>
            </View>
            <Text style={styles.bubbleTitle}>{step.title}</Text>
            <Text style={styles.bubbleBody}>{step.body}</Text>

            {!isVisible ? (
                <View style={styles.hintRow}>
                    <Ionicons name="swap-vertical-outline" size={14} color={colors.accent} />
                    <Text style={styles.hintText}>Scroll to find it</Text>
                </View>
            ) : step.advance === "tap" ? (
                <View style={styles.hintRow}>
                    <Ionicons name="hand-left-outline" size={14} color={colors.accent} />
                    <Text style={styles.hintText}>Tap the highlighted button</Text>
                </View>
            ) : null}

            <View style={styles.bubbleActions}>
                {stepIndex > 0 ? (
                    <TouchableOpacity
                        accessibilityRole="button"
                        activeOpacity={0.86}
                        style={styles.backButton}
                        onPress={back}
                    >
                        <Text style={styles.backButtonText}>Back</Text>
                    </TouchableOpacity>
                ) : null}
                {step.advance === "next" ? (
                    <TouchableOpacity
                        accessibilityRole="button"
                        activeOpacity={0.86}
                        style={styles.nextButton}
                        onPress={next}
                    >
                        <Text style={styles.nextButtonText}>{isLast ? "Got it" : "Next"}</Text>
                    </TouchableOpacity>
                ) : null}
            </View>
        </View>
    );

    return (
        <View
            ref={layerRef}
            collapsable={false}
            // box-none: the layer itself never takes a touch. Only the dim
            // panels do, which leaves the gap over the target tappable.
            pointerEvents="box-none"
            style={StyleSheet.absoluteFill}
            onLayout={(event) => {
                const { width, height } = event.nativeEvent.layout;
                setLayerSize({ width, height });
            }}
        >
            {isVisible && hole ? (
                <>
                    <View style={[styles.dim, { left: 0, top: 0, width: W, height: Math.max(0, hole.y) }]} />
                    <View style={[styles.dim, { left: 0, top: hole.y + hole.height, width: W, height: Math.max(0, H - hole.y - hole.height) }]} />
                    <View style={[styles.dim, { left: 0, top: hole.y, width: Math.max(0, hole.x), height: hole.height }]} />
                    <View style={[styles.dim, { left: hole.x + hole.width, top: hole.y, width: Math.max(0, W - hole.x - hole.width), height: hole.height }]} />
                    <Animated.View
                        pointerEvents="none"
                        style={[
                            styles.ring,
                            {
                                left: hole.x,
                                top: hole.y,
                                width: hole.width,
                                height: hole.height,
                                opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.45] }),
                            },
                        ]}
                    />
                </>
            ) : null}
            {bubble}
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    dim: {
        position: "absolute",
        backgroundColor: "rgba(0, 0, 0, 0.62)",
    },
    ring: {
        position: "absolute",
        borderRadius: radii.card,
        borderWidth: 2.5,
        borderColor: colors.accent,
    },
    bubble: {
        position: "absolute",
        left: spacing.lg,
        right: spacing.lg,
        padding: spacing.lg,
        borderRadius: radii.large,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        shadowColor: "#000",
        shadowOpacity: 0.3,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 8 },
        elevation: 12,
    },
    bubbleHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    bubbleEyebrow: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        letterSpacing: 0.6,
        textTransform: "uppercase",
    },
    skipText: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
    },
    bubbleTitle: {
        marginTop: spacing.sm,
        color: colors.text,
        fontFamily: fonts.display,
        fontSize: 17,
        lineHeight: 22,
    },
    bubbleBody: {
        marginTop: 4,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 13,
        lineHeight: 19,
    },
    hintRow: {
        marginTop: spacing.sm,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
    },
    hintText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
    },
    bubbleActions: {
        flexDirection: "row",
        justifyContent: "flex-end",
        gap: spacing.sm,
        marginTop: spacing.md,
    },
    backButton: {
        minHeight: 40,
        paddingHorizontal: spacing.lg,
        borderRadius: radii.button,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },
    backButtonText: {
        color: colors.text,
        fontFamily: fonts.button,
        fontSize: 14,
    },
    nextButton: {
        minHeight: 40,
        paddingHorizontal: spacing.xl,
        borderRadius: radii.button,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accent,
    },
    nextButtonText: {
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 14,
    },
}));
