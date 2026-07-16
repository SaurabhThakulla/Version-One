import { useMutation, useQueryClient } from "@tanstack/react-query";

import { deletePost, editPost, PostPayload, updateWorkoutPostCaption } from "../../api/posts";
import {
    deleteAccount,
    equipProfileBanner,
    equipProfileFrame,
    ProfileImagePayload,
    removeProfileAvatar,
    updatePrivacy,
    updateProfile,
    UpdateProfilePayload,
    uploadProfileAvatar,
    uploadProfileBanner,
} from "../../api/profile";
import { useAuthStore } from "../../store/authStore";
import { queryKeys } from "../queries/queryKeys";

function requireToken(token: string | null) {
    if (!token) {
        throw new Error("Missing auth token");
    }

    return token;
}

function invalidateProfilePostData(queryClient: ReturnType<typeof useQueryClient>) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
    void queryClient.invalidateQueries({ queryKey: queryKeys.leaderboard });
    void queryClient.invalidateQueries({ queryKey: queryKeys.posts });
}

function invalidateProfileCustomization(queryClient: ReturnType<typeof useQueryClient>) {
    invalidateProfilePostData(queryClient);
    void queryClient.invalidateQueries({ queryKey: queryKeys.profileFrames });
}

export function useEditProfilePostMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: { postId: string; data: PostPayload }) {
            return editPost(requireToken(token), payload.postId, payload.data);
        },
        onSuccess: function () {
            invalidateProfilePostData(queryClient);
        },
    });
}

export function useEditWorkoutCaptionMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: { postId: string; caption: string }) {
            return updateWorkoutPostCaption(requireToken(token), payload.postId, payload.caption);
        },
        onSuccess: function () {
            invalidateProfilePostData(queryClient);
        },
    });
}

export function useDeleteProfilePostMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (postId: string) {
            return deletePost(requireToken(token), postId);
        },
        onSuccess: function () {
            invalidateProfilePostData(queryClient);
        },
    });
}

export function useDeleteAccountMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });

    return useMutation({
        mutationFn: function () {
            return deleteAccount(requireToken(token));
        },
    });
}

export function useUpdatePrivacyMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (isPrivate: boolean) {
            return updatePrivacy(requireToken(token), isPrivate);
        },
        onSuccess: function () {
            void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
        },
    });
}

export function useUpdateProfileMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const user = useAuthStore(function (state) {
        return state.user;
    });
    const setUser = useAuthStore(function (state) {
        return state.setUser;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: UpdateProfilePayload) {
            return updateProfile(requireToken(token), payload);
        },
        onSuccess: async function (response) {
            void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
            void queryClient.invalidateQueries({ queryKey: queryKeys.leaderboard });

            if (user) {
                await setUser({
                    ...user,
                    username: response.user.username,
                    email: response.user.email,
                    role: response.user.role,
                });
            }
        },
    });
}

export function useUploadProfileAvatarMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: ProfileImagePayload) {
            return uploadProfileAvatar(requireToken(token), payload);
        },
        onSuccess: function () {
            invalidateProfileCustomization(queryClient);
        },
    });
}

export function useRemoveProfileAvatarMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function () {
            return removeProfileAvatar(requireToken(token));
        },
        onSuccess: function () {
            invalidateProfileCustomization(queryClient);
        },
    });
}

export function useUploadProfileBannerMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (payload: ProfileImagePayload) {
            return uploadProfileBanner(requireToken(token), payload);
        },
        onSuccess: function () {
            invalidateProfileCustomization(queryClient);
        },
    });
}

export function useEquipProfileFrameMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (frameId: string | null) {
            return equipProfileFrame(requireToken(token), frameId);
        },
        onSuccess: function () {
            invalidateProfileCustomization(queryClient);
        },
    });
}

export function useEquipProfileBannerMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: function (bannerId: string | null) {
            return equipProfileBanner(requireToken(token), bannerId);
        },
        onSuccess: function () {
            invalidateProfilePostData(queryClient);
        },
    });
}
