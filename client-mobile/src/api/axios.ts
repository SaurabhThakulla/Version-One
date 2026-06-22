import axios, { type InternalAxiosRequestConfig } from "axios";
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

let isClearingAuth = false;

// Render's free tier sleeps the backend after idle, so the first request can take
// 30-60s to wake. Retry idempotent (GET/HEAD) requests on timeout/network/5xx so a
// cold start recovers instead of failing; writes are never auto-retried.
const MAX_COLD_START_RETRIES = 2;

api.interceptors.response.use(undefined, async (error) => {
	const config = error?.config as
		| (InternalAxiosRequestConfig & { _retryCount?: number })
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
	const token = useAuthStore.getState().token;

	if (token) {
		config.headers.Authorization = `Bearer ${token}`;
	} else {
		delete config.headers.Authorization;
	}

	return config;
});

api.interceptors.response.use(
	(response) => response,
	async (error) => {
		if (axios.isAxiosError(error) && error.response?.status === 401) {
			const { token, clearToken } = useAuthStore.getState();

			if (token && !isClearingAuth) {
				isClearingAuth = true;

				try {
					await clearToken();
				} finally {
					isClearingAuth = false;
				}
			}
		}

		return Promise.reject(error);
	}
);

export default api;
