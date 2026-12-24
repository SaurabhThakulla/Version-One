import { useCallback, useMemo, useState } from "react";
import * as WebBrowser from "expo-web-browser";

import {
    buildFixedPlanPriceDisplay,
    type PlanPriceDisplay,
} from "../config/membershipPromo";
import { PADDLE_MEMBERSHIP_PLAN_IDS } from "../config/paddleMembership";
import {
    NEPAL_PRICES,
    NEPAL_PRICING_URL,
    getPricingRegion,
} from "../config/pricingRegion";
import type { RevenueCatPeriod, RevenueCatTier } from "../config/revenueCat";
import { refreshSubscriptionAccess } from "../services/subscriptionAccess";
import { useAuthStore } from "../store/authStore";
import { useUpiPaymentStore } from "../store/upiPaymentStore";
import {
    useCreateMembershipCheckoutMutation,
    useCreateUpiOrderMutation,
    useSyncMembershipCheckoutMutation,
} from "./mutations/useShopMutation";
import { useMembershipCatalogueQuery } from "./queries/useShopQuery";

export type PaddleMembershipPurchaseResult =
    | { status: "authorized" }
    | { status: "pending" }
    // Nepal: payment happens on aurax.fit, so there is nothing to confirm here.
    | { status: "redirected" };

const createIdempotencyKey = (scope: string) =>
    `${scope}:${Date.now()}:${Math.random().toString(36).slice(2)}`;

/**
 * Android's equivalent of useRevenueCat(). Buyers in India pay by UPI in
 * UpiPaymentSheet; everyone else (Nepal aside) pays through Paddle. Paddle checkout happens in a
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
    const createUpiOrder = useCreateUpiOrderMutation();
    const syncCheckout = useSyncMembershipCheckoutMutation();
    const [isOpeningBrowser, setOpeningBrowser] = useState(false);

    const region = useMemo(getPricingRegion, []);
    const cataloguePlans = catalogueQuery.data?.membershipPlans;
    // India never sees Paddle's price: a plan with no UPI price is not sold there.
    const plans = useMemo(
        () =>
            region === "india"
                ? (cataloguePlans ?? []).flatMap((plan) =>
                      plan.upiPriceMinor
                          ? [{ ...plan, priceMinor: plan.upiPriceMinor, currency: "INR" }]
                          : []
                  )
                : cataloguePlans ?? [],
        [cataloguePlans, region]
    );

    const planFor = useCallback(
        (tier: RevenueCatTier, period: RevenueCatPeriod) => {
            const planId = PADDLE_MEMBERSHIP_PLAN_IDS[tier][period];
            return plans.find((plan) => plan.id === planId) ?? null;
        },
        [plans]
    );

    // Outside India the catalogue should carry Paddle's price for the buyer's
    // country. An INR price there means the server fell back to the stored
    // amount (Paddle unreachable) -- showing it would advertise rupees while
    // Paddle charges the local price, so treat the plan as unavailable.
    const sellablePlanFor = useCallback(
        (tier: RevenueCatTier, period: RevenueCatPeriod) => {
            const plan = planFor(tier, period);
            if (!plan) return null;
            if (region === "international" && plan.currency === "INR") return null;
            return plan;
        },
        [planFor, region]
    );

    // Every region shows the same card shape; only where the numbers come from
    // differs. Paddle prices auto-renew; Nepal's aurax.fit checkout is its own.
    const displayFor = useCallback(
        (tier: RevenueCatTier, period: RevenueCatPeriod): PlanPriceDisplay | null => {
            const months = period === "yearly" ? 12 : 1;
            if (region === "nepal") {
                return buildFixedPlanPriceDisplay(
                    NEPAL_PRICES.amountMinor[period],
                    NEPAL_PRICES.currency,
                    months
                );
            }
            const plan = sellablePlanFor(tier, period);
            if (!plan) return null;
            const display = buildFixedPlanPriceDisplay(
                plan.priceMinor,
                plan.currency,
                months,
                region === "international"
            );
            // UPI never charges again by itself.
            return region === "india"
                ? { ...display, billingNote: `One payment, lasts ${plan.durationDays} days` }
                : display;
        },
        [region, sellablePlanFor]
    );

    // The raw amount behind displayFor, for comparing the two plans.
    const amountFor = useCallback(
        (
            tier: RevenueCatTier,
            period: RevenueCatPeriod
        ): { amountMinor: number; currency: string } | null => {
            if (region === "nepal") {
                return {
                    amountMinor: NEPAL_PRICES.amountMinor[period],
                    currency: NEPAL_PRICES.currency,
                };
            }
            const plan = sellablePlanFor(tier, period);
            return plan
                ? { amountMinor: plan.priceMinor, currency: plan.currency }
                : null;
        },
        [region, sellablePlanFor]
    );

    const priceFor = useCallback(
        (tier: RevenueCatTier, period: RevenueCatPeriod) =>
            displayFor(tier, period)?.price ?? null,
        [displayFor]
    );

    const purchase = useCallback(
        async (
            tier: RevenueCatTier,
            period: RevenueCatPeriod
        ): Promise<PaddleMembershipPurchaseResult> => {
            if (!userId) {
                throw new Error("Sign in to continue.");
            }

            if (region === "nepal") {
                setOpeningBrowser(true);
                try {
                    await WebBrowser.openBrowserAsync(NEPAL_PRICING_URL);
                } finally {
                    setOpeningBrowser(false);
                }
                return { status: "redirected" };
            }

            const plan = sellablePlanFor(tier, period);
            if (!plan) {
                throw new Error("This plan is not available right now.");
            }

            if (region === "india") {
                const order = await createUpiOrder.mutateAsync(plan.id);
                if (!(await useUpiPaymentStore.getState().pay(order))) {
                    return { status: "pending" };
                }
                await refreshSubscriptionAccess(userId, { attempts: 5, authoritative: true });
                return { status: "authorized" };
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
        [userId, region, sellablePlanFor, createCheckout, createUpiOrder, syncCheckout]
    );

    return {
        region,
        plans,
        planFor,
        priceFor,
        displayFor,
        amountFor,
        purchase,
        // Nepal never touches the catalogue (checkout is on aurax.fit), so a
        // failed or slow fetch must not block its button.
        isLoadingPlans: region !== "nepal" && catalogueQuery.isLoading,
        // The buy button disables itself when a plan has no price -- which also
        // happens whenever this query fails, with nothing else distinguishing
        // "still loading" from "will never load". Exposed so the picker can tell
        // the difference and say so, instead of a button that silently does
        // nothing when tapped.
        isPlansError: region !== "nepal" && catalogueQuery.isError,
        refetchPlans: catalogueQuery.refetch,
        isBusy:
            createCheckout.isPending ||
            createUpiOrder.isPending ||
            syncCheckout.isPending ||
            isOpeningBrowser,
    };
}
