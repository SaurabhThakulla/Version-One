import * as SecureStore from "expo-secure-store";
import { create } from "zustand";

import { clearPersistedQueryCache } from "../lib/queryClient";
import { cleanupLocalSession } from "../services/sessionCleanup";
import type { UserRole } from "../types/user";

const LEGACY_TOKEN_KEY = process.env.EXPO_PUBLIC_TOKEN_KEY?.trim() || "auth_token";
const ACCESS_TOKEN_KEY =
	process.env.EXPO_PUBLIC_ACCESS_TOKEN_KEY?.trim() || LEGACY_TOKEN_KEY;
const REFRESH_TOKEN_KEY =
	process.env.EXPO_PUBLIC_REFRESH_TOKEN_KEY?.trim() || "auth_refresh_token";
const USER_KEY = process.env.EXPO_PUBLIC_USER_KEY?.trim() || "auth_user";
const ONBOARDING_KEY = "auth_onboarding_completed";
const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL?.trim() || "https://api.aurax.fit";

export type User = {
	id: string;
	username: string;
	email: string;
	level?: number;
	role?: UserRole;
};

export type AuthTokens = {
	accessToken: string;
	refreshToken?: string | null;
};

export type AuthSession = AuthTokens & {
	user?: User | null;
	onboardingCompleted?: boolean;
};

type AuthState = {
	accessToken: string | null;
	refreshToken: string | null;
	user: User | null;
	isHydrated: boolean;
	pendingSignupOnboarding: boolean;

	/**
	 * Deprecated compatibility alias. Prefer accessToken in new code.
	 */
	token: string | null;

	setAuthSession: (session: AuthSession) => Promise<void>;
	setTokens: (tokens: AuthTokens) => Promise<void>;
	setToken: (accessToken: string, refreshToken?: string | null) => Promise<void>;
	setUser: (user: User | null) => Promise<void>;
	completeSignupOnboarding: () => Promise<void>;
	hydrateAuth: () => Promise<void>;
	hydrateToken: () => Promise<void>;
	/**
	 * `expired` is a session the server ended rather than a sign-out: workouts and
	 * meals not uploaded yet stay on the device for when this account returns.
	 */
	clearAuth: (options?: { expired?: boolean }) => Promise<void>;
	clearToken: () => Promise<void>;
};

const persistString = async (key: string, value: string | null) => {
	if (value) {
		await SecureStore.setItemAsync(key, value);
		return;
	}

	await SecureStore.deleteItemAsync(key);
};

const persistUser = async (user: User | null) => {
	if (user) {
		await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
		return;
	}

	await SecureStore.deleteItemAsync(USER_KEY);
};

const readStoredUser = async () => {
	const userJson = await SecureStore.getItemAsync(USER_KEY);
	if (!userJson) return null;

	try {
		return JSON.parse(userJson) as User;
	} catch {
		await SecureStore.deleteItemAsync(USER_KEY);
		return null;
	}
};

const readAccessToken = async () => {
	const accessToken = await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
	if (accessToken || ACCESS_TOKEN_KEY === LEGACY_TOKEN_KEY) {
		return accessToken;
	}

	return SecureStore.getItemAsync(LEGACY_TOKEN_KEY);
};

const deleteAccessTokenKeys = async () => {
	await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
	if (ACCESS_TOKEN_KEY !== LEGACY_TOKEN_KEY) {
		await SecureStore.deleteItemAsync(LEGACY_TOKEN_KEY);
	}
};

