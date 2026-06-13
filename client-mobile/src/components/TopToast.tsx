import { createThemedStyles } from "../styling/theme";
import React, { useCallback, useEffect, useRef } from "react";
import {
  Animated,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { colors, fonts, radii } from "../styling/theme";

export type TopToastAction = {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "danger";
};

type Props = {
  message?: string | null;
  duration?: number;
  onHide?: () => void;
  actions?: TopToastAction[];
};

export default function TopToast({ message, duration = 3000, onHide, actions }: Props) {
  const anim = useRef(new Animated.Value(-80)).current;
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onHideRef = useRef(onHide);
  const hasActions = Boolean(actions?.length);

  useEffect(() => {
    onHideRef.current = onHide;
  }, [onHide]);

  const dismiss = useCallback((afterHide?: () => void) => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    Animated.timing(anim, {
      toValue: -80,
      duration: 250,
      useNativeDriver: false,
    }).start(() => {
      onHideRef.current?.();
      afterHide?.();
    });
  }, [anim]);

  useEffect(() => {
    if (!message) return;

    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    Animated.timing(anim, {
      toValue: 110,
      duration: 300,
      useNativeDriver: false,
    }).start(() => {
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
  }, [message, duration, anim, dismiss, hasActions]);

  if (!message) return null;

  return (
    <Modal transparent visible={!!message} animationType="none">
      <Animated.View style={[styles.container, { bottom: anim }]}>
        <Text style={styles.text}>{message}</Text>
        {hasActions ? (
          <View style={styles.actions}>
            {actions?.map((action) => (
              <TouchableOpacity
                key={action.label}
                activeOpacity={0.84}
                style={[
                  styles.actionButton,
                  action.variant === "danger" && styles.dangerActionButton,
                  action.variant === "secondary" && styles.secondaryActionButton,
                ]}
                onPress={() => dismiss(action.onPress)}
              >
                <Text
                  style={[
                    styles.actionText,
                    action.variant === "danger" && styles.dangerActionText,
                    action.variant === "secondary" && styles.secondaryActionText,
                  ]}
                >
                  {action.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}
      </Animated.View>
    </Modal>
  );
}

const styles = createThemedStyles((colors) => ({
  container: {
    position: "absolute",
    left: 12,
    right: 12,
    zIndex: 9999,
    backgroundColor: colors.elevated,
    paddingVertical: 20,
    paddingHorizontal: 14,
    borderRadius: radii.button,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    color: colors.text,
    fontFamily: fonts.bodyStrong,
    fontSize: 14,
    fontWeight: "600",
  },
  actions: {
    marginTop: 14,
    flexDirection: "row",
    justifyContent: "center",
    gap: 10,
  },
  actionButton: {
    minWidth: 92,
    borderRadius: radii.button,
    paddingHorizontal: 14,
    paddingVertical: 9,
    alignItems: "center",
    backgroundColor: colors.accent,
  },
  secondaryActionButton: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  dangerActionButton: {
    backgroundColor: colors.danger,
  },
  actionText: {
    color: colors.onAccent,
    fontFamily: fonts.button,
    fontSize: 12,
    fontWeight: "800",
  },
  secondaryActionText: {
    color: colors.text,
  },
  dangerActionText: {
    color: colors.onDanger,
  },
}));
