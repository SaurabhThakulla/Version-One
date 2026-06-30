import * as SecureStore from "expo-secure-store";
import { create } from "zustand";

import { clearPersistedQueryCache } from "../lib/queryClient";
import type { UserRole } from "../types/user";

const LEGACY_TOKEN_KEY = process.env.EXPO_PUBLIC_TOKEN_KEY?.trim() || "auth_token";
const ACCESS_TOKEN_KEY =
	process.env.EXPO_PUBLIC_ACCESS_TOKEN_KEY?.trim() || LEGACY_TOKEN_KEY;
const REFRESH_TOKEN_KEY =
	process.env.EXPO_PUBLIC_REFRESH_TOKEN_KEY?.trim() || "auth_refresh_token";
const USER_KEY = process.env.EXPO_PUBLIC_USER_KEY?.trim() || "auth_user";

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
	showSignupOnboarding?: boolean;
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
	clearAuth: () => Promise<void>;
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
		showSignupOnboarding = false,
	}) => {
		try {
			await Promise.all([
				persistString(ACCESS_TOKEN_KEY, accessToken),
				persistString(REFRESH_TOKEN_KEY, refreshToken),
				user === undefined ? Promise.resolve() : persistUser(user),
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
				pendingSignupOnboarding: showSignupOnboarding,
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
		set({ pendingSignupOnboarding: false });
	};

	const hydrateAuth = async () => {
		try {
			const [accessToken, refreshToken, user] = await Promise.all([
				readAccessToken(),
				SecureStore.getItemAsync(REFRESH_TOKEN_KEY),
				readStoredUser(),
			]);

			set({
				accessToken,
				refreshToken,
				user,
				token: accessToken,
				isHydrated: true,
				pendingSignupOnboarding: false,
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

	const clearAuth = async () => {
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

