import axios from "axios";
import Constants from "expo-constants";
import { useCallback, useRef, useState } from "react";
import { Platform } from "react-native";

import { googleLogin, getAuthAccessToken } from "../api/auth";
import { useAuthStore } from "../store/authStore";

type GoogleSignInModule = typeof import("@react-native-google-signin/google-signin");

const GOOGLE_WEB_CLIENT_ID =
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() ?? "";
const GOOGLE_IOS_CLIENT_ID =
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim() ?? "";

const canUseNativeGoogle =
    Constants.appOwnership !== "expo" &&
    Boolean(GOOGLE_WEB_CLIENT_ID) &&
    (Platform.OS !== "ios" || Boolean(GOOGLE_IOS_CLIENT_ID));

let googleSignInModule: GoogleSignInModule | null | undefined;
let googleSignInConfigured = false;

function getGoogleSignInModule(): GoogleSignInModule | null {
    if (!canUseNativeGoogle) return null;
    if (googleSignInModule !== undefined) return googleSignInModule;

    try {
        // Native Google Sign-In is only present in a rebuilt dev/standalone app.
        googleSignInModule = require("@react-native-google-signin/google-signin") as GoogleSignInModule;
    } catch {
        googleSignInModule = null;
    }

    return googleSignInModule;
}

function configureGoogleSignIn(module: GoogleSignInModule) {
    if (googleSignInConfigured) return;

    module.GoogleSignin.configure({
        webClientId: GOOGLE_WEB_CLIENT_ID,
        iosClientId: GOOGLE_IOS_CLIENT_ID || undefined,
        offlineAccess: false,
        scopes: ["openid", "email", "profile"],
    });
    googleSignInConfigured = true;
}

async function persistAuthResponse(
    response: Awaited<ReturnType<typeof googleLogin>>,
    setAuthSession: ReturnType<typeof useAuthStore.getState>["setAuthSession"],
    showSignupOnboarding = false
) {
    const accessToken = getAuthAccessToken(response);
    if (!accessToken) {
        throw new Error("Token missing from Google login response");
    }

    await setAuthSession({
        accessToken,
        refreshToken: response.refreshToken ?? null,
        user: response.user ?? null,
        showSignupOnboarding,
    });
}

function getGoogleSignInErrorMessage(error: unknown) {
    if (axios.isAxiosError<{ message?: string }>(error)) {
        return error.response?.data?.message ??
            (error.message.includes("Network Error")
                ? "Could not reach AURA server for Google sign-in."
                : "Google sign-in failed on the server.");
    }

    if (error && typeof error === "object" && "code" in error) {
        const code = String((error as { code?: unknown }).code ?? "");
        if (code.includes("SIGN_IN_CANCELLED")) return null;
        if (code.includes("PLAY_SERVICES")) return "Google Play Services needs to be updated.";
        if (code.includes("DEVELOPER_ERROR")) return "Google sign-in app credentials are not configured for this build.";
    }

    return error instanceof Error && error.message
        ? error.message
        : "Google sign-in failed. Please try again.";
}
/**
 * Native Google sign-in only.
 *
 * This opens the phone's Google account chooser. It intentionally does not fall
 * back to browser OAuth, so Expo Go or old builds show a setup message instead.
 */
export function useGoogleAuth(options: { showSignupOnboarding?: boolean } = {}) {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const loadingRef = useRef(false);
    const setAuthSession = useAuthStore((s) => s.setAuthSession);

    const signIn = useCallback(async () => {
        if (loadingRef.current) return;

        setError(null);

        if (Constants.appOwnership === "expo") {
            setError("Native Google sign-in needs a development or production build, not Expo Go.");
            return;
        }

        if (!GOOGLE_WEB_CLIENT_ID) {
            setError("Google sign-in is not configured. Set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID.");
            return;
        }

        if (Platform.OS === "ios" && !GOOGLE_IOS_CLIENT_ID) {
            setError("Google sign-in is not configured. Set EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID.");
            return;
        }

        const nativeModule = getGoogleSignInModule();
        if (!nativeModule) {
            setError("Native Google sign-in is not included in this app build. Rebuild and reinstall the app.");
            return;
        }

        const { GoogleSignin } = nativeModule;
        configureGoogleSignIn(nativeModule);

        try {
            loadingRef.current = true;
            setLoading(true);

            await GoogleSignin.hasPlayServices({
                showPlayServicesUpdateDialog: true,
            });
            await GoogleSignin.signOut().catch(() => {});

            const signInResult = await GoogleSignin.signIn();
            if (signInResult.type === "cancelled") {
                return;
            }

            const tokens = await GoogleSignin.getTokens();
            const idToken = signInResult.data.idToken ?? tokens.idToken;

            if (!idToken) {
                setError("Google sign-in failed. No token received.");
                return;
            }

            const response = await googleLogin({ idToken });
            await persistAuthResponse(response, setAuthSession, options.showSignupOnboarding ?? false);
        } catch (error) {
            const message = getGoogleSignInErrorMessage(error);
            if (message) {
                setError(message);
            }
        } finally {
            loadingRef.current = false;
            setLoading(false);
        }
    }, [options.showSignupOnboarding, setAuthSession]);

    return {
        signIn,
        loading,
        error,
        ready: canUseNativeGoogle,
    };
}
