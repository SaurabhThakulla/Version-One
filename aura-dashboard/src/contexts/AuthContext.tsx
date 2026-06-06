/* eslint-disable react-refresh/only-export-components */
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useState,
} from "react";

import type { ReactNode } from "react";

import api, {
    registerUnauthorizedHandler,
    setAuthToken,
} from "@/api/axios";

export type AuthRole = "admin" | "premium" | "freemium";

const TOKEN_KEY = import.meta.env.VITE_API_TOKEN_KEY?.trim() || "auth_token";
const USER_KEY = "auth_user";
const AUTH_VERSION_KEY = "auth_version";
const AUTH_VERSION = "2";

type LoginPayload = {
    email: string;
    password: string;
};

export type AuthUser = {
    id: string;
    username: string;
    email: string;
    role: AuthRole;
};

type AuthContextType = {
    isAuthenticated: boolean;
    isLoading: boolean;
    user: AuthUser | null;
    login: (payload: LoginPayload) => Promise<void>;
    logout: () => void;
    refreshUser: () => Promise<AuthUser | null>;
    updateUser: (user: AuthUser) => void;
};

function readStoredUser(): AuthUser | null {
    try {
        if (!window.localStorage.getItem(TOKEN_KEY)) {
            return null;
        }
        if (window.localStorage.getItem(AUTH_VERSION_KEY) !== AUTH_VERSION) {
            return null;
        }
        const stored = window.localStorage.getItem(USER_KEY);
        return stored ? (JSON.parse(stored) as AuthUser) : null;
    } catch {
        return null;
    }
}

function clearStorage() {
    window.localStorage.removeItem(TOKEN_KEY);
    window.localStorage.removeItem(USER_KEY);
    window.localStorage.removeItem(AUTH_VERSION_KEY);
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<AuthUser | null>(() => readStoredUser());
    const [isLoading, setIsLoading] = useState<boolean>(() => {
        try {
            return Boolean(window.localStorage.getItem(TOKEN_KEY));
        } catch {
            return false;
        }
    });

    const updateUser = useCallback((nextUser: AuthUser) => {
        window.localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
        window.localStorage.setItem(AUTH_VERSION_KEY, AUTH_VERSION);
        setUser(nextUser);
    }, []);

    const logout = useCallback(() => {
        clearStorage();
        setAuthToken(null);
        setUser(null);
        setIsLoading(false);
    }, []);

    const refreshUser = useCallback(async () => {
        const response = await api.get<{
            success: boolean;
            profile: AuthUser;
        }>("/profile/me");
        const profile = response.data.profile;
        const nextUser: AuthUser = {
            id: profile.id,
            username: profile.username,
            email: profile.email,
            role: profile.role,
        };
        updateUser(nextUser);
        return nextUser;
    }, [updateUser]);

    useEffect(() => {
        registerUnauthorizedHandler(logout);
        return () => registerUnauthorizedHandler(() => {});
    }, [logout]);

    useEffect(() => {
        const token = window.localStorage.getItem(TOKEN_KEY);
        if (!token) {
            return;
        }

        setAuthToken(token);
        const refreshSession = () => {
            refreshUser()
                .catch(() => logout())
                .finally(() => setIsLoading(false));
        };
        const timeout = window.setTimeout(refreshSession, 0);
        window.addEventListener("focus", refreshSession);
        return () => {
            window.clearTimeout(timeout);
            window.removeEventListener("focus", refreshSession);
        };
    }, [logout, refreshUser]);

    const login = useCallback(async ({ email, password }: LoginPayload) => {
        setIsLoading(true);
        try {
            const response = await api.post<{ token: string; user: AuthUser }>(
                "/login",
                { email, password }
            );

            const token = response.data?.token;
            const nextUser = response.data?.user;
            if (!token || !nextUser) {
                throw new Error("Invalid login response from server");
            }

            window.localStorage.setItem(TOKEN_KEY, token);
            setAuthToken(token);
            updateUser(nextUser);
        } catch (error: unknown) {
            if (
                error instanceof Error &&
                error.message === "Invalid login response from server"
            ) {
                throw error;
            }

            const message = (
                error as { response?: { data?: { message?: string } } }
            )?.response?.data?.message;
            // eslint-disable-next-line preserve-caught-error
            throw new Error(message ?? "Login failed. Please try again.");
        } finally {
            setIsLoading(false);
        }
    }, [updateUser]);

    return (
        <AuthContext.Provider
            value={{
                isAuthenticated: user !== null,
                isLoading,
                user,
                login,
                logout,
                refreshUser,
                updateUser,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error("useAuth must be used within AuthProvider");
    }
    return context;
}
