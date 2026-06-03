import axios from "axios";
import { Platform } from "react-native";

import { useAuthStore } from "../store/authStore";

const fallbackBaseUrl = Platform.OS === "android"
	? "http://10.0.2.2:4000"
	: "http://localhost:4000";

const api = axios.create({
	baseURL: process.env.EXPO_PUBLIC_API_URL?.trim() || fallbackBaseUrl,
	headers: {
		"Content-Type": "application/json",
		"ngrok-skip-browser-warning": "true",
	}, timeout: 10000,
});

let isClearingAuth = false;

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
