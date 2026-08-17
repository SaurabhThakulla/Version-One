import { useCallback, useState } from "react";
import * as WebBrowser from "expo-web-browser";

import { PADDLE_MEMBERSHIP_PLAN_IDS } from "../config/paddleMembership";
import type { RevenueCatPeriod, RevenueCatTier } from "../config/revenueCat";
import { refreshSubscriptionAccess } from "../services/subscriptionAccess";
import { useAuthStore } from "../store/authStore";
import {
    useCreateMembershipCheckoutMutation,
    useSyncMembershipCheckoutMutation,
} from "./mutations/useShopMutation";
import { useMembershipCatalogueQuery } from "./queries/useShopQuery";

export type PaddleMembershipPurchaseResult =
    | { status: "authorized" }
    | { status: "pending" };

const createIdempotencyKey = (scope: string) =>
    `${scope}:${Date.now()}:${Math.random().toString(36).slice(2)}`;

/**
 * Android's equivalent of useRevenueCat(). Paddle checkout happens in a
 * browser rather than a native store sheet, so there is no store-provided
 * localized price string or purchase result -- pricing comes straight from
 * the shop API, and completion is confirmed by syncing the known
 * transaction id rather than an SDK callback.
 */
export function usePaddleMembershipCheckout() {
    const userId = useAuthStore((state) => state.user?.id ?? null);
    // Catalogue, not the full shop: this has to work before the user has paid,
    // and GET /shop sits behind the paywall.
    const catalogueQuery = useMembershipCatalogueQuery();
    const createCheckout = useCreateMembershipCheckoutMutation();
    const syncCheckout = useSyncMembershipCheckoutMutation();
    const [isOpeningBrowser, setOpeningBrowser] = useState(false);

    const plans = catalogueQuery.data?.membershipPlans ?? [];

    const planFor = useCallback(
        (tier: RevenueCatTier, period: RevenueCatPeriod) => {
            const planId = PADDLE_MEMBERSHIP_PLAN_IDS[tier][period];
            return plans.find((plan) => plan.id === planId) ?? null;
        },
        [plans]
    );

    const priceFor = useCallback(
        (tier: RevenueCatTier, period: RevenueCatPeriod) => {
            const plan = planFor(tier, period);
            if (!plan) return null;

            try {
                const formatter = new Intl.NumberFormat(undefined, {
                    style: "currency",
                    currency: plan.currency,
                });
                // How many minor units make a major one varies by currency --
                // INR and USD are 100, JPY and KRW are 1. Intl already knows,
                // so ask it rather than hardcoding a divisor of 100.
                const exponent =
                    formatter.resolvedOptions().maximumFractionDigits ?? 2;
                return formatter.format(plan.priceMinor / 10 ** exponent);
            } catch {
                return `${plan.currency} ${(plan.priceMinor / 100).toFixed(2)}`;
            }
        },
        [planFor]
    );

    const purchase = useCallback(
        async (
            tier: RevenueCatTier,
            period: RevenueCatPeriod
        ): Promise<PaddleMembershipPurchaseResult> => {
            if (!userId) {
                throw new Error("Sign in to continue.");
            }

            const plan = planFor(tier, period);
            if (!plan) {
                throw new Error("This plan is not available right now.");
            }

            const checkout = await createCheckout.mutateAsync({
                planId: plan.id,
                idempotencyKey: createIdempotencyKey(`membership:${plan.id}`),
            });

            if (checkout.mode !== "demo") {
                setOpeningBrowser(true);
                try {
                    await WebBrowser.openBrowserAsync(checkout.checkoutUrl);
                } finally {
                    setOpeningBrowser(false);
                }

                const sync = await syncCheckout.mutateAsync(
                    checkout.transactionId
                );
                if (!sync.credited && !sync.alreadyCredited) {
                    return { status: "pending" };
                }
            }

            await refreshSubscriptionAccess(userId, {
                attempts: 5,
                authoritative: true,
            });

            return { status: "authorized" };
        },
        [userId, planFor, createCheckout, syncCheckout]
    );

    return {
        plans,
        planFor,
        priceFor,
        purchase,
        isLoadingPlans: catalogueQuery.isLoading,
        // The buy button disables itself when a plan has no price -- which also
        // happens whenever this query fails, with nothing else distinguishing
        // "still loading" from "will never load". Exposed so the picker can tell
        // the difference and say so, instead of a button that silently does
        // nothing when tapped.
        isPlansError: catalogueQuery.isError,
        refetchPlans: catalogueQuery.refetch,
        isBusy:
            createCheckout.isPending ||
            syncCheckout.isPending ||
            isOpeningBrowser,
    };
}
