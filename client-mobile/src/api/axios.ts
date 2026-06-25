import axios, {
	AxiosHeaders,
	type InternalAxiosRequestConfig,
} from "axios";
import { Platform } from "react-native";

import { useAuthStore } from "../store/authStore";

const fallbackBaseUrl = Platform.OS === "android"
	? "http://10.0.2.2:5000"
	: "http://localhost:5000";

const baseURL = process.env.EXPO_PUBLIC_API_URL?.trim() || fallbackBaseUrl;
console.log("[api] baseURL:", baseURL);

const api = axios.create({
	baseURL,
	headers: {
		"Content-Type": "application/json",
	}, timeout: 30000,
});

const AUTH_REFRESH_PATH =
	process.env.EXPO_PUBLIC_AUTH_REFRESH_PATH?.trim() || "/auth/refresh";

type ApiRequestConfig = InternalAxiosRequestConfig & {
	_authRetry?: boolean;
	_retryCount?: number;
};

type RefreshResponse = {
	success?: boolean;
	message?: string;
	accessToken?: string;
	token?: string;
	refreshToken?: string;
};

let refreshPromise: Promise<string> | null = null;

const requestTokenRefresh = async () => {
	const { refreshToken, setTokens, clearAuth } = useAuthStore.getState();

	if (!refreshToken) {
		await clearAuth();
		throw new Error("Missing refresh token");
	}

	try {
		const response = await axios.post<RefreshResponse>(
			AUTH_REFRESH_PATH,
			{ refreshToken },
			{
				baseURL,
				timeout: 30000,
				headers: {
					"Content-Type": "application/json",
				},
			}
		);

		const nextAccessToken = response.data.accessToken ?? response.data.token;
		if (!nextAccessToken) {
			throw new Error(response.data.message || "Refresh response missing access token");
		}

		await setTokens({
			accessToken: nextAccessToken,
			refreshToken: response.data.refreshToken,
		});

		return nextAccessToken;
	} catch (error) {
		await clearAuth();
		throw error;
	}
};

const refreshAccessToken = () => {
	if (!refreshPromise) {
		refreshPromise = requestTokenRefresh().finally(() => {
			refreshPromise = null;
		});
	}

	return refreshPromise;
};

// Render's free tier sleeps the backend after idle, so the first request can take
// 30-60s to wake. Retry idempotent (GET/HEAD) requests on timeout/network/5xx so a
// cold start recovers instead of failing; writes are never auto-retried.
const MAX_COLD_START_RETRIES = 2;

api.interceptors.response.use(undefined, async (error) => {
	const config = error?.config as
		| ApiRequestConfig
		| undefined;
	if (!config) return Promise.reject(error);

	const method = (config.method ?? "get").toLowerCase();
	const isIdempotent = method === "get" || method === "head";
	const status = error?.response?.status as number | undefined;
	const looksLikeColdStart =
		error?.code === "ECONNABORTED" ||
		error?.code === "ERR_NETWORK" ||
		status === 502 ||
		status === 503 ||
		status === 504;

	const nextRetry = (config._retryCount ?? 0) + 1;
	if (isIdempotent && looksLikeColdStart && nextRetry <= MAX_COLD_START_RETRIES) {
		config._retryCount = nextRetry;
		await new Promise((resolve) => setTimeout(resolve, 1500 * nextRetry));
		return api(config);
	}

	return Promise.reject(error);
});

api.interceptors.request.use((config) => {
	const { accessToken } = useAuthStore.getState();
	const headers = AxiosHeaders.from(config.headers);

	if (accessToken) {
		headers.set("Authorization", `Bearer ${accessToken}`);
	} else {
		headers.delete("Authorization");
	}

	config.headers = headers;
	return config;
});

api.interceptors.response.use(
	(response) => response,
	async (error) => {
		if (!axios.isAxiosError(error) || error.response?.status !== 401) {
			return Promise.reject(error);
		}

		const config = error.config as ApiRequestConfig | undefined;
		if (!config || config._authRetry || config.url?.includes(AUTH_REFRESH_PATH)) {
			return Promise.reject(error);
		}

		const { accessToken, refreshToken } = useAuthStore.getState();
		if (!accessToken && !refreshToken) {
			return Promise.reject(error);
		}

		try {
			config._authRetry = true;
			const nextAccessToken = await refreshAccessToken();
			const headers = AxiosHeaders.from(config.headers);
			headers.set("Authorization", `Bearer ${nextAccessToken}`);
			config.headers = headers;
			return api(config);
		} catch {
			return Promise.reject(error);
		}
	}
);

export default api;
