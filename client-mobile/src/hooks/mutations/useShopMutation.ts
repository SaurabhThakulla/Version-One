import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
    claimAdReward,
    createMembershipOrder,
    purchaseBanner,
    ShopMutationResponse,
} from "../../api/shop";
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

export function useClaimAdRewardMutation() {
    const token = useAuthStore((state) => state.token);
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (idempotencyKey: string) =>
            claimAdReward(requireToken(token), idempotencyKey),
        onSuccess: (response) => updateShopCache(queryClient, response),
    });
}

export function usePurchaseBannerMutation() {
    const token = useAuthStore((state) => state.token);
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

export function useCreateMembershipOrderMutation() {
    const token = useAuthStore((state) => state.token);

    return useMutation({
        mutationFn: ({
            planId,
            idempotencyKey,
        }: {
            planId: string;
            idempotencyKey: string;
        }) => createMembershipOrder(requireToken(token), planId, idempotencyKey),
    });
}
