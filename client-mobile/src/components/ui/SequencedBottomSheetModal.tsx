import type { ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
    Animated,
    Easing,
    KeyboardAvoidingView,
    Modal,
    Platform,
    Pressable,
    StyleSheet,
    type DimensionValue,
    type StyleProp,
    type ViewStyle,
} from "react-native";

import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useBottomSafeInset } from "../../utils/safeArea";

type Props = {
    visible: boolean;
    onClose: () => void;
    onCloseStart?: () => void;
    children: (close: () => void) => ReactNode;
    sheetStyle?: StyleProp<ViewStyle>;
    backdropColor?: string;
    dismissOnBackdropPress?: boolean;
    avoidKeyboard?: boolean;
    position?: "bottom" | "center";
    containerStyle?: StyleProp<ViewStyle>;
};

const SHEET_HIDDEN_OFFSET = 900;

// The caller's `containerStyle` padding is the sheet's margin from the screen
// edge; the safe area belongs underneath it, not instead of it. Merged by hand
// because the modal window is drawn edge to edge: passing the inset through the
// same style array let a caller's `padding` shorthand replace it outright, and
// the sheet then sat under the Android navigation bar with its buttons half
// covered.
const readPadding = (...candidates: Array<DimensionValue | undefined>) => {
    const value = candidates.find((candidate) => candidate !== undefined);
    return typeof value === "number" ? value : 0;
};

export default function SequencedBottomSheetModal({
    visible,
    onClose,
    onCloseStart,
    children,
    sheetStyle,
    backdropColor = "rgba(0,0,0,0.62)",
    dismissOnBackdropPress = true,
    avoidKeyboard = false,
    position = "bottom",
    containerStyle,
}: Props) {
    const [mounted, setMounted] = useState(visible);
    const insets = useSafeAreaInsets();
    const bottomInset = useBottomSafeInset();
    const backdropOpacity = useRef(new Animated.Value(0)).current;
    const sheetTranslateY = useRef(new Animated.Value(SHEET_HIDDEN_OFFSET)).current;
    const closingRef = useRef(false);
    const visibleRef = useRef(visible);
    const onCloseRef = useRef(onClose);
    const onCloseStartRef = useRef(onCloseStart);

    useEffect(() => {
        visibleRef.current = visible;
        onCloseRef.current = onClose;
        onCloseStartRef.current = onCloseStart;
    }, [onClose, onCloseStart, visible]);

    const finishClose = useCallback((notifyParent: boolean) => {
        setMounted(false);
        closingRef.current = false;
        if (notifyParent) {
            onCloseRef.current();
        }
    }, []);

    const animateClose = useCallback((notifyParent: boolean) => {
        if (closingRef.current) return;
        closingRef.current = true;
        onCloseStartRef.current?.();

        // Remove the dim layer first. Only then move the sheet off screen.
        Animated.timing(backdropOpacity, {
            toValue: 0,
            duration: 120,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
        }).start(() => {
            Animated.timing(sheetTranslateY, {
                toValue: SHEET_HIDDEN_OFFSET,
                duration: 230,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: true,
            }).start(() => finishClose(notifyParent));
        });
    }, [backdropOpacity, finishClose, sheetTranslateY]);

    useEffect(() => {
        if (visible) {
            setMounted(true);
            return;
        }

        if (mounted) {
            animateClose(false);
        }
    }, [animateClose, mounted, visible]);

    useEffect(() => {
        if (!mounted || !visible) return;

        closingRef.current = false;
        backdropOpacity.stopAnimation();
        sheetTranslateY.stopAnimation();
        backdropOpacity.setValue(0);
        sheetTranslateY.setValue(SHEET_HIDDEN_OFFSET);

        const frame = requestAnimationFrame(() => {
            // The sheet arrives against a clear background. Dim only after it settles.
            Animated.timing(sheetTranslateY, {
                toValue: 0,
                duration: 280,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }).start(({ finished }) => {
                if (!finished || !visibleRef.current || closingRef.current) return;
                Animated.timing(backdropOpacity, {
                    toValue: 1,
                    duration: 150,
                    easing: Easing.out(Easing.cubic),
                    useNativeDriver: true,
                }).start();
            });
        });

        return () => cancelAnimationFrame(frame);
    }, [backdropOpacity, mounted, sheetTranslateY, visible]);

    const requestClose = useCallback(() => animateClose(true), [animateClose]);

    // Rebuilt edge by edge rather than layered. `padding: 16` from the caller
    // and `paddingBottom: <inset>` from here in one style array is precedence
    // roulette, and losing that roll is what put the sheet under the bar.
    const {
        padding,
        paddingVertical,
        paddingHorizontal,
        paddingTop: containerTop,
        paddingBottom: containerBottom,
        paddingLeft: containerLeft,
        paddingRight: containerRight,
        ...containerRest
    } = StyleSheet.flatten(containerStyle) ?? {};

    const edgePadding = {
        paddingTop: insets.top + readPadding(containerTop, paddingVertical, padding),
        paddingBottom: bottomInset + readPadding(containerBottom, paddingVertical, padding),
        paddingLeft: insets.left + readPadding(containerLeft, paddingHorizontal, padding),
        paddingRight: insets.right + readPadding(containerRight, paddingHorizontal, padding),
    };

    return (
        <Modal
            visible={mounted}
            transparent
            animationType="none"
            statusBarTranslucent
            navigationBarTranslucent
            onRequestClose={requestClose}
        >
            <KeyboardAvoidingView
                style={[
                    styles.root,
                    position === "center" && styles.centerRoot,
                    containerRest,
                    edgePadding,
                ]}
                behavior={
                    avoidKeyboard
                        ? Platform.OS === "ios"
                            ? "padding"
                            : "height"
                        : undefined
                }
            >
                <Animated.View
                    pointerEvents="none"
                    style={[
                        StyleSheet.absoluteFill,
                        { backgroundColor: backdropColor, opacity: backdropOpacity },
                    ]}
                />
                <Pressable
                    style={StyleSheet.absoluteFill}
                    disabled={!dismissOnBackdropPress}
                    onPress={dismissOnBackdropPress ? requestClose : undefined}
                />
                <Animated.View
                    style={[
                        sheetStyle,
                        styles.sheetFrame,
                        { transform: [{ translateY: sheetTranslateY }] },
                    ]}
                >
                    {children(requestClose)}
                </Animated.View>
            </KeyboardAvoidingView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        justifyContent: "flex-end",
    },
    centerRoot: {
        justifyContent: "center",
    },
    sheetFrame: {
        width: "100%",
        maxWidth: 720,
        alignSelf: "center",
    },
});