export const useAuthStore = create<AuthState>((set, get) => {
	const setAuthSession: AuthState["setAuthSession"] = async ({
		accessToken,
		refreshToken = null,
		user,
		onboardingCompleted = true,
	}) => {
		try {
			await Promise.all([
				persistString(ACCESS_TOKEN_KEY, accessToken),
				persistString(REFRESH_TOKEN_KEY, refreshToken),
				user === undefined ? Promise.resolve() : persistUser(user),
				persistString(ONBOARDING_KEY, onboardingCompleted ? "true" : "false"),
			]);
		} catch (err) {
			// Fail gracefully: in-memory auth still lets the current session proceed.
		} finally {
			set((state) => ({
				accessToken,
				refreshToken,
				user: user === undefined ? state.user : user,
				token: accessToken,
				isHydrated: true,
				pendingSignupOnboarding: !onboardingCompleted,
			}));
		}
	};

	const setTokens: AuthState["setTokens"] = async ({ accessToken, refreshToken }) => {
		const nextRefreshToken =
			refreshToken === undefined ? get().refreshToken : refreshToken;

		try {
			await Promise.all([
				persistString(ACCESS_TOKEN_KEY, accessToken),
				refreshToken === undefined
					? Promise.resolve()
					: persistString(REFRESH_TOKEN_KEY, refreshToken),
			]);
		} catch (err) {
		} finally {
			set({
				accessToken,
				refreshToken: nextRefreshToken,
				token: accessToken,
				isHydrated: true,
			});
		}
	};

	const setUser: AuthState["setUser"] = async (user) => {
		try {
			await persistUser(user);
		} catch (err) {
		} finally {
			set({ user });
		}
	};

	const completeSignupOnboarding: AuthState["completeSignupOnboarding"] = async () => {
		const { accessToken } = get();
		if (!accessToken) {
			throw new Error("Sign in before completing onboarding");
		}

		const response = await fetch(`${API_BASE_URL}/auth/complete-onboarding`, {
			method: "POST",
			headers: {
				Authorization: `Bearer ${accessToken}`,
				"Content-Type": "application/json",
			},
		});
		if (!response.ok) {
			throw new Error("Could not save onboarding completion");
		}

		await persistString(ONBOARDING_KEY, "true");
		set({ pendingSignupOnboarding: false });
	};

	const hydrateAuth = async () => {
		try {
			const [accessToken, refreshToken, user, onboardingValue] = await Promise.all([
				readAccessToken(),
				SecureStore.getItemAsync(REFRESH_TOKEN_KEY),
				readStoredUser(),
				SecureStore.getItemAsync(ONBOARDING_KEY),
			]);

			// null = key not yet stored (user existed before this feature) → assume done
			const pendingSignupOnboarding = onboardingValue === null ? false : onboardingValue !== "true";

			set({
				accessToken,
				refreshToken,
				user,
				token: accessToken,
				isHydrated: true,
				pendingSignupOnboarding,
			});
		} catch (err) {
			// If SecureStore fails or hangs, ensure app still becomes ready.
			set({
				accessToken: null,
				refreshToken: null,
				user: null,
				token: null,
				isHydrated: true,
				pendingSignupOnboarding: false,
			});
		}
	};

	const clearAuth: AuthState["clearAuth"] = async (options) => {
		const currentSession = get();
		// Drop the authenticated UI immediately. Device and server cleanup can
		// continue without leaving an expired session visible to the user.
		set({
			accessToken: null,
			refreshToken: null,
			user: null,
			token: null,
			isHydrated: true,
			pendingSignupOnboarding: false,
		});
		try {
			await cleanupLocalSession({
				userId: options?.expired ? null : currentSession.user?.id ?? null,
				accessToken: currentSession.accessToken,
			});
		} catch {
			// Authentication must still be cleared if device cleanup is unavailable.
		}

		try {
			await Promise.all([
				deleteAccessTokenKeys(),
				SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
				SecureStore.deleteItemAsync(USER_KEY),
				clearPersistedQueryCache(),
			]);
		} catch (err) {
		} finally {
			set({
				accessToken: null,
				refreshToken: null,
				user: null,
				token: null,
				isHydrated: true,
				pendingSignupOnboarding: false,
			});
		}
	};

	return {
		accessToken: null,
		refreshToken: null,
		user: null,
		isHydrated: false,
		pendingSignupOnboarding: false,
		token: null,
		setAuthSession,
		setTokens,
		setToken: (accessToken, refreshToken) =>
			setTokens({ accessToken, refreshToken }),
		setUser,
		completeSignupOnboarding,
		hydrateAuth,
		hydrateToken: hydrateAuth,
		clearAuth,
		clearToken: clearAuth,
	};
});
