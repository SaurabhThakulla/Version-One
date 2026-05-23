import axios from "axios";

// ─── Config ──────────────────────────────────────────────────────────────────
const DEFAULT_BASE = "http://localhost:5000";
const baseURL =
    import.meta.env.VITE_API_URL?.trim() ||
    import.meta.env.EXPO_PUBLIC_API_URL?.trim() ||
    DEFAULT_BASE;
const timeout = Number(import.meta.env.VITE_API_TIMEOUT ?? 10000) || 10000;
const contentType =
    import.meta.env.VITE_API_CONTENT_TYPE?.trim() || "application/json";
const authHeader =
    import.meta.env.VITE_API_AUTH_HEADER?.trim() || "Authorization";
const authScheme =
    import.meta.env.VITE_API_AUTH_SCHEME?.trim() || "Bearer";
const tokenKey =
    import.meta.env.VITE_API_TOKEN_KEY?.trim() || "auth_token";
const isDebug = import.meta.env.VITE_API_DEBUG === "true";

// ─── Instance ─────────────────────────────────────────────────────────────────
const api = axios.create({
    baseURL,
    timeout,
    headers: {
        "Content-Type": contentType,
        "ngrok-skip-browser-warning": "true",
    },
});

if (isDebug) {
    console.debug("[api] baseURL=", baseURL, "timeout=", timeout, "contentType=", contentType);
}

// ─── Debug interceptors ───────────────────────────────────────────────────────
if (isDebug) {
    api.interceptors.request.use(
        (config) => {
            const url = `${config.baseURL ?? ""}${config.url ?? ""}`;
            console.debug("[api][req]", config.method, url, config);
            return config;
        },
        (err) => {
            console.error("[api][req][err]", err);
            return Promise.reject(err);
        }
    );

    api.interceptors.response.use(
        (res) => {
            console.debug("[api][res]", res.status, res.config.url, res.data);
            return res;
        },
        (err) => {
            const { config, code, request, response, message } = err || {};
            console.error("[api][res][err]", {
                message,
                code,
                url: config?.url,
                method: config?.method,
                request,
                response,
            });
            return Promise.reject(err);
        }
    );
}

// ─── 401 interceptor — auto-logout on expired/invalid token ──────────────────
// Callback registered by AuthProvider so axios.ts stays decoupled from React
let onUnauthorized: (() => void) | null = null;

export function registerUnauthorizedHandler(handler: () => void) {
    onUnauthorized = handler;
}

api.interceptors.response.use(
    (res) => res,
    (err) => {
        if (axios.isAxiosError(err) && err.response?.status === 401) {
            try {
                window.localStorage.removeItem(tokenKey);
                window.localStorage.removeItem("auth_user");
            } catch {
                // non-browser environment
            }
            onUnauthorized?.(); // triggers logout in AuthContext
        }
        return Promise.reject(err);
    }
);

// ─── Helpers ──────────────────────────────────────────────────────────────────
export function setAuthToken(token: string | null) {
    const common = (api.defaults.headers.common ||= {}) as Record<string, string>;
    if (token) {
        common[authHeader] = `${authScheme} ${token}`;
    } else {
        delete common[authHeader];
    }
}

export function setBaseUrl(url: string | null) {
    api.defaults.baseURL = url || baseURL;
}

// ─── Rehydrate token on load ───────────────────────────────────────────────────
try {
    const stored =
        typeof window !== "undefined" ? window.localStorage.getItem(tokenKey) : null;
    if (stored) setAuthToken(stored);
} catch {
    // ignore non-browser environments
}

export default api;