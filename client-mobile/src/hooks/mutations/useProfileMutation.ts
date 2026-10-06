import axios from "axios";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
    deleteAccount,
    equipProfileBanner,
    equipProfileFrame,
    ProfileImagePayload,
    removeProfileAvatar,
    updatePrivacy,
    updateProfile,
    updateTutorialProgress,
    type ProfileResponse,
    UpdateProfilePayload,
    uploadProfileAvatar,
    uploadProfileBanner,
} from "../../api/profile";
import { useAuthStore } from "../../store/authStore";
import { queryKeys } from "../queries/queryKeys";
import { loadLocalTutorials, saveLocalTutorials } from "../queries/useCompletedTutorials";

function requireToken(token: string | null) {
    if (!token) {
        throw new Error("Missing auth token");
    }

    return token;
}

function invalidateProfileData(queryClient: ReturnType<typeof useQueryClient>) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
    void queryClient.invalidateQueries({ queryKey: queryKeys.leaderboard });
}

function invalidateProfileCustomization(queryClient: ReturnType<typeof useQueryClient>) {
    invalidateProfileData(queryClient);
    void queryClient.invalidateQueries({ queryKey: queryKeys.profileFrames });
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

/**
 * Marks a tutorial finished (or clears it).
 *
 * Saved on this device first, then on the server. If the server cannot take it
 * (offline, or not yet migrated), the device copy still counts, so the change
 * never fails from the user's side. Caches are updated up front so a tutorial
 * cannot pop up again while the request is in flight.
 */
export function useTutorialProgressMutation() {
    const token = useAuthStore(function (state) {
        return state.accessToken;
    });
    const userId = useAuthStore(function (state) {
        return state.user?.id ?? null;
    });
    const queryClient = useQueryClient();

    const nextList = function (existing: string[], tutorialId: string, completed: boolean) {
        return completed
            ? Array.from(new Set([...existing, tutorialId]))
            : existing.filter(function (id) { return id !== tutorialId; });
    };

    const setProfileList = function (list: (existing: string[]) => string[]) {
        queryClient.setQueryData<ProfileResponse>(queryKeys.profile, function (current) {
            // Only a server that sends the list gets one written back.
            if (!current?.profile?.completedTutorials) return current;
            return {
                ...current,
                profile: {
                    ...current.profile,
                    completedTutorials: list(current.profile.completedTutorials),
                },
            };
        });
    };

    return useMutation({
        mutationFn: async function (input: { tutorialId: string; completed: boolean }) {
            if (userId) {
                const local = nextList(
                    await loadLocalTutorials(userId),
                    input.tutorialId,
                    input.completed
                );
                await saveLocalTutorials(userId, local);
                queryClient.setQueryData(queryKeys.localTutorials(userId), local);
            }

            try {
                const response = await updateTutorialProgress(
                    requireToken(token),
                    input.tutorialId,
                    input.completed
                );
                return response.completedTutorials ?? null;
            } catch (error) {
                // 404: the server predates PATCH /profile/me/tutorials. Expected
                // until it is deployed and migrated, so not worth a warning.
                if (!(axios.isAxiosError(error) && error.response?.status === 404)) {
                    console.warn("[tutorials] server update failed, kept on device:", error);
                }
                return null;
            }
        },
        onMutate: function (input) {
            setProfileList(function (existing) {
                return nextList(existing, input.tutorialId, input.completed);
            });
            if (userId) {
                queryClient.setQueryData<string[]>(
                    queryKeys.localTutorials(userId),
                    function (current) {
                        return nextList(current ?? [], input.tutorialId, input.completed);
                    }
                );
            }
        },
        onSuccess: function (serverList) {
            if (serverList) {
                setProfileList(function () { return serverList; });
            }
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
            invalidateProfileData(queryClient);
        },
    });
}
