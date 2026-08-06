import { createThemedStyles } from "../styling/theme";
import React, { useCallback, useEffect, useRef } from "react";
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fonts, radii } from "../styling/theme";

export type TopToastAction = {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "danger";
};

type Props = {
  message?: string | null;
  /** Optional heading shown above the message in confirmation dialogs. */
  title?: string | null;
  duration?: number;
  onHide?: () => void;
  actions?: TopToastAction[];
};

export default function TopToast({ message, title, duration = 3000, onHide, actions }: Props) {
  const progress = useRef(new Animated.Value(0)).current;
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onHideRef = useRef(onHide);
  const hasActions = Boolean(actions?.length);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const bannerMaxWidth = Math.min(360, Math.max(240, width - 32));

  useEffect(() => {
    onHideRef.current = onHide;
  }, [onHide]);

  const dismiss = useCallback((afterHide?: () => void) => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    Animated.timing(progress, {
      toValue: 0,
      duration: 180,
      useNativeDriver: true,
    }).start(() => {
      onHideRef.current?.();
      afterHide?.();
    });
  }, [progress]);

  useEffect(() => {
    if (!message) return;

    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    Animated.spring(progress, {
      toValue: 1,
      useNativeDriver: true,
      friction: 9,
      tension: 80,
    }).start(() => {
      // Confirmation dialogs stay until the user chooses; plain toasts fade out.
      if (!hasActions) {
        timeoutRef.current = setTimeout(() => dismiss(), duration);
      }
    });

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, [message, duration, progress, dismiss, hasActions]);

  if (!message) return null;

  // ── Confirmation dialog — centered card with a dimmed backdrop ──
  if (hasActions) {
    return (
      <Modal transparent visible animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => dismiss()}>
        <Animated.View style={[styles.dialogBackdrop, { opacity: progress }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => dismiss()} />
          <Animated.View
            style={[
              styles.dialogCard,
              {
                opacity: progress,
                transform: [
                  { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) },
                ],
              },
            ]}
          >
            {title ? (
              <Text style={styles.dialogTitle} numberOfLines={2} ellipsizeMode="tail">
                {title}
              </Text>
            ) : null}
            <Text style={[styles.dialogMessage, !title && styles.dialogMessageOnly]}>{message}</Text>
            <View style={styles.dialogActions}>
              {actions?.map((action) => (
                <Pressable
                  key={action.label}
                  android_ripple={{ color: "rgba(127,127,127,0.18)" }}
                  style={({ pressed }) => [
                    styles.dialogButton,
                    action.variant === "danger" && styles.dangerButton,
                    action.variant === "secondary" && styles.secondaryButton,
                    pressed && styles.buttonPressed,
                  ]}
                  onPress={() => dismiss(action.onPress)}
                >
                  <Text
                    style={[
                      styles.dialogButtonText,
                      action.variant === "danger" && styles.dangerButtonText,
                      action.variant === "secondary" && styles.secondaryButtonText,
                    ]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {action.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </Animated.View>
        </Animated.View>
      </Modal>
    );
  }

  // ── Plain message toast — floating banner that auto-dismisses ──
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.bannerWrap,
        {
          opacity: progress,
          top: Math.max(insets.top + 6, 12),
          transform: [
            { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] }) },
          ],
        },
      ]}
    >
      <View style={[styles.banner, { maxWidth: bannerMaxWidth }]}>
        <View style={styles.bannerAccent} />
        <Text style={styles.bannerText} numberOfLines={3} ellipsizeMode="tail">
          {message}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = createThemedStyles((colors) => ({
  // Confirmation dialog
  dialogBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  dialogCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: colors.elevated,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    paddingTop: 24,
    paddingBottom: 18,
    paddingHorizontal: 22,
    shadowColor: "#000",
    shadowOpacity: 0.28,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },
  dialogTitle: {
    color: colors.text,
    fontFamily: fonts.display,
    fontSize: 19,
    letterSpacing: -0.3,
    textAlign: "center",
    marginBottom: 8,
  },
  dialogMessage: {
    color: colors.textMuted,
    fontFamily: fonts.body,
    fontSize: 14.5,
    lineHeight: 21,
    textAlign: "center",
    marginBottom: 22,
  },
  dialogMessageOnly: {
    color: colors.text,
    fontFamily: fonts.bodyStrong,
    fontSize: 16,
    marginTop: 2,
  },
  dialogActions: {
    flexDirection: "row",
    gap: 10,
  },
  dialogButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: radii.button,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.accent,
    overflow: "hidden",
  },
  dialogButtonText: {
    color: colors.onAccent,
    fontFamily: fonts.button,
    fontSize: 14.5,
    fontWeight: "700",
    textAlign: "center",
  },
  secondaryButton: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  secondaryButtonText: {
    color: colors.text,
  },
  dangerButton: {
    backgroundColor: colors.danger,
  },
  dangerButtonText: {
    color: colors.onDanger,
  },
  buttonPressed: {
    opacity: 0.85,
  },

  // Plain message banner
  bannerWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 2147483647,
    elevation: 24,
    alignItems: "flex-end",
    paddingHorizontal: 12,
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    maxWidth: 480,
    backgroundColor: colors.elevated,
    borderRadius: radii.button,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 14,
    paddingHorizontal: 16,
    shadowColor: "#000",
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 24,
  },
  bannerAccent: {
    width: 4,
    alignSelf: "stretch",
    borderRadius: 2,
    backgroundColor: colors.accent,
  },
  bannerText: {
    flexShrink: 1,
    color: colors.text,
    fontFamily: fonts.bodyStrong,
    fontSize: 14,
    fontWeight: "600",
  },
}));
