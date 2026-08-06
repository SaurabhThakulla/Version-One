import { useCallback } from "react";

import { REVENUECAT_ENTITLEMENT_IDENTIFIERS } from "../config/revenueCat";
import {
    getActiveRevenueCatTier,
    getPreferredRevenueCatOffering,
    getRevenueCatCustomerInfo,
    getRevenueCatOfferings,
    hasActiveRevenueCatPaidEntitlement,
    hasActiveRevenueCatPremiumEntitlement,
    hasActiveRevenueCatStarterEntitlement,
    hasRevenueCatPurchaseHistory,
    hasRevenueCatStarterAccess,
    normalizeRevenueCatError,
    PAYWALL_RESULT,
    presentRevenueCatCustomerCenter,
    presentRevenueCatPaywall,
    presentRevenueCatPaywallIfNeeded,
    purchaseRevenueCatPlan,
    restoreRevenueCatPurchases,
    isRevenueCatCustomerCenterSupported,
    type CustomerInfo,
    RevenueCatOperationError,
    type RevenueCatPeriod,
    type RevenueCatPlan,
    type RevenueCatPurchaseResult,
    type RevenueCatTier,
} from "../services/revenueCat";
import { useSubscriptionStore } from "../store/subscriptionStore";

type RevenueCatIdentityContext = {
    appUserID: string;
    identityRevision: number;
};

function requireRevenueCatIdentity(): RevenueCatIdentityContext {
    const store = useSubscriptionStore.getState();
    if (
        !store.appUserID ||
        store.syncedAppUserID !== store.appUserID ||
        store.isInitializing
    ) {
        throw new RevenueCatOperationError(
            "Your subscription account is still loading. Please wait a moment and try again.",
            "busy"
        );
    }

    return {
        appUserID: store.appUserID,
        identityRevision: store.identityRevision,
    };
}

function isCurrentRevenueCatIdentity(context: RevenueCatIdentityContext) {
    const store = useSubscriptionStore.getState();
    return (
        store.appUserID === context.appUserID &&
        store.syncedAppUserID === context.appUserID &&
        store.identityRevision === context.identityRevision
    );
}

function assertCurrentRevenueCatIdentity(context: RevenueCatIdentityContext) {
    if (!isCurrentRevenueCatIdentity(context)) {
        throw new RevenueCatOperationError(
            "The signed-in account changed during this subscription operation.",
            "busy"
        );
    }
}

let refreshOperationCount = 0;
let interactiveOperationToken: symbol | null = null;

function beginRefreshOperation() {
    refreshOperationCount += 1;
    useSubscriptionStore.getState().setRefreshing(true);
}

function endRefreshOperation() {
    refreshOperationCount = Math.max(0, refreshOperationCount - 1);
    if (refreshOperationCount === 0) {
        useSubscriptionStore.getState().setRefreshing(false);
    }
}

function beginInteractiveOperation() {
    if (interactiveOperationToken) {
        throw new RevenueCatOperationError(
            "Another subscription operation is already in progress.",
            "busy"
        );
    }

    const token = Symbol("RevenueCat hook operation");
    interactiveOperationToken = token;
    return token;
}

function endInteractiveOperation(token: symbol) {
    if (interactiveOperationToken === token) {
        interactiveOperationToken = null;
    }
}

