import axios, {
	AxiosHeaders,
	type AxiosRequestConfig,
	type InternalAxiosRequestConfig,
} from "axios";

import { useAuthStore } from "../store/authStore";

const fallbackBaseUrl = "https://api.aurax.fit";

const baseURL = process.env.EXPO_PUBLIC_API_URL?.trim() || fallbackBaseUrl;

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
	_skipColdStartRetry?: boolean;
};

/**
 * Request options for calls that block the launch path. The cold-start retry
 * below is worth its wait on a screen the user can already see, but on the
 * splash and the access gate it stacks onto the timeout and turns a dead
 * network into a minute of frozen app.
 */
export type ApiRequestOptions = AxiosRequestConfig & {
	_skipColdStartRetry?: boolean;
};

type RefreshResponse = {
	success?: boolean;
	message?: string;
	accessToken?: string;
	token?: string;
	refreshToken?: string;
};

type ApiErrorPayload = {
	message?: unknown;
	error?: unknown;
};

const DEFAULT_API_ERROR_MESSAGE = "Something went wrong. Please try again.";

const looksLikeTechnicalError = (message: string) =>
	/request failed with status code|network error|timeout of \d+ms exceeded|econn|enotfound|socket hang up|<!doctype|<html|stack trace|^\s*at\s+\S+\s*\(|internal server error|prisma|postgres|mongodb|sqlstate/i.test(
		message
	);

const getSafeServerMessage = (payload: unknown) => {
	if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
		return null;
	}

	const { message, error } = payload as ApiErrorPayload;
	const candidate =
		typeof message === "string"
			? message.trim()
			: typeof error === "string"
				? error.trim()
				: "";

	if (
		candidate.length < 2 ||
		candidate.length > 180 ||
		looksLikeTechnicalError(candidate)
	) {
		return null;
	}

	return candidate;
};

export const getUserFriendlyApiErrorMessage = (
	error: unknown,
	fallback = DEFAULT_API_ERROR_MESSAGE
) => {
	if (!axios.isAxiosError(error)) {
		if (
			error instanceof Error &&
			error.message.trim() &&
			!looksLikeTechnicalError(error.message)
		) {
			return error.message;
		}

		return fallback;
	}

	const status = error.response?.status;
	const serverMessage = getSafeServerMessage(error.response?.data);

	// Validation and conflict responses usually contain a specific, useful
	// message from our API. Server failures never expose backend details.
	if (serverMessage && status !== undefined && status < 500) {
		return serverMessage;
	}

	if (
		error.code === "ECONNABORTED" ||
		error.code === "ETIMEDOUT" ||
		/timeout/i.test(error.message)
	) {
		return "This is taking longer than expected. Please try again.";
	}

	if (!error.response || error.code === "ERR_NETWORK") {
		return "Couldn't connect. Check your internet and try again.";
	}

	switch (status) {
		case 400:
			return "Please check your information and try again.";
		case 401:
			return "Your session expired. Please sign in again.";
		case 403:
			return "You don't have permission to do that.";
		case 404:
			return "We couldn't find what you requested.";
		case 409:
			return "That changed recently. Refresh and try again.";
		case 413:
			return "That file is too large. Choose a smaller file and try again.";
		case 422:
			return "Some information is invalid. Please check it and try again.";
		case 429:
			return "You're doing that too quickly. Wait a moment and try again.";
		default:
			return status !== undefined && status >= 500
				? "Something went wrong on our side. Please try again."
				: fallback;
	}
};

let refreshPromise: Promise<string> | null = null;

const requestTokenRefresh = async () => {
	const { refreshToken, setTokens, clearAuth } = useAuthStore.getState();

	if (!refreshToken) {
		await clearAuth({ expired: true });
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
		// Only the server refusing the token ends the session. A timeout, a lost
		// connection or a server fault says nothing about it.
		const status = axios.isAxiosError(error) ? error.response?.status : undefined;
		if (status === 400 || status === 401) {
			await clearAuth({ expired: true });
		}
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

// Retry idempotent (GET/HEAD) requests on timeout/network/5xx so temporary API
// availability issues recover instead of failing; writes are never auto-retried.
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
	if (
		isIdempotent &&
		looksLikeColdStart &&
		!config._skipColdStartRetry &&
		nextRetry <= MAX_COLD_START_RETRIES
	) {
		config._retryCount = nextRetry;
		await new Promise((resolve) => setTimeout(resolve, 1500 * nextRetry));
		return api(config);
	}

	return Promise.reject(error);
});

api.interceptors.request.use((config) => {
	const { accessToken } = useAuthStore.getState();
	const headers = AxiosHeaders.from(config.headers);
	headers.set("X-Timezone-Offset", String(new Date().getTimezoneOffset()));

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

// Keep transport details such as "Request failed with status code 500" out of
// production UI. Existing screens can safely read either error.message or the
// API response message and receive the same user-friendly text.
api.interceptors.response.use(
	(response) => response,
	(error: unknown) => {
		const friendlyMessage = getUserFriendlyApiErrorMessage(error);

		if (axios.isAxiosError(error)) {
			error.message = friendlyMessage;

			if (
				error.response?.data &&
				typeof error.response.data === "object" &&
				!Array.isArray(error.response.data)
			) {
				error.response.data = {
					...error.response.data,
					message: friendlyMessage,
				};
			}
		}

		return Promise.reject(error);
	}
);

export default api;
