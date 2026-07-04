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
	accessToken?: string;
	refreshToken?: string;
	token?: string;
	user?: User;
	onboardingCompleted?: boolean;
};

export const getAuthAccessToken = (response: AuthResponse) =>
	response.accessToken ?? response.token ?? null;

export const login = async (data: { email: string; password: string }) => {
	const response = await api.post<AuthResponse>("/login", data);
	return response.data;
};

export const signup = async (data: { username: string; email: string; password: string; otp: string }) => {
	const response = await api.post<AuthResponse>("/signup", data);
	return response.data;
};

export const sendSignupOtp = async (email: string): Promise<{ success: boolean; message: string }> => {
	const response = await api.post<{ success: boolean; message: string }>("/auth/signup/send-otp", { email });
	return response.data;
};

export const googleLogin = async (data: { accessToken: string } | { idToken: string }) => {
	const response = await api.post<AuthResponse>("/auth/google", data);
	return response.data;
};

export type ForgotPasswordResponse = { success: boolean; message: string };
export type VerifyOtpResponse = { success: boolean; message: string; resetToken?: string };
export type ResetPasswordResponse = { success: boolean; message: string };

export const forgotPassword = async (email: string): Promise<ForgotPasswordResponse> => {
	const response = await api.post<ForgotPasswordResponse>("/auth/forgot-password", { email });
	return response.data;
};

export const verifyResetOtp = async (email: string, otp: string): Promise<VerifyOtpResponse> => {
	const response = await api.post<VerifyOtpResponse>("/auth/verify-otp", { email, otp });
	return response.data;
};

export const resetPassword = async (resetToken: string, newPassword: string): Promise<ResetPasswordResponse> => {
	const response = await api.post<ResetPasswordResponse>("/auth/reset-password", { resetToken, newPassword });
	return response.data;
};
