import { useAuthStore } from "../store/authStore";
import { useSubscriptionAccessStore } from "../store/subscriptionAccessStore";
import { useSubscriptionStore } from "../store/subscriptionStore";
import {
    hasActiveRevenueCatPremiumEntitlement,
    hasActiveRevenueCatStarterEntitlement,
} from "../services/revenueCat";

export function useAdEligibility() {
    const user = useAuthStore((state) => state.user);
    const customerInfo = useSubscriptionStore((state) => state.customerInfo);
    const revenueCatAppUserId = useSubscriptionStore(
        (state) => state.appUserID
    );
    const syncedRevenueCatAppUserId = useSubscriptionStore(
        (state) => state.syncedAppUserID
    );
    const accessSessionUserId = useSubscriptionAccessStore(
        (state) => state.sessionUserId
    );
    const accessPhase = useSubscriptionAccessStore((state) => state.phase);
    const access = useSubscriptionAccessStore((state) => state.access);

    // RevenueCat CustomerInfo remains useful diagnostics, but only the
    // server projection can unlock a feature or suppress an ad.
    const revenueCatIdentityIsCurrent = Boolean(
        user &&
            revenueCatAppUserId === user.id &&
            syncedRevenueCatAppUserId === user.id
    );
    const hasRevenueCatPro =
        revenueCatIdentityIsCurrent &&
        hasActiveRevenueCatPremiumEntitlement(customerInfo);
    const hasRevenueCatStarter =
        revenueCatIdentityIsCurrent &&
        hasActiveRevenueCatStarterEntitlement(customerInfo);
    const hasResolvedServerAccess = Boolean(
        user &&
            accessSessionUserId === user.id &&
            accessPhase === "ready"
    );
    const serverTier =
        hasResolvedServerAccess && access?.authorized ? access.tier : "none";
    const hasServerPremium = serverTier === "premium";
    const hasServerStarterAccess =
        serverTier === "starter" || serverTier === "premium";

    return {
        isFreeUser: hasResolvedServerAccess && serverTier === "starter",
        isPremiumUser: hasServerPremium,
        hasServerPremium,
        hasRevenueCatPro,
        hasRevenueCatStarter,
        // Preserve this public name for existing callers, but derive it from
        // authenticated backend access rather than local CustomerInfo.
        hasRevenueCatStarterAccess: hasServerStarterAccess,
        isRoleLoading: !hasResolvedServerAccess,
    };
}
