import { Ionicons } from "@expo/vector-icons";
import { useIsFocused } from "@react-navigation/native";
import React, { useEffect, useRef, useState } from "react";
import { Animated, BackHandler, Easing, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { tutorialTargetRegistry } from "./TutorialTarget";
import { getTutorial, type TutorialTargetId } from "./tutorials";
import { canGoBack, getCurrentStep, useTutorialStore } from "../../store/tutorialStore";
import { colors, createThemedStyles, fonts, radii, spacing } from "../../styling/theme";
import { useThemeStore } from "../../store/themeStore";

type Rect = { x: number; y: number; width: number; height: number };

type TutorialLayerProps = {
    /** The targets rendered on this screen. The layer ignores every other step. */
    targets: TutorialTargetId[];
};

const HOLE_PADDING = 6;
const BUBBLE_GAP = 12;
const EDGE_GAP = 8;
// Fast enough to follow a scroll, cheap enough to leave running: two
// measureInWindow calls, and a re-render only when the target has moved.
const MEASURE_INTERVAL_MS = 100;
// How long a target may be missing before the bubble says to scroll for it,
// rather than flashing that hint while a screen is still opening.
const NOT_FOUND_GRACE_MS = 1200;
const APPEAR_MS = 160;

const isSameRect = (a: Rect, b: Rect) =>
    Math.abs(a.x - b.x) < 1 &&
    Math.abs(a.y - b.y) < 1 &&
    Math.abs(a.width - b.width) < 1 &&
    Math.abs(a.height - b.height) < 1;

/**
 * settling: the step just changed and its target is not yet still (the menu
 * is sliding up, the tab is sliding in). found: measured and still. missing:
 * not on screen for a while, most likely scrolled away.
 */
type TargetStatus = "settling" | "found" | "missing";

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
    // Where the layer sits in the window: it fills its screen, which may or
    // may not start under the status bar.
    const [layerTop, setLayerTop] = useState(0);
    const [rect, setRect] = useState<Rect | null>(null);
    const [bubbleHeight, setBubbleHeight] = useState(0);
    const insets = useSafeAreaInsets();
    const { height: windowHeight } = useWindowDimensions();

    const [status, setStatus] = useState<TargetStatus>("settling");
    const appear = useRef(new Animated.Value(0)).current;

    // Re-measured on a timer rather than once: the target moves when the user
    // scrolls, the keyboard opens or a list finishes loading. A position only
    // counts once two readings in a row agree, so a target caught halfway
    // through an animation is never spotlighted where it is about to leave.
    useEffect(() => {
        setStatus("settling");
        appear.setValue(0);
        if (!isOurs || !step) {
            setRect(null);
            return;
        }

        let cancelled = false;
        let lastReading: Rect | null = null;
        let lastSeenAt = Date.now();

        const onReading = (reading: Rect | null) => {
            if (cancelled) return;
            if (!reading) {
                lastReading = null;
                if (Date.now() - lastSeenAt >= NOT_FOUND_GRACE_MS) {
                    setRect(null);
                    setStatus("missing");
                }
                return;
            }

            lastSeenAt = Date.now();
            const isStill = lastReading !== null && isSameRect(lastReading, reading);
            lastReading = reading;
            if (!isStill) return;

            setRect((current) => (current && isSameRect(current, reading) ? current : reading));
            setStatus("found");
        };

        const measure = () => {
            const target = tutorialTargetRegistry.get(step.target);
            const layer = layerRef.current;
            if (!target || !layer) {
                onReading(null);
                return;
            }
            layer.measureInWindow((lx, ly) => {
                if (cancelled) return;
                setLayerTop(ly);
                target.measureInWindow((x, y, width, height) => {
                    onReading(
                        width > 0 && height > 0
                            ? { x: x - lx, y: y - ly, width, height }
                            : null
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
    }, [appear, isOurs, step]);

    // The bubble and ring fade in once the target is found, instead of
    // appearing in one place and jumping to another.
    const isSettled = status !== "settling";
    useEffect(() => {
        if (!isSettled) return;
        Animated.timing(appear, {
            toValue: 1,
            duration: APPEAR_MS,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
        }).start();
    }, [appear, isSettled]);

    // The hardware back button would walk out of the step (e.g. close the
    // exercise picker mid-tutorial). Skip is the way out.
    useEffect(() => {
        if (!isOurs) return;
        const subscription = BackHandler.addEventListener("hardwareBackPress", () => true);
        return () => subscription.remove();
    }, [isOurs]);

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
    const isLast = stepIndex >= tutorial.steps.length - 1;

    // The band the bubble may use, in layer coordinates: clear of the status
    // bar and the system navigation bar, whatever part of those the screen
    // itself already sits under.
    const safeTop = Math.max(0, insets.top - layerTop) + EDGE_GAP;
    const layerBottomInWindow = layerTop + H;
    const safeBottom =
        H - Math.max(0, insets.bottom - (windowHeight - layerBottomInWindow)) - EDGE_GAP;

    // Below the target if it fits, else above, else at the bottom of the
    // screen. A tall target (a whole list) can leave no room either side;
    // then the bubble overlaps the target rather than the status bar.
    let bubbleTop = safeBottom - bubbleHeight;
    if (isVisible && hole) {
        const below = hole.y + hole.height + BUBBLE_GAP;
        const above = hole.y - BUBBLE_GAP - bubbleHeight;
        if (below + bubbleHeight <= safeBottom) {
            bubbleTop = below;
        } else if (above >= safeTop) {
            bubbleTop = above;
        } else {
            // Pinned to the bottom: it covers the end of a scrollable list
            // rather than the search box or title at the top of the target.
            bubbleTop = safeBottom - bubbleHeight;
        }
    }
    bubbleTop = Math.min(Math.max(bubbleTop, safeTop), Math.max(safeTop, safeBottom - bubbleHeight));

    const bubble = (
        <Animated.View
            onLayout={(event) => setBubbleHeight(event.nativeEvent.layout.height)}
            style={[
                styles.bubble,
                { top: bubbleTop, opacity: appear },
                // Hidden for the first frame, until its height is known.
                bubbleHeight === 0 && styles.bubbleMeasuring,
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
                {canGoBack({ activeId, stepIndex }) ? (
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
        </Animated.View>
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
                                opacity: Animated.multiply(
                                    appear,
                                    pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.45] })
                                ),
                            },
                        ]}
                    />
                </>
            ) : null}
            {!isSettled ? (
                // Until the target is still, nothing below takes a tap: not
                // the menu's backdrop (which would close it), and not the
                // last step's target. Fully dimmed when there is no earlier
                // spotlight to hold on to.
                <View
                    style={[StyleSheet.absoluteFill, !(isVisible && hole) && styles.dimFill]}
                />
            ) : (
                bubble
            )}
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    dim: {
        position: "absolute",
        backgroundColor: "rgba(0, 0, 0, 0.62)",
    },
    dimFill: {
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
    bubbleMeasuring: {
        opacity: 0,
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
