import React, { useEffect, useRef } from "react";
import { Animated, Text, StyleSheet, Modal } from "react-native";

type Props = {
  message?: string | null;
  duration?: number;
  onHide?: () => void;
};

export default function TopToast({ message, duration = 3000, onHide }: Props) {
  const anim = useRef(new Animated.Value(-80)).current;

  useEffect(() => {
    if (!message) return;

    // slide in
    Animated.timing(anim, {
      toValue: 110,
      duration: 300,
      useNativeDriver: false,
    }).start(() => {
      // hide after duration
      setTimeout(() => {
        Animated.timing(anim, { toValue: -80, duration: 250, useNativeDriver: false }).start(() => {
          onHide && onHide();
        });
      }, duration);
    });
  }, [message, duration, anim, onHide]);

  if (!message) return null;

  return (
    <Modal transparent visible={!!message} animationType="none">
      <Animated.View style={[styles.container, { bottom: anim }]} pointerEvents="box-none">
        <Text style={styles.text}>{message}</Text>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    left: 12,
    right: 12,
    zIndex: 9999,
    backgroundColor: "#16233C",
    paddingVertical: 20,
    paddingHorizontal: 14,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 6,
  },
  text: {
    color: "#F5F7FF",
    fontSize: 14,
    fontWeight: "600",
  },
});
