import * as WebBrowser from "expo-web-browser";
import { makeRedirectUri } from "expo-auth-session";
import { useCallback, useRef, useState } from "react";

import api from "../api/axios";
import type { User } from "../api/auth";
import { useAuthStore } from "../store/authStore";

WebBrowser.maybeCompleteAuthSession();

// Read a single query param out of the deep-link URL the backend redirects to.
// We parse manually to avoid pulling in an extra URL-parsing dependency.
function getParam(url: string, key: string): string | null {
    const queryStart = url.indexOf("?");
    if (queryStart === -1) return null;
    const query = url.slice(queryStart + 1).split("#")[0];
    for (const pair of query.split("&")) {
        const [rawKey, rawValue = ""] = pair.split("=");
        if (decodeURIComponent(rawKey) === key) {
            return decodeURIComponent(rawValue.replace(/\+/g, " "));
        }
    }
    return null;
}

/**
 * Google sign-in via the system browser (server-side OAuth code flow).
 *
 * The app opens `${API}/auth/google/start`; the backend bounces through Google
 * and redirects back to this app's deep link with our JWT. This works in Expo
 * Go because Google only ever sees the backend's https callback — never the
 * `exp://`/`aurax://` deep link.
 */
export function useGoogleAuth() {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const loadingRef = useRef(false);
    const setAuthSession = useAuthStore((s) => s.setAuthSession);

    const signIn = useCallback(async () => {
        if (loadingRef.current) return;

        setError(null);

        const baseUrl = api.defaults.baseURL?.replace(/\/$/, "");
        if (!baseUrl) {
            setError("Google sign-in is not configured. Set EXPO_PUBLIC_API_URL in your .env file.");
            return;
        }

        try {
            loadingRef.current = true;
            setLoading(true);

            // exp://… in Expo Go, aurax://… in a dev/standalone build.
            const returnUrl = makeRedirectUri();
            const startUrl = `${baseUrl}/auth/google/start?return_url=${encodeURIComponent(returnUrl)}`;

            const result = await WebBrowser.openAuthSessionAsync(startUrl, returnUrl);

            // User dismissed the browser, or it closed without a redirect.
            if (result.type !== "success") return;
            const callbackUrl = result.url;

            if (getParam(callbackUrl, "error")) {
                setError("Google sign-in failed. Please try again.");
                return;
            }

            const token = getParam(callbackUrl, "accessToken") ?? getParam(callbackUrl, "token");
            const refreshToken = getParam(callbackUrl, "refreshToken");
            const userJson = getParam(callbackUrl, "user");
            if (!token || !userJson) {
                setError("Google sign-in failed. No token received.");
                return;
            }

            const user = JSON.parse(userJson) as User;
            await setAuthSession({
                accessToken: token,
                refreshToken: refreshToken ?? null,
                user,
            });
        } catch {
            setError("Google sign-in failed. Please try again.");
        } finally {
            loadingRef.current = false;
            setLoading(false);
        }
    }, [setAuthSession]);

    return {
        signIn,
        loading,
        error,
        ready: !!api.defaults.baseURL,
    };
}
