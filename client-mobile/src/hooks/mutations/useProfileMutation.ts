import { useMutation, useQueryClient } from "@tanstack/react-query";

import { deletePost, editPost, PostPayload } from "../../api/posts";
import { updatePrivacy } from "../../api/profile";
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
    void queryClient.invalidateQueries({ queryKey: queryKeys.posts });
}

export function useEditProfilePostMutation() {
    const token = useAuthStore(function (state) {
        return state.token;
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

export function useDeleteProfilePostMutation() {
    const token = useAuthStore(function (state) {
        return state.token;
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

export function useUpdatePrivacyMutation() {
    const token = useAuthStore(function (state) {
        return state.token;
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