export function useRevenueCat() {
    const state = useSubscriptionStore();

    const refresh = useCallback(async () => {
        const identity = requireRevenueCatIdentity();
        const store = useSubscriptionStore.getState();
        beginRefreshOperation();
        store.setError(null);

        try {
            const customerInfo = await getRevenueCatCustomerInfo(identity.appUserID);
            if (isCurrentRevenueCatIdentity(identity)) {
                useSubscriptionStore.getState().setCustomerInfo(customerInfo);
            }

            let offerings = useSubscriptionStore.getState().offerings;
            try {
                offerings = await getRevenueCatOfferings(identity.appUserID);
                if (isCurrentRevenueCatIdentity(identity)) {
                    useSubscriptionStore.getState().setOfferings(offerings);
                }
            } catch (offeringsError) {
                console.warn(
                    "RevenueCat offerings refresh failed:",
                    normalizeRevenueCatError(offeringsError).message
                );
            }

            assertCurrentRevenueCatIdentity(identity);
            return { customerInfo, offerings };
        } catch (error) {
            const normalized = normalizeRevenueCatError(error);
            if (isCurrentRevenueCatIdentity(identity)) {
                useSubscriptionStore.getState().setError(normalized);
            }
            throw normalized;
        } finally {
            endRefreshOperation();
        }
    }, []);

    const refreshCustomerInfo = useCallback(async (): Promise<CustomerInfo> => {
        const identity = requireRevenueCatIdentity();
        const store = useSubscriptionStore.getState();
        beginRefreshOperation();
        store.setError(null);

        try {
            const customerInfo = await getRevenueCatCustomerInfo(identity.appUserID);
            if (isCurrentRevenueCatIdentity(identity)) {
                useSubscriptionStore.getState().setCustomerInfo(customerInfo);
            }
            assertCurrentRevenueCatIdentity(identity);
            return customerInfo;
        } catch (error) {
            const normalized = normalizeRevenueCatError(error);
            if (isCurrentRevenueCatIdentity(identity)) {
                useSubscriptionStore.getState().setError(normalized);
            }
            throw normalized;
        } finally {
            endRefreshOperation();
        }
    }, []);

    const refreshOfferings = useCallback(async () => {
        const identity = requireRevenueCatIdentity();
        const store = useSubscriptionStore.getState();
        beginRefreshOperation();
        store.setError(null);

        try {
            const offerings = await getRevenueCatOfferings(identity.appUserID);
            if (isCurrentRevenueCatIdentity(identity)) {
                useSubscriptionStore.getState().setOfferings(offerings);
            }
            assertCurrentRevenueCatIdentity(identity);
            return offerings;
        } catch (error) {
            const normalized = normalizeRevenueCatError(error);
            if (isCurrentRevenueCatIdentity(identity)) {
                useSubscriptionStore.getState().setError(normalized);
            }
            throw normalized;
        } finally {
            endRefreshOperation();
        }
    }, []);

    const purchasePlan = useCallback(async (
        tier: RevenueCatTier,
        period: RevenueCatPeriod
    ): Promise<RevenueCatPurchaseResult | null> => {
        const identity = requireRevenueCatIdentity();
        const operationToken = beginInteractiveOperation();
        const store = useSubscriptionStore.getState();
        const plan: RevenueCatPlan = { tier, period };
        store.setPurchasingPlan(plan);
        store.setError(null);

        try {
            const offering = getPreferredRevenueCatOffering(store.offerings);
            const result = await purchaseRevenueCatPlan(
                tier,
                period,
                offering,
                identity.appUserID,
                () => isCurrentRevenueCatIdentity(identity)
            );
            if (isCurrentRevenueCatIdentity(identity)) {
                useSubscriptionStore.getState().setCustomerInfo(result.customerInfo);
            }
            assertCurrentRevenueCatIdentity(identity);
            return result;
        } catch (error) {
            const normalized = normalizeRevenueCatError(error);
            if (normalized.kind === "cancelled") {
                assertCurrentRevenueCatIdentity(identity);
                return null;
            }
            if (isCurrentRevenueCatIdentity(identity)) {
                useSubscriptionStore.getState().setError(normalized);
            }
            throw normalized;
        } finally {
            useSubscriptionStore.getState().setPurchasingPlan(null);
            endInteractiveOperation(operationToken);
        }
    }, []);

    const purchaseMonthly = useCallback(
        (tier: RevenueCatTier = "premium") => purchasePlan(tier, "monthly"),
        [purchasePlan]
    );
    const purchaseYearly = useCallback(
        (tier: RevenueCatTier = "premium") => purchasePlan(tier, "yearly"),
        [purchasePlan]
    );

    const purchaseStarter = useCallback(
        (period: RevenueCatPeriod) => purchasePlan("starter", period),
        [purchasePlan]
    );
    const purchasePremium = useCallback(
        (period: RevenueCatPeriod) => purchasePlan("premium", period),
        [purchasePlan]
    );

    const restorePurchases = useCallback(async () => {
        const identity = requireRevenueCatIdentity();
        const operationToken = beginInteractiveOperation();
        const store = useSubscriptionStore.getState();
        store.setRestoring(true);
        store.setError(null);

        try {
            const customerInfo = await restoreRevenueCatPurchases(
                identity.appUserID,
                () => isCurrentRevenueCatIdentity(identity)
            );
            if (isCurrentRevenueCatIdentity(identity)) {
                useSubscriptionStore.getState().setCustomerInfo(customerInfo);
            }
            assertCurrentRevenueCatIdentity(identity);
            return customerInfo;
        } catch (error) {
            const normalized = normalizeRevenueCatError(error);
            if (isCurrentRevenueCatIdentity(identity)) {
                useSubscriptionStore.getState().setError(normalized);
            }
            throw normalized;
        } finally {
            useSubscriptionStore.getState().setRestoring(false);
            endInteractiveOperation(operationToken);
        }
    }, []);

    const runPaywall = useCallback(async (onlyIfNeeded: boolean) => {
        const identity = requireRevenueCatIdentity();
        const operationToken = beginInteractiveOperation();
        const store = useSubscriptionStore.getState();
        store.setPresentingPaywall(true);
        store.setError(null);

        try {
            const offering = getPreferredRevenueCatOffering(store.offerings);
            const result = onlyIfNeeded
                ? await presentRevenueCatPaywallIfNeeded({
                      offering,
                      expectedAppUserID: identity.appUserID,
                      operationIsCurrent: () =>
                          isCurrentRevenueCatIdentity(identity),
                  })
                : await presentRevenueCatPaywall({
                      offering,
                      expectedAppUserID: identity.appUserID,
                      operationIsCurrent: () =>
                          isCurrentRevenueCatIdentity(identity),
                  });

            let customerInfo: CustomerInfo | null = null;
            try {
                customerInfo = await getRevenueCatCustomerInfo(identity.appUserID);
                if (isCurrentRevenueCatIdentity(identity)) {
                    useSubscriptionStore.getState().setCustomerInfo(customerInfo);
                }
            } catch (refreshError) {
                if (!isCurrentRevenueCatIdentity(identity)) {
                    throw new RevenueCatOperationError(
                        "The signed-in account changed while the subscription screen was open.",
                        "busy"
                    );
                }
                console.warn(
                    "RevenueCat customer info refresh after paywall failed:",
                    normalizeRevenueCatError(refreshError).message
                );
            }

            if (
                customerInfo &&
                result === PAYWALL_RESULT.PURCHASED &&
                !hasActiveRevenueCatPaidEntitlement(customerInfo)
            ) {
                throw new RevenueCatOperationError(
                    "The store completed the purchase, but neither Aurax Fit Starter Pack nor Premium is active. Check that every paywall product is attached to the correct entitlement.",
                    "configuration"
                );
            }

            assertCurrentRevenueCatIdentity(identity);
            return result;
        } catch (error) {
            const normalized = normalizeRevenueCatError(error);
            if (isCurrentRevenueCatIdentity(identity)) {
                useSubscriptionStore.getState().setError(normalized);
            }
            throw normalized;
        } finally {
            useSubscriptionStore.getState().setPresentingPaywall(false);
            endInteractiveOperation(operationToken);
        }
    }, []);

    const presentPaywall = useCallback(
        () => runPaywall(false),
        [runPaywall]
    );
    const presentPaywallIfNeeded = useCallback(
        () => runPaywall(true),
        [runPaywall]
    );

    const presentCustomerCenter = useCallback(async () => {
        const identity = requireRevenueCatIdentity();
        const operationToken = beginInteractiveOperation();
        const store = useSubscriptionStore.getState();
        store.setPresentingCustomerCenter(true);
        store.setError(null);

        try {
            await presentRevenueCatCustomerCenter(
                identity.appUserID,
                () => isCurrentRevenueCatIdentity(identity)
            );
            try {
                const customerInfo = await getRevenueCatCustomerInfo(
                    identity.appUserID
                );
                if (isCurrentRevenueCatIdentity(identity)) {
                    useSubscriptionStore.getState().setCustomerInfo(customerInfo);
                }
                assertCurrentRevenueCatIdentity(identity);
                return customerInfo;
            } catch (refreshError) {
                if (!isCurrentRevenueCatIdentity(identity)) {
                    throw new RevenueCatOperationError(
                        "The signed-in account changed while Customer Center was open.",
                        "busy"
                    );
                }
                console.warn(
                    "RevenueCat customer info refresh after Customer Center failed:",
                    normalizeRevenueCatError(refreshError).message
                );
                return null;
            }
        } catch (error) {
            const normalized = normalizeRevenueCatError(error);
            if (isCurrentRevenueCatIdentity(identity)) {
                useSubscriptionStore.getState().setError(normalized);
            }
            throw normalized;
        } finally {
            useSubscriptionStore.getState().setPresentingCustomerCenter(false);
            endInteractiveOperation(operationToken);
        }
    }, []);

    const clearError = useCallback(() => {
        useSubscriptionStore.getState().setError(null);
    }, []);

    const currentOffering = getPreferredRevenueCatOffering(state.offerings);
    const starterEntitlement =
        state.customerInfo?.entitlements.active[
            REVENUECAT_ENTITLEMENT_IDENTIFIERS.starter
        ] ?? null;
    const premiumEntitlement =
        state.customerInfo?.entitlements.active[
            REVENUECAT_ENTITLEMENT_IDENTIFIERS.premium
        ] ?? null;
    const activeTier = getActiveRevenueCatTier(state.customerInfo);
    const activeEntitlement = activeTier === "premium"
        ? premiumEntitlement
        : activeTier === "starter"
            ? starterEntitlement
            : null;
    const isStarter = hasActiveRevenueCatStarterEntitlement(state.customerInfo);
    const isPremium = hasActiveRevenueCatPremiumEntitlement(state.customerInfo);

    return {
        ...state,
        currentOffering,
        isCustomerCenterSupported: isRevenueCatCustomerCenterSupported,
        isStarter,
        isPremium,
        // Backwards compatibility: Pro maps only to the Premium tier.
        isPro: isPremium,
        hasStarterAccess: hasRevenueCatStarterAccess(state.customerInfo),
        hasPaidEntitlement: hasActiveRevenueCatPaidEntitlement(state.customerInfo),
        activeTier,
        starterEntitlement,
        premiumEntitlement,
        hasPurchaseHistory: hasRevenueCatPurchaseHistory(state.customerInfo),
        activeProductIdentifier: activeEntitlement?.productIdentifier ?? null,
        activeProductPlanIdentifier:
            activeEntitlement?.productPlanIdentifier ?? null,
        expirationDate: activeEntitlement?.expirationDate ?? null,
        willRenew: activeEntitlement?.willRenew ?? false,
        refresh,
        refreshCustomerInfo,
        refreshOfferings,
        purchasePlan,
        purchaseMonthly,
        purchaseYearly,
        purchaseStarter,
        purchasePremium,
        restorePurchases,
        presentPaywall,
        presentPaywallIfNeeded,
        presentCustomerCenter,
        clearError,
    };
}

export { PAYWALL_RESULT };
