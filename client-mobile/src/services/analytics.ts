import { Platform } from "react-native";

type AnalyticsModule = typeof import("@react-native-firebase/analytics");
let analyticsModule: AnalyticsModule | null | undefined;
let analyticsInstance: ReturnType<AnalyticsModule["default"]> | null | undefined;

function getAnalyticsModule(): AnalyticsModule | null {
    if (Platform.OS === "web") return null;
    if (analyticsModule !== undefined) return analyticsModule;
    try {
        analyticsModule = require("@react-native-firebase/analytics") as AnalyticsModule;
    } catch {
        analyticsModule = null;
    }
    return analyticsModule;
}

function getAnalyticsInstance() {
    if (analyticsInstance !== undefined) return analyticsInstance;

    const module = getAnalyticsModule();
    if (!module) {
        analyticsInstance = null;
        return null;
    }

    try {
        analyticsInstance = module.default();
    } catch {
        // Expo Go does not contain RNFirebase's native modules. Keep analytics
        // disabled until the app is restarted in a native development build.
        analyticsInstance = null;
    }

    return analyticsInstance;
}

export async function logAnalyticsEvent(
    name: string,
    params?: Record<string, string | number | boolean>
) {
    const analytics = getAnalyticsInstance();
    if (!analytics) return;

    try {
        await analytics.logEvent(name, params);
    } catch {
        // Analytics must never interrupt navigation or screen rendering.
    }
}

export async function logAnalyticsScreen(screenName: string) {
    return logAnalyticsEvent("screen_view", {
        screen_name: screenName,
        screen_class: screenName,
    });
}

export async function setAnalyticsUserId(userId: string | null) {
    const analytics = getAnalyticsInstance();
    if (!analytics) return;

    try {
        await analytics.setUserId(userId);
    } catch {
        // Treat unavailable analytics as a no-op.
    }
}

export async function setAnalyticsUserProperties(
    properties: Record<string, string | null>
) {
    const analytics = getAnalyticsInstance();
    if (!analytics) return;

    try {
        await analytics.setUserProperties(properties);
    } catch {
        // Analytics must remain best-effort on unsupported native builds.
    }
}
