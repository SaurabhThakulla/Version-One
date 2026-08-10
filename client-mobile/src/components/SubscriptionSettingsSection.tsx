import React, { useState } from "react";
import { ActivityIndicator, Platform, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useRevenueCat, PAYWALL_RESULT } from "../hooks/useRevenueCat";
import { useAdEligibility } from "../hooks/useAdEligibility";
import {
    getActiveRevenueCatTier,
    hasActiveRevenueCatPaidEntitlement,
    normalizeRevenueCatError,
} from "../services/revenueCat";
import { isFreeModeAccess } from "../api/subscriptionAccess";
import PaddleMembershipPicker from "./PaddleMembershipPicker";
import { styles } from "../styling/Page/profileStyles";
import { colors } from "../styling/theme";
import { useSubscriptionAccessStore } from "../store/subscriptionAccessStore";
import { useSubscriptionStore } from "../store/subscriptionStore";

const isAndroid = Platform.OS === "android";

type SubscriptionSettingsSectionProps = {
    onMessage: (message: string) => void;
};

function formatPlanName(
    productIdentifier: string | null,
    productPlanIdentifier: string | null,
    tier: "starter" | "premium" | null
) {
    const tierName = tier === "starter" ? "Starter Pack" : "Premium";
    const normalized = `${productIdentifier ?? ""} ${
        productPlanIdentifier ?? ""
    }`.toLowerCase();
    if (!normalized.trim()) return `Aurax Fit ${tierName}`;
    if (normalized.includes("monthly")) return `Monthly ${tierName}`;
    if (normalized.includes("yearly") || normalized.includes("annual")) {
        return `Yearly ${tierName}`;
    }
    return `Aurax Fit ${tierName}`;
}

function formatTierName(tier: "starter" | "premium" | null) {
    return tier === "starter" ? "Aurax Fit Starter Pack" : "Aurax Fit Premium";
}

function formatExpiration(value: string | null) {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return date.toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
    });
}

