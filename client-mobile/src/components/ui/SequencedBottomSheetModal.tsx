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
    type StyleProp,
    type ViewStyle,
} from "react-native";

import { useSafeAreaInsets } from "react-native-safe-area-context";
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
                    { paddingTop: insets.top, paddingBottom: insets.bottom },
                    containerStyle,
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
