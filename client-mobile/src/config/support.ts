import Constants from "expo-constants";
import { Linking, Platform } from "react-native";

/** Where "Report an issue" in Settings sends its email. */
export const SUPPORT_EMAIL = "contact@aurax.fit";

/**
 * Opens the device's mail app (Gmail on most Android phones) on a new message
 * to support. The version and platform are filled in because they are the
 * first two things a bug report gets asked for; nothing about the account goes
 * in, so the user decides what else to share.
 *
 * Rejects when no mail app can take the link, so the caller can show the
 * address instead.
 */
export const openIssueReportEmail = () => {
    const version = Constants.expoConfig?.version ?? "unknown";
    const subject = "Aurax Fit issue report";
    const body = [
        "Describe what went wrong:",
        "",
        "",
        "---",
        `App version: ${version}`,
        `Device: ${Platform.OS} ${Platform.Version}`,
    ].join("\n");

    return Linking.openURL(
        `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    );
};
