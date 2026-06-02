import * as SecureStore from "expo-secure-store";
import { create } from "zustand";

import type { UserRole } from "../types/user";

const TOKEN_KEY = process.env.EXPO_PUBLIC_TOKEN_KEY?.trim() || "auth_token";
const USER_KEY = process.env.EXPO_PUBLIC_USER_KEY?.trim() || "auth_user";

export type User = {
	id: string;
	username: string;
	email: string;
	level?: number;
	role?: UserRole;
};

type AuthState = {
	token: string | null;
	user: User | null;
	isHydrated: boolean;
	setToken: (token: string) => Promise<void>;
	setUser: (user: User) => Promise<void>;
	hydrateToken: () => Promise<void>;
	clearToken: () => Promise<void>;
};

export const useAuthStore = create<AuthState>((set) => ({
	token: null,
	user: null,
	isHydrated: false,
	setToken: async (token) => {
		try {
			await SecureStore.setItemAsync(TOKEN_KEY, token);
		} catch (err) {
			// Fail gracefully — still update in-memory state so UI can proceed.
			// eslint-disable-next-line no-console
			console.warn("SecureStore.setItemAsync failed:", err);
		} finally {
			set({ token, isHydrated: true });
		}
	},
	setUser: async (user) => {
		try {
			await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
		} catch (err) {
			// eslint-disable-next-line no-console
			console.warn("SecureStore.setItemAsync (user) failed:", err);
		} finally {
			set({ user });
		}
	},
	hydrateToken: async () => {
		try {
			const token = await SecureStore.getItemAsync(TOKEN_KEY);
			const userJson = await SecureStore.getItemAsync(USER_KEY);
			const user = userJson ? JSON.parse(userJson) : null;
			set({ token, user, isHydrated: true });
		} catch (err) {
			// If SecureStore fails or hangs, ensure app still becomes ready.
			// eslint-disable-next-line no-console
			console.warn("SecureStore.getItemAsync failed:", err);
			set({ token: null, user: null, isHydrated: true });
		}
	},
	clearToken: async () => {
		try {
			await SecureStore.deleteItemAsync(TOKEN_KEY);
			await SecureStore.deleteItemAsync(USER_KEY);
		} catch (err) {
			// eslint-disable-next-line no-console
			console.warn("SecureStore.deleteItemAsync failed:", err);
		} finally {
			set({ token: null, user: null, isHydrated: true });
		}
	},
}));
