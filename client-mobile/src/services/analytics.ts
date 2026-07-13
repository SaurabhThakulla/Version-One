import { Platform } from "react-native";

type AnalyticsModule = typeof import("@react-native-firebase/analytics");
let analyticsModule: AnalyticsModule | null | undefined;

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

export async function logAnalyticsEvent(
    name: string,
    params?: Record<string, string | number | boolean>
) {
    const module = getAnalyticsModule();
    if (!module) return;
    await module.default().logEvent(name, params);
}

export async function logAnalyticsScreen(screenName: string) {
    return logAnalyticsEvent("screen_view", {
        screen_name: screenName,
        screen_class: screenName,
    });
}

export async function setAnalyticsUserId(userId: string | null) {
    const module = getAnalyticsModule();
    if (!module) return;
    await module.default().setUserId(userId);
}