export default function SubscriptionSettingsSection({
    onMessage,
}: SubscriptionSettingsSectionProps) {
    const { hasServerPremium } = useAdEligibility();
    const serverAccess = useSubscriptionAccessStore((state) => state.access);
    const {
        isConfigured,
        isInitializing,
        isRefreshing,
        isPurchasing,
        isRestoring,
        isPresentingPaywall,
        isPresentingCustomerCenter,
        isCustomerCenterSupported,
        isStarter,
        isPremium,
        hasPaidEntitlement,
        activeTier,
        hasPurchaseHistory,
        activeProductIdentifier,
        activeProductPlanIdentifier,
        expirationDate,
        willRenew,
        error,
        restorePurchases,
        presentPaywall,
        presentPaywallIfNeeded,
        presentCustomerCenter,
    } = useRevenueCat();

    const [isPlanPickerVisible, setPlanPickerVisible] = useState(false);

    // Nothing here applies while the paywall is switched off: access is not
    // being sold, so purchase, upgrade and restore surfaces stay out of sight.
    if (isFreeModeAccess(serverAccess)) {
        return null;
    }

    // Android has no RevenueCat/Play Billing path (see usePaddleMembershipCheckout),
    // so its status and actions come straight from the server projection
    // instead of RevenueCat entitlement state, which is never populated here.
    if (isAndroid) {
        const tier = serverAccess?.tier ?? "none";
        const hasAccess = Boolean(serverAccess?.authorized) && tier !== "none";
        const expiresLabel = formatExpiration(serverAccess?.expiresAt ?? null);
        const statusText = !hasAccess
            ? "Starter Pack and Premium - monthly or yearly"
            : expiresLabel
              ? `${formatTierName(tier as "starter" | "premium")} access until ${expiresLabel}`
              : `${formatTierName(tier as "starter" | "premium")} is active`;

        return (
            <>
                <Text style={styles.settingsSectionTitle}>Subscription</Text>
                <TouchableOpacity
                    activeOpacity={0.84}
                    accessibilityRole="button"
                    accessibilityLabel={
                        hasAccess
                            ? "Change your Aurax Fit plan"
                            : "Explore Aurax Fit Starter Pack and Premium"
                    }
                    style={styles.settingsAction}
                    onPress={() => setPlanPickerVisible(true)}
                >
                    <View style={styles.settingsActionIcon}>
                        <Ionicons
                            name={
                                tier === "premium"
                                    ? "diamond"
                                    : tier === "starter"
                                        ? "sparkles"
                                        : "diamond-outline"
                            }
                            size={22}
                            color={hasAccess ? colors.accent : colors.text}
                        />
                    </View>
                    <View style={styles.settingsActionCopy}>
                        <Text style={styles.settingsActionTitle}>
                            {hasAccess
                                ? "Change plan"
                                : "Explore Starter Pack and Premium"}
                        </Text>
                        <Text style={styles.settingsActionSubtitle}>
                            {statusText}
                        </Text>
                    </View>
                    <Ionicons
                        name="chevron-forward"
                        size={18}
                        color={colors.textSecondary}
                    />
                </TouchableOpacity>

                <PaddleMembershipPicker
                    visible={isPlanPickerVisible}
                    onClose={() => setPlanPickerVisible(false)}
                    onMessage={onMessage}
                />
            </>
        );
    }

    // Server-owned Premium (Paddle, coin access, or admin) outranks a
    // RevenueCat Starter entitlement. Only an active RC Premium entitlement
    // supersedes this fallback for subscription status and management.
    const hasAccountProvidedAccess = hasServerPremium && !isPremium;
    const isStarterOnly = isStarter && !isPremium;

    const isBusy =
        isInitializing ||
        isRefreshing ||
        isPurchasing ||
        isRestoring ||
        isPresentingPaywall ||
        isPresentingCustomerCenter;
    const isPrimaryActionAvailable =
        !hasAccountProvidedAccess && (!isPremium || isCustomerCenterSupported);
    const formattedExpiration = formatExpiration(expirationDate);

    const statusText = (() => {
        if (isInitializing) return "Checking your subscription...";
        if (!isConfigured && error) return error.message;
        if (hasAccountProvidedAccess) {
            return "Premium access is active through your Aurax account";
        }
        if (!hasPaidEntitlement) {
            return "Starter Pack and Premium - monthly or yearly";
        }

        const planName = formatPlanName(
            activeProductIdentifier,
            activeProductPlanIdentifier,
            activeTier
        );
        if (!formattedExpiration) return `${planName} is active`;
        return willRenew
            ? `${planName} renews ${formattedExpiration}`
            : `${planName} access until ${formattedExpiration}`;
    })();

    const handlePrimaryAction = async () => {
        if (isBusy) return;

        try {
            if (hasAccountProvidedAccess) {
                onMessage("Your premium access is managed by your Aurax account.");
                return;
            }

            if (isPremium) {
                if (!isCustomerCenterSupported) {
                    onMessage(
                        "Customer Center is available in an iOS or Android development build."
                    );
                    return;
                }
                await presentCustomerCenter();
                return;
            }

            const tierBeforePaywall = activeTier;
            const result = await presentPaywallIfNeeded();
            if (
                result === PAYWALL_RESULT.PURCHASED ||
                result === PAYWALL_RESULT.RESTORED
            ) {
                const customerInfo = useSubscriptionStore.getState().customerInfo;
                const restoredTier = getActiveRevenueCatTier(customerInfo);
                if (
                    result === PAYWALL_RESULT.PURCHASED &&
                    restoredTier &&
                    restoredTier !== tierBeforePaywall
                ) {
                    const tierName = formatTierName(restoredTier);
                    onMessage(`${tierName} is now active.`);
                } else if (result === PAYWALL_RESULT.PURCHASED) {
                    onMessage(
                        "Your subscription change was submitted. Updated access is being confirmed."
                    );
                } else if (
                    result === PAYWALL_RESULT.RESTORED &&
                    hasActiveRevenueCatPaidEntitlement(customerInfo)
                ) {
                    onMessage(
                        `Your ${formatTierName(restoredTier)} purchase was restored.`
                    );
                } else if (result === PAYWALL_RESULT.RESTORED) {
                    onMessage(
                        "No active Starter Pack or Premium purchase was found for this store account."
                    );
                }
            }
        } catch (caughtError) {
            onMessage(normalizeRevenueCatError(caughtError).message);
        }
    };

    const handleRestore = async () => {
        if (isBusy) return;

        try {
            const customerInfo = await restorePurchases();
            const restoredTier = getActiveRevenueCatTier(customerInfo);
            if (hasActiveRevenueCatPaidEntitlement(customerInfo)) {
                onMessage(`Your ${formatTierName(restoredTier)} purchase was restored.`);
            } else {
                onMessage(
                    "No active Starter Pack or Premium purchase was found for this store account."
                );
            }
        } catch (caughtError) {
            onMessage(normalizeRevenueCatError(caughtError).message);
        }
    };

    const handleChangePlan = async () => {
        if (isBusy) return;

        try {
            const result = await presentPaywall();
            if (result === PAYWALL_RESULT.PURCHASED) {
                onMessage("Your subscription change was submitted.");
            } else if (result === PAYWALL_RESULT.RESTORED) {
                const customerInfo = useSubscriptionStore.getState().customerInfo;
                const restoredTier = getActiveRevenueCatTier(customerInfo);
                if (hasActiveRevenueCatPaidEntitlement(customerInfo)) {
                    onMessage(
                        `Your ${formatTierName(restoredTier)} purchase was restored.`
                    );
                }
            }
        } catch (caughtError) {
            onMessage(normalizeRevenueCatError(caughtError).message);
        }
    };

    const handlePastPurchaseSupport = async () => {
        if (isBusy || !isCustomerCenterSupported) return;

        try {
            await presentCustomerCenter();
        } catch (caughtError) {
            onMessage(normalizeRevenueCatError(caughtError).message);
        }
    };

    return (
        <>
            <Text style={styles.settingsSectionTitle}>Subscription</Text>
            <TouchableOpacity
                activeOpacity={0.84}
                accessibilityRole="button"
                accessibilityLabel={
                    hasAccountProvidedAccess
                        ? "Aurax premium access is active"
                        : isPremium
                            ? "Manage Aurax Fit Premium subscription"
                            : isStarterOnly
                                ? "Upgrade Starter Pack to Premium"
                                : hasPurchaseHistory
                                    ? "View Aurax Fit subscription plans"
                                    : "Explore Aurax Fit Starter Pack and Premium"
                }
                disabled={isBusy || !isPrimaryActionAvailable}
                style={[styles.settingsAction, isBusy && { opacity: 0.58 }]}
                onPress={() => void handlePrimaryAction()}
            >
                <View style={styles.settingsActionIcon}>
                    <Ionicons
                        name={
                            isPremium
                                ? "diamond"
                                : isStarterOnly
                                    ? "sparkles"
                                    : "diamond-outline"
                        }
                        size={22}
                        color={hasPaidEntitlement ? colors.accent : colors.text}
                    />
                </View>
                <View style={styles.settingsActionCopy}>
                    <Text style={styles.settingsActionTitle}>
                        {hasAccountProvidedAccess
                            ? "Aurax premium access"
                            : isPremium
                                ? isCustomerCenterSupported
                                    ? "Manage Aurax Fit Premium"
                                    : "Aurax Fit Premium"
                                : isStarterOnly
                                    ? "Upgrade to Aurax Fit Premium"
                                    : hasPurchaseHistory
                                        ? "View Starter Pack and Premium"
                                        : "Explore Starter Pack and Premium"}
                    </Text>
                    <Text style={styles.settingsActionSubtitle}>{statusText}</Text>
                </View>
                {isPresentingPaywall || isPresentingCustomerCenter ? (
                    <ActivityIndicator size="small" color={colors.accent} />
                ) : isPrimaryActionAvailable ? (
                    <Ionicons
                        name="chevron-forward"
                        size={18}
                        color={colors.textSecondary}
                    />
                ) : (
                    <Ionicons
                        name="checkmark-circle"
                        size={20}
                        color={colors.accent}
                    />
                )}
            </TouchableOpacity>

            {isPremium ? (
                <TouchableOpacity
                    activeOpacity={0.84}
                    accessibilityRole="button"
                    accessibilityLabel="Change Premium subscription plan"
                    disabled={isBusy}
                    style={[styles.settingsAction, isBusy && { opacity: 0.58 }]}
                    onPress={() => void handleChangePlan()}
                >
                    <View style={styles.settingsActionIcon}>
                        <Ionicons
                            name="swap-horizontal-outline"
                            size={22}
                            color={colors.text}
                        />
                    </View>
                    <View style={styles.settingsActionCopy}>
                        <Text style={styles.settingsActionTitle}>Change plan</Text>
                        <Text style={styles.settingsActionSubtitle}>
                            Compare Starter and Premium billing options
                        </Text>
                    </View>
                    {isPresentingPaywall ? (
                        <ActivityIndicator size="small" color={colors.accent} />
                    ) : (
                        <Ionicons
                            name="chevron-forward"
                            size={18}
                            color={colors.textSecondary}
                        />
                    )}
                </TouchableOpacity>
            ) : null}

            {(isStarterOnly || (hasPurchaseHistory && !hasPaidEntitlement)) &&
            isCustomerCenterSupported ? (
                <TouchableOpacity
                    activeOpacity={0.84}
                    accessibilityRole="button"
                    accessibilityLabel={
                        isStarterOnly
                            ? "Manage Starter Pack subscription"
                            : "Open subscription support"
                    }
                    disabled={isBusy}
                    style={[styles.settingsAction, isBusy && { opacity: 0.58 }]}
                    onPress={() => void handlePastPurchaseSupport()}
                >
                    <View style={styles.settingsActionIcon}>
                        <Ionicons
                            name="help-buoy-outline"
                            size={22}
                            color={colors.text}
                        />
                    </View>
                    <View style={styles.settingsActionCopy}>
                        <Text style={styles.settingsActionTitle}>
                            {isStarterOnly
                                ? "Manage Starter Pack"
                                : "Subscription support"}
                        </Text>
                        <Text style={styles.settingsActionSubtitle}>
                            {isStarterOnly
                                ? "Change or cancel your current subscription"
                                : "Review past purchases or contact support"}
                        </Text>
                    </View>
                    <Ionicons
                        name="chevron-forward"
                        size={18}
                        color={colors.textSecondary}
                    />
                </TouchableOpacity>
            ) : null}

            <TouchableOpacity
                activeOpacity={0.84}
                accessibilityRole="button"
                accessibilityLabel="Restore subscription purchases"
                disabled={isBusy}
                style={[styles.settingsAction, isBusy && { opacity: 0.58 }]}
                onPress={() => void handleRestore()}
            >
                <View style={styles.settingsActionIcon}>
                    <Ionicons name="refresh-outline" size={22} color={colors.text} />
                </View>
                <View style={styles.settingsActionCopy}>
                    <Text style={styles.settingsActionTitle}>Restore purchases</Text>
                    <Text style={styles.settingsActionSubtitle}>
                        Check this store account for an existing subscription
                    </Text>
                </View>
                {isRestoring ? (
                    <ActivityIndicator size="small" color={colors.accent} />
                ) : (
                    <Ionicons
                        name="chevron-forward"
                        size={18}
                        color={colors.textSecondary}
                    />
                )}
            </TouchableOpacity>
        </>
    );
}
