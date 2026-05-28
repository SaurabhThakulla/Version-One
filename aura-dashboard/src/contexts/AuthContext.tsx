/* eslint-disable react-refresh/only-export-components */
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useState,
} from "react";

import type { ReactNode } from "react";

import api, { setAuthToken } from "@/api/axios";

type AuthRole = "admin" | "premium" | "freemium";

// ─── Constants ───────────────────────────────────────────────────────────────
const TOKEN_KEY = import.meta.env.VITE_API_TOKEN_KEY?.trim() || "auth_token";
const USER_KEY = "auth_user"; // unified — no more hardcoded string scattered around

// ─── Types ───────────────────────────────────────────────────────────────────
type LoginPayload = {
    email: string;
    password: string;
};

type AuthUser = {
    id: string;
    username: string;
    email: string;
    role?: AuthRole;
};

type AuthContextType = {
    isAuthenticated: boolean;
    isLoading: boolean;
    user: AuthUser | null;
    login: (payload: LoginPayload) => Promise<void>;
    logout: () => void;
};

// ─── Helpers ─────────────────────────────────────────────────────────────────
function readStoredUser(): AuthUser | null {
    try {
        const stored = window.localStorage.getItem(USER_KEY);
        return stored ? (JSON.parse(stored) as AuthUser) : null;
    } catch {
        return null;
    }
}

function clearStorage() {
    window.localStorage.removeItem(TOKEN_KEY);
    window.localStorage.removeItem(USER_KEY);
}

// ─── Context ─────────────────────────────────────────────────────────────────
const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
    // Single source of truth — isAuthenticated is derived from user below
    const [user, setUser] = useState<AuthUser | null>(() => readStoredUser());
    const [isLoading, setIsLoading] = useState<boolean>(() => {
        // Start in loading state if a token exists, so we can validate it
        try {
            return Boolean(window.localStorage.getItem(TOKEN_KEY));
        } catch {
            return false;
        }
    });

    // Derived — eliminates the state drift between user and isAuthenticated
    const isAuthenticated = user !== null;

    // ── Validate stored token on mount ────────────────────────────────────────
    useEffect(() => {
        const token = window.localStorage.getItem(TOKEN_KEY);

        if (!token) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setIsLoading(false);
            return;
        }

        // Just rehydrate from storage — skip server validation until /me exists
        setAuthToken(token);
        setIsLoading(false); // ← no /me call, trust the stored token
    }, []); // runs once on mount

    // ── login ─────────────────────────────────────────────────────────────────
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
            window.localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
            setAuthToken(token);
            setUser(nextUser);
        } catch (err: unknown) {
            // Normalize the error so callers always get a plain Error with a message
            if (err instanceof Error && err.message === "Invalid login response from server") {
                throw err;
            }

            // Axios errors
            const axiosMessage =
                (err as { response?: { data?: { message?: string } } })?.response?.data
                    ?.message;

            // eslint-disable-next-line preserve-caught-error
            throw new Error(axiosMessage ?? "Login failed. Please try again.");
        } finally {
            setIsLoading(false);
        }
    }, []);

    // ── logout ────────────────────────────────────────────────────────────────
    const logout = useCallback(() => {
        clearStorage();
        setAuthToken(null);
        setUser(null);
    }, []);

    return (
        <AuthContext.Provider
            value={{ isAuthenticated, isLoading, user, login, logout }}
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
