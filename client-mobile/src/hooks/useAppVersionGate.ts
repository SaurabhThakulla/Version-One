import { useEffect, useState } from "react";
import { Platform } from "react-native";
import Constants from "expo-constants";

import { checkAppVersion, type AppVersionCheckResult } from "../api/appVersion";

export type AppVersionGateStatus = "checking" | "ok" | "blocked";

export type AppVersionGateState = {
    status: AppVersionGateStatus;
    result: AppVersionCheckResult | null;
};

/**
 * Runs once at cold launch, before any auth state exists. Only an explicit
 * `updateRequired: true` from the server blocks the app - any failure to
 * reach the server (network error, timeout, 5xx, malformed response) fails
 * OPEN to "ok". A version check that cannot run must never be the reason the
 * whole app becomes unusable; only the server's real answer should do that.
 */
export function useAppVersionGate(): AppVersionGateState {
    const [state, setState] = useState<AppVersionGateState>({
        status: "checking",
        result: null,
    });

    useEffect(() => {
        let cancelled = false;

        const platform = Platform.OS === "ios" || Platform.OS === "android"
            ? Platform.OS
            : null;

        // No store concept on other platforms (e.g. web) - nothing to gate.
        if (!platform) {
            setState({ status: "ok", result: null });
            return;
        }

        const version = Constants.expoConfig?.version ?? "0.0.0";

        checkAppVersion(platform, version)
            .then((response) => {
                if (cancelled) return;
                const result = response.data;
                setState({
                    status: result.updateRequired ? "blocked" : "ok",
                    result,
                });
            })
            .catch(() => {
                if (cancelled) return;
                setState({ status: "ok", result: null });
            });

        return () => {
            cancelled = true;
        };
    }, []);

    return state;
}
