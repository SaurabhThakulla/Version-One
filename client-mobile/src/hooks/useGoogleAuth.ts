import * as Google from "expo-auth-session/providers/google";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { googleLogin } from "../api/auth";
import { useAuthStore } from "../store/authStore";

// Required for the OAuth browser redirect to close and return to the app.
WebBrowser.maybeCompleteAuthSession();

const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

export function useGoogleAuth() {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const setToken = useAuthStore((s) => s.setToken);
    const setUser = useAuthStore((s) => s.setUser);

    const [request, response, promptAsync] = Google.useAuthRequest({
        webClientId: WEB_CLIENT_ID,
    });

    useEffect(() => {
        if (response?.type !== "success") return;
        const accessToken = response.authentication?.accessToken;
        if (!accessToken) {
            setError("Google sign-in failed. No access token received.");
            return;
        }

        (async () => {
            try {
                setLoading(true);
                setError(null);
                const data = await googleLogin({ accessToken });
                if (data.token && data.user) {
                    await setUser(data.user);
                    await setToken(data.token);
                }
            } catch (err) {
                const message = axios.isAxiosError<{ message?: string }>(err)
                    ? err.response?.data?.message ?? "Google sign-in failed. Please try again."
                    : "Google sign-in failed. Please try again.";
                setError(message);
            } finally {
                setLoading(false);
            }
        })();
    }, [response]);

    const signIn = useCallback(() => {
        setError(null);
        promptAsync();
    }, [promptAsync]);

    return { signIn, loading, error, ready: !!request };
}
