import { useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "axios";

import {
    buyProfileFrame,
    claimAdReward,
    claimXpReward,
    createAdRewardSession,
    createMembershipCheckout,
    createUpiOrder,
    MembershipCheckoutSyncResponse,
    ProfileFrameMutationResponse,
    purchaseMembershipWithCoins,
    purchaseBanner,
    ShopMutationResponse,
    syncMembershipCheckout,
} from "../../api/shop";
import type { ProfileResponse } from "../../api/profile";
import { useAuthStore } from "../../store/authStore";
import { queryKeys } from "../queries/queryKeys";

function requireToken(token: string | null) {
    if (!token) {
        throw new Error("Missing auth token");
    }

    return token;
}

function updateShopCache(
    queryClient: ReturnType<typeof useQueryClient>,
    response: ShopMutationResponse
) {
    queryClient.setQueryData(queryKeys.shop, response);
}

function updateProfileFramesCache(
    queryClient: ReturnType<typeof useQueryClient>,
    response: ProfileFrameMutationResponse
) {
    queryClient.setQueryData(queryKeys.profileFrames, response);
    void queryClient.invalidateQueries({ queryKey: queryKeys.shop });
}

const retryTransientFailure = (failureCount: number, error: unknown) => {
    if (failureCount >= 2) {
        return false;
    }

    return (
        !axios.isAxiosError(error) ||
        !error.response ||
        error.response.status >= 500
    );
};

export function useClaimAdRewardMutation() {
    const token = useAuthStore((state) => state.accessToken);
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (idempotencyKey: string) =>
            claimAdReward(requireToken(token), idempotencyKey),
        onSuccess: (response) => updateShopCache(queryClient, response),
        retry: retryTransientFailure,
    });
}

export function useCreateAdRewardSessionMutation() {
    const token = useAuthStore((state) => state.accessToken);

    return useMutation({
        mutationFn: () => createAdRewardSession(requireToken(token)),
        retry: retryTransientFailure,
    });
}

export function useClaimXpRewardMutation() {
    const token = useAuthStore((state) => state.accessToken);
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({
            level,
            idempotencyKey,
        }: {
            level: number;
            idempotencyKey: string;
        }) => claimXpReward(requireToken(token), level, idempotencyKey),
        onSuccess: (response) => updateShopCache(queryClient, response),
        retry: retryTransientFailure,
    });
}

export function usePurchaseBannerMutation() {
    const token = useAuthStore((state) => state.accessToken);
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({
            bannerId,
            idempotencyKey,
        }: {
            bannerId: string;
            idempotencyKey: string;
        }) => purchaseBanner(requireToken(token), bannerId, idempotencyKey),
        onSuccess: (response) => updateShopCache(queryClient, response),
    });
}

export function useCreateUpiOrderMutation() {
    const token = useAuthStore((state) => state.accessToken);

    return useMutation({
        mutationFn: (planId: string) => createUpiOrder(requireToken(token), planId),
    });
}

export function usePurchaseMembershipMutation() {
    const token = useAuthStore((state) => state.accessToken);
    const user = useAuthStore((state) => state.user);
    const setUser = useAuthStore((state) => state.setUser);
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({
            planId,
            idempotencyKey,
        }: {
            planId: string;
            idempotencyKey: string;
        }) =>
            purchaseMembershipWithCoins(
                requireToken(token),
                planId,
                idempotencyKey
            ),
        onSuccess: async (response) => {
            updateShopCache(queryClient, response);
            queryClient.setQueryData<ProfileResponse>(
                queryKeys.profile,
                (current) =>
                    current
                        ? {
                              ...current,
                              profile: {
                                  ...current.profile,
                                  role: response.shop.userRole,
                              },
                          }
                        : current
            );

            if (user && user.role !== response.shop.userRole) {
                await setUser({
                    ...user,
                    role: response.shop.userRole,
                });
            }
        },
    });
}

export function useCreateMembershipCheckoutMutation() {
    const token = useAuthStore((state) => state.accessToken);

    return useMutation({
        mutationFn: ({
            planId,
            idempotencyKey,
        }: {
            planId: string;
            idempotencyKey: string;
        }) =>
            createMembershipCheckout(
                requireToken(token),
                planId,
                idempotencyKey
            ),
    });
}

export function useSyncMembershipCheckoutMutation() {
    const token = useAuthStore((state) => state.accessToken);
    const user = useAuthStore((state) => state.user);
    const setUser = useAuthStore((state) => state.setUser);
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (transactionId: string) =>
            syncMembershipCheckout(requireToken(token), transactionId),
        onSuccess: async (response: MembershipCheckoutSyncResponse) => {
            queryClient.setQueryData(queryKeys.shop, {
                success: response.success,
                shop: response.shop,
            });
            // The catalogue carries userRole too, and a purchase just changed it.
            await queryClient.invalidateQueries({
                queryKey: queryKeys.membershipCatalogue,
            });
            queryClient.setQueryData<ProfileResponse>(
                queryKeys.profile,
                (current) =>
                    current
                        ? {
                              ...current,
                              profile: {
                                  ...current.profile,
                                  role: response.shop.userRole,
                              },
                          }
                        : current
            );

            if (user && user.role !== response.shop.userRole) {
                await setUser({
                    ...user,
                    role: response.shop.userRole,
                });
            }
        },
    });
}

export function useBuyProfileFrameMutation() {
    const token = useAuthStore((state) => state.accessToken);
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (frameId: string) =>
            buyProfileFrame(requireToken(token), frameId),
        onSuccess: (response) => updateProfileFramesCache(queryClient, response),
    });
}
