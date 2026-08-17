import { Alert } from "react-native";
import { create } from "zustand";

import { isExpoGo } from "../utils/runtimeEnvironment";

export type DevPermissionKey = "camera" | "steps" | "notifications";

type DevPermissionState = {
    granted: Record<DevPermissionKey, boolean>;
    allow: (key: DevPermissionKey) => void;
    reset: () => void;
};

const empty: Record<DevPermissionKey, boolean> = {
    camera: false,
    steps: false,
    notifications: false,
};

/**
 * Test-only permission overrides for Expo Go.
 *
 * Expo Go cannot grant the native camera, Health Connect or step-sensor
 * permissions, so onboarding skips those prompts there and every screen behind
 * them stays stuck on its "access needed" state -- which makes the rest of the
 * flow untestable without a dev build. Marking one allowed here lets the UI
 * behave as though the grant succeeded.
 *
 * It overrides nothing real: the OS still refuses, so a camera preview or a
 * live step feed will not work. It only gets you past the gate to review what
 * sits behind it.
 *
 * Deliberately in memory only. It resets on reload, so a stale override cannot
 * be mistaken for a genuine grant on the next run.
 */
export const useDevPermissionStore = create<DevPermissionState>((set) => ({
    granted: empty,
    allow: (key) =>
        set((state) => ({ granted: { ...state.granted, [key]: true } })),
    reset: () => set({ granted: empty }),
}));

/**
 * Whether a permission has been test-allowed. Always false outside Expo Go, so
 * a release build can never read an override even if one were somehow set.
 */
export const useDevPermissionGranted = (key: DevPermissionKey) =>
    useDevPermissionStore((state) => isExpoGo && state.granted[key]);

export const isDevPermissionGranted = (key: DevPermissionKey) =>
    isExpoGo && useDevPermissionStore.getState().granted[key];

const PROMPTS: Record<DevPermissionKey, { title: string; message: string }> = {
    camera: {
        title: "Allow Aurax Fit to use the camera?",
        message: "Used to photograph meals and estimate their nutrition.",
    },
    steps: {
        title: "Allow Aurax Fit to read your steps?",
        message: "Used to keep daily step totals and goals accurate.",
    },
    notifications: {
        title: "Allow Aurax Fit to send notifications?",
        message: "Used for reminders that keep your streak going.",
    },
};

/**
 * Stands in for the OS permission dialog inside Expo Go, which cannot show a
 * real one for these. Same shape and same moment as the native prompt, so the
 * flow can be walked and reviewed exactly as a user would meet it.
 *
 * Allowing records a test override that only ever reads back inside Expo Go.
 * `onSettled` runs on either choice, so a decline still continues the flow.
 */
export const promptDevPermission = (
    key: DevPermissionKey,
    onSettled?: (granted: boolean) => void
) => {
    if (!isExpoGo) {
        onSettled?.(false);
        return;
    }

    const { title, message } = PROMPTS[key];

    Alert.alert(title, message, [
        {
            text: "Don't allow",
            style: "cancel",
            onPress: () => onSettled?.(false),
        },
        {
            text: "Allow",
            onPress: () => {
                useDevPermissionStore.getState().allow(key);
                onSettled?.(true);
            },
        },
    ]);
};
