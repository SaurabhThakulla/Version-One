import api from "./axios";

import type { UserRole } from "../types/user";

export type User = {
	id: string;
	username: string;
	email: string;
	level?: number;
	role?: UserRole;
};

export type SignupPayload = {
	username: string;
	email: string;
	password: string;
};

export type LoginPayload = {
	email: string;
	password: string;
};

export type AuthResponse = {
	success: boolean;
	message: string;
	token?: string;
	user?: User;
};


export const login = async (data: { email: string; password: string }) => {
	const response = await api.post<AuthResponse>("/login", data);
	return response.data;
};

export const signup = async (data: { username: string; email: string; password: string }) => {
	const response = await api.post<AuthResponse>("/signup", data);
	return response.data;
};

export const googleLogin = async (data: { accessToken: string } | { idToken: string }) => {
	const response = await api.post<AuthResponse>("/auth/google", data);
	return response.data;
};
