import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { Fragment, useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
    type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import { getUserFriendlyApiErrorMessage } from "../../api/axios";
import { PREMIUM_BENEFITS } from "../../config/membershipBenefits";
import {
    buildPlanPriceDisplay,
    minorUnitExponent,
    yearlySavingPercent,
    type PlanPriceDisplay,
} from "../../config/membershipPromo";
import {
    cancelPaddleSubscription,
    getPaddleSubscription,
    type ActivePaddleSubscription,
} from "../../api/shop";
import { usePaddleMembershipCheckout } from "../../hooks/usePaddleMembershipCheckout";
import { useRevenueCat } from "../../hooks/useRevenueCat";
import { queryClient } from "../../lib/queryClient";
import {
    REVENUECAT_PACKAGE_IDENTIFIERS,
    type RevenueCatPeriod,
    type RevenueCatTier,
} from "../../config/revenueCat";
import { refreshSubscriptionAccess } from "../../services/subscriptionAccess";
import { useAuthStore } from "../../store/authStore";
import { useSubscriptionAccessStore } from "../../store/subscriptionAccessStore";
import { colors, spacing } from "../../styling/theme";
import { styles } from "../../styling/Page/paywallStyles";

const isAndroid = Platform.OS === "android";

// No trial is configured on the store products or on Paddle, so neither label
// promises one: both are charged at purchase.
const IOS_CTA_LABEL = "Subscribe Now";
const ANDROID_CTA_LABEL = "Continue to Payment";

// The lighter end of the offer card's sweep; it ends on the brand accent.
const OFFER_GRADIENT_START = "#3B82F6";

/** The four-point star scattered around the offer card. */
function Sparkle({
    size,
    color,
    style,
}: {
    size: number;
    color: string;
    style: ViewStyle;
}) {
    return (
        <Svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            pointerEvents="none"
            style={[styles.offerSparkle, style]}
        >
            <Path
                d="M12 0C12 7 17 12 24 12C17 12 12 17 12 24C12 17 7 12 0 12C7 12 12 7 12 0Z"
                fill={color}
            />
        </Svg>
    );
}

const statusCopy: Record<string, string> = {
    billing_issue:
        "Your store could not renew the subscription. Update the payment method, then retry.",
    grace_period:
        "Your payment needs attention, but access remains available through the grace period.",
    account_hold:
        "Your subscription is on hold until the store resolves the payment issue.",
    expired: "Your previous access has expired. Choose a plan to continue.",
    refunded: "This purchase was refunded, so access has ended.",
    revoked: "The store revoked this purchase. Choose a plan or contact support.",
    cancelled: "Your previous subscription reached its expiry date. Choose a plan to continue.",
};

export default function SubscriptionPaywallScreen() {
    const navigation = useNavigation();
    const userId = useAuthStore((state) => state.user?.id ?? null);
    const accessToken = useAuthStore((state) => state.accessToken);
    const clearAuth = useAuthStore((state) => state.clearAuth);
    const access = useSubscriptionAccessStore((state) => state.access);
    const accessPhase = useSubscriptionAccessStore((state) => state.phase);
    const accessError = useSubscriptionAccessStore((state) => state.error);
    const {
        currentOffering,
        purchasePlan,
        restorePurchases,
        presentCustomerCenter,
        isCustomerCenterSupported,
        hasPurchaseHistory,
        isInitializing: isRevenueCatInitializing,
        isPurchasing,
        isRestoring,
        isPremium,
        isPresentingCustomerCenter,
        error: revenueCatError,
    } = useRevenueCat();
    const paddle = usePaddleMembershipCheckout();

    const isUserPremium =
        (Boolean(access?.authorized) && access?.tier === "premium") || isPremium;

    const tier: RevenueCatTier = "premium";
    const [period, setPeriod] = useState<RevenueCatPeriod>("yearly");
    const [isChecking, setChecking] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const [paddleSubscription, setPaddleSubscription] =
        useState<ActivePaddleSubscription | null>(null);
    const [isCancellingSubscription, setCancellingSubscription] =
        useState(false);

    const handleDismiss = () => {
        if (navigation.canGoBack()) {
            navigation.goBack();
        } else {
            (navigation as any).reset({
                index: 0,
                routes: [{ name: "Main" }],
            });
        }
    };

    useEffect(() => {
        if (!isAndroid || !accessToken) return;

        let cancelled = false;

        (async () => {
            try {
                const result = await getPaddleSubscription(accessToken);
                if (!cancelled) setPaddleSubscription(result.subscription);
            } catch {
                // Recoverable once in settings
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [accessToken]);

    const isInitializing = isAndroid
        ? paddle.isLoadingPlans
        : isRevenueCatInitializing;
    const isBusy = isAndroid
        ? paddle.isBusy || isChecking
        : isPurchasing ||
          isRestoring ||
          isPresentingCustomerCenter ||
          isChecking;

    const iosPriceFor = useMemo(() => {
        const packages = currentOffering?.availablePackages ?? [];
        return (forTier: RevenueCatTier, forPeriod: RevenueCatPeriod) => {
            const identifier = REVENUECAT_PACKAGE_IDENTIFIERS[forTier][forPeriod];
            const match = packages.find((item) => item.identifier === identifier);
            return match?.product.priceString ?? null;
        };
    }, [currentOffering]);
    const priceFor = isAndroid ? paddle.priceFor : iosPriceFor;

    const selectedPrice = priceFor(tier, period);

    // What one billing period costs, in minor units, on either store.
    const amountFor = (
        forTier: RevenueCatTier,
        forPeriod: RevenueCatPeriod
    ): { amountMinor: number; currency: string } | null => {
        if (isAndroid) {
            return paddle.amountFor(forTier, forPeriod);
        }

        const identifier = REVENUECAT_PACKAGE_IDENTIFIERS[forTier][forPeriod];
        const match = (currentOffering?.availablePackages ?? []).find(
            (item) => item.identifier === identifier
        );
        if (!match) return null;

        return {
            amountMinor: Math.round(
                match.product.price * 10 ** minorUnitExponent(match.product.currencyCode)
            ),
            currency: match.product.currencyCode,
        };
    };

    const priceDisplayFor = (
        forTier: RevenueCatTier,
        forPeriod: RevenueCatPeriod
    ): PlanPriceDisplay | null => {
        if (isAndroid) {
            return paddle.displayFor(forTier, forPeriod);
        }

        const amount = amountFor(forTier, forPeriod);
        return amount
            ? buildPlanPriceDisplay(
                  amount.amountMinor,
                  amount.currency,
                  forPeriod === "yearly" ? 12 : 1
              )
            : null;
    };

    const refresh = async (attempts = 1, authoritative = false) => {
        if (!userId) return null;
        setChecking(true);
        try {
            return await refreshSubscriptionAccess(userId, {
                attempts,
                authoritative,
            });
        } finally {
            setChecking(false);
        }
    };

    const startPurchase = async () => {
        if (!userId || isBusy) return;
        setMessage(null);

        if (isAndroid && paddle.isPlansError) {
            setMessage("Plans couldn't be loaded. Check your connection and try again.");
            return;
        }
        if (isAndroid && !selectedPrice) {
            setMessage("This plan isn't available right now. Please try again shortly.");
            return;
        }

        try {
            if (isAndroid) {
                const result = await paddle.purchase(tier, period);
                if (result.status === "redirected") {
                    setMessage(
                        "Finish your purchase on aurax.fit. Your access updates once payment is confirmed."
                    );
                } else if (result.status === "pending") {
                    setMessage(
                        "Payment wasn't completed yet. If you already paid, access will update automatically in a moment."
                    );
                } else if (result.status === "authorized") {
                    handleDismiss();
                }
                return;
            }

            const result = await purchasePlan(tier, period);
            if (!result) return;
            const nextAccess = await refresh(5, true);
            if (nextAccess?.authorized) {
                handleDismiss();
            } else {
                setMessage(
                    "The store confirmed your purchase. Access is syncing; tap Continue in a moment."
                );
            }
        } catch (error) {
            setMessage(
                isAndroid
                    ? getUserFriendlyApiErrorMessage(
                          error,
                          "The purchase could not be completed."
                      )
                    : error instanceof Error
                      ? error.message
                      : "The purchase could not be completed."
            );
        }
    };

    const restore = async () => {
        if (!userId || isBusy) return;
        setMessage(null);
        try {
            await restorePurchases();
            const nextAccess = await refresh(5, true);
            if (nextAccess?.authorized) {
                handleDismiss();
                return;
            }
            setMessage("No active purchase was confirmed for this account.");
        } catch (error) {
            setMessage(
                error instanceof Error
                    ? error.message
                    : "Purchases could not be restored."
            );
        }
    };

    const runCancelSubscription = async () => {
        if (!accessToken) {
            setMessage("Sign in again to manage your subscription.");
            return;
        }

        setCancellingSubscription(true);
        setMessage(null);
        try {
            const result = await cancelPaddleSubscription(accessToken);
            setPaddleSubscription((current) =>
                current
                    ? { ...current, autoRenew: false, cancellable: false }
                    : current
            );
            setMessage(result.message);
        } catch (error) {
            setMessage(
                error instanceof Error
                    ? error.message
                    : "Your subscription could not be cancelled. Please try again."
            );
        } finally {
            setCancellingSubscription(false);
        }
    };

    const confirmCancelSubscription = () => {
        Alert.alert(
            "Cancel subscription?",
            "You will not be charged again. Any time you have already paid for stays yours.",
            [
                { text: "Keep subscription", style: "cancel" },
                {
                    text: "Cancel subscription",
                    style: "destructive",
                    onPress: () => void runCancelSubscription(),
                },
            ]
        );
    };

    const manage = async () => {
        if (!userId || isBusy) return;
        setMessage(null);
        try {
            await presentCustomerCenter();
            await refresh(5, true);
        } catch (error) {
            setMessage(
                error instanceof Error
                    ? error.message
                    : "Subscription management could not be opened."
            );
        }
    };

    const logout = async () => {
        queryClient.clear();
        await clearAuth();
    };

    const lifecycleMessage = access?.status
        ? statusCopy[access.status.toLowerCase()]
        : null;

    const monthlyDisplay = priceDisplayFor(tier, "monthly");
    const yearlyDisplay = priceDisplayFor(tier, "yearly");
    const monthlyAmount = amountFor(tier, "monthly");
    const yearlyAmount = amountFor(tier, "yearly");
    // Worked out from the two prices on this screen, so the offer card can
    // never claim a discount the plans do not give.
    const yearlySaving =
        monthlyAmount &&
        yearlyAmount &&
        monthlyAmount.currency === yearlyAmount.currency
            ? yearlySavingPercent(monthlyAmount.amountMinor, yearlyAmount.amountMinor)
            : null;

    // Laid out after Cal AI's offer screen: a banner strip on the plan worth
    // pointing at, name and billing on the left, price on the right.
    const renderPlanCard = (cardPeriod: RevenueCatPeriod) => {
        const isSelected = period === cardPeriod;
        const isYearly = cardPeriod === "yearly";
        const display = isYearly ? yearlyDisplay : monthlyDisplay;
        const banner = isYearly
            ? (display?.badge ?? (yearlySaving ? `Save ${yearlySaving}%` : null))
            : null;

        return (
            <TouchableOpacity
                key={cardPeriod}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                activeOpacity={0.88}
                style={[styles.offerPlan, isSelected && styles.offerPlanSelected]}
                onPress={() => setPeriod(cardPeriod)}
            >
                {banner ? (
                    <View
                        style={[
                            styles.offerPlanBanner,
                            isSelected && styles.offerPlanBannerSelected,
                        ]}
                    >
                        <Text
                            style={[
                                styles.offerPlanBannerText,
                                isSelected && styles.offerPlanBannerTextSelected,
                            ]}
                        >
                            {banner}
                        </Text>
                    </View>
                ) : null}

                <View style={styles.offerPlanBody}>
                    <View style={styles.offerPlanCopy}>
                        <Text style={styles.offerPlanName}>
                            {isYearly ? "Yearly Plan" : "Monthly Plan"}
                        </Text>
                        {display ? (
                            <Text style={styles.offerPlanNote}>{display.billingNote}</Text>
                        ) : null}
                    </View>
                    <View style={styles.offerPlanPriceRow}>
                        {display?.wasPrice ? (
                            <Text style={styles.planWasPrice}>{display.wasPrice}</Text>
                        ) : null}
                        <Text style={styles.offerPlanPrice}>{display?.price ?? "--"}</Text>
                        {display ? (
                            <Text style={styles.offerPlanUnit}>{display.unit}</Text>
                        ) : null}
                    </View>
                </View>
            </TouchableOpacity>
        );
    };

    const footerLinks = [
        !isAndroid
            ? { key: "restore", label: "Restore", onPress: () => void restore() }
            : null,
        isCustomerCenterSupported && hasPurchaseHistory
            ? { key: "manage", label: "Manage", onPress: () => void manage() }
            : null,
        { key: "signout", label: "Sign out", onPress: () => void logout() },
    ].filter((link) => link !== null);

    const statusMessage = message ?? accessError ?? revenueCatError?.message ?? null;

    return (
        <SafeAreaView style={styles.safe}>
            <View style={{ flex: 1 }}>
                <ScrollView
                    style={{ flex: 1 }}
                    contentContainerStyle={[
                        styles.content,
                        { paddingBottom: spacing.lg },
                    ]}
                    showsVerticalScrollIndicator={false}
                >
                    <View style={styles.topBar}>
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Close"
                            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                            style={styles.closeButton}
                            onPress={handleDismiss}
                        >
                            <Ionicons name="close" size={26} color={colors.text} />
                        </TouchableOpacity>
                    </View>

                    <Text style={styles.offerTitle}>
                        {isUserPremium ? "Your Gold Pass" : "Unlock Gold Pass"}
                    </Text>
                    {lifecycleMessage ? (
                        <Text style={styles.offerSubtitle}>{lifecycleMessage}</Text>
                    ) : null}

                    {/* The offer card from Cal AI's paywall. Theirs shouts a
                        discount; ours only states the yearly saving when the
                        two prices really give one. */}
                    <View style={styles.offerHero}>
                        <Sparkle size={26} color={colors.textMuted} style={{ left: 10, top: 6 }} />
                        <Sparkle size={46} color={colors.accent} style={{ left: 14, top: 46 }} />
                        <Sparkle size={14} color={colors.accent} style={{ left: 8, bottom: 2 }} />
                        <Sparkle size={48} color={colors.accent} style={{ right: 4, top: 12 }} />
                        <Sparkle size={28} color={colors.textMuted} style={{ right: 30, bottom: 16 }} />
                        <Sparkle size={14} color={colors.accent} style={{ right: 10, bottom: 0 }} />

                        <View style={styles.offerCardGlow}>
                            <View style={styles.offerCard}>
                                <Svg
                                    width="100%"
                                    height="100%"
                                    pointerEvents="none"
                                    style={StyleSheet.absoluteFill}
                                >
                                    <Defs>
                                        <LinearGradient id="offerGradient" x1="0" y1="0" x2="1" y2="0">
                                            <Stop offset="0" stopColor={OFFER_GRADIENT_START} />
                                            <Stop offset="1" stopColor={colors.accent} />
                                        </LinearGradient>
                                    </Defs>
                                    <Rect width="100%" height="100%" fill="url(#offerGradient)" />
                                </Svg>
                                <Text style={styles.offerCardText}>
                                    {yearlySaving ? `Save ${yearlySaving}%` : "Gold"}
                                </Text>
                                <Text style={styles.offerCardText}>
                                    {yearlySaving ? "on yearly" : "Pass"}
                                </Text>
                            </View>
                        </View>
                    </View>

                    {/* Only where yearly is quoted per month, so the struck
                        figure and the new one share a unit. */}
                    {yearlySaving && monthlyDisplay && yearlyDisplay?.unit === "/ month" ? (
                        <>
                            <View style={styles.offerPriceRow}>
                                <Text style={styles.offerPriceWas}>{monthlyDisplay.price}</Text>
                                <Text style={styles.offerPriceNow}>{yearlyDisplay.price} /mo</Text>
                            </View>
                            <Text style={styles.offerCaption}>
                                with the yearly plan, compared with paying monthly
                            </Text>
                        </>
                    ) : null}

                    <View style={styles.benefitList}>
                        {PREMIUM_BENEFITS.map((benefit) => (
                            <View key={benefit} style={styles.benefitRow}>
                                <Ionicons name="checkmark" size={17} color={colors.accent} />
                                <Text style={styles.benefitText}>{benefit}</Text>
                            </View>
                        ))}
                    </View>

                    {isAndroid && paddle.isPlansError ? (
                        <View style={styles.planLoadError}>
                            <Text style={styles.planLoadErrorText}>
                                Couldn&apos;t load plans. Check your connection and try again.
                            </Text>
                            <TouchableOpacity
                                accessibilityRole="button"
                                style={styles.planLoadRetry}
                                onPress={() => void paddle.refetchPlans()}
                            >
                                <Text style={styles.planLoadRetryText}>Retry</Text>
                            </TouchableOpacity>
                        </View>
                    ) : null}

                    <View style={styles.offerPlanList}>
                        {(["yearly", "monthly"] as RevenueCatPeriod[]).map(renderPlanCard)}
                    </View>

                    <View style={styles.footerLinksRow}>
                        {footerLinks.map((link, index) => (
                            <Fragment key={link.key}>
                                {index > 0 ? <Text style={styles.footerDot}>•</Text> : null}
                                <TouchableOpacity
                                    accessibilityRole="button"
                                    disabled={isBusy}
                                    onPress={link.onPress}
                                >
                                    <Text style={styles.footerLinkText}>{link.label}</Text>
                                </TouchableOpacity>
                            </Fragment>
                        ))}
                    </View>

                    {paddleSubscription?.cancellable ? (
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Cancel your subscription"
                            disabled={isCancellingSubscription}
                            style={styles.dismissButton}
                            onPress={confirmCancelSubscription}
                        >
                            <Text style={styles.footerLinkText}>
                                {isCancellingSubscription ? "Cancelling..." : "Cancel subscription"}
                            </Text>
                        </TouchableOpacity>
                    ) : null}
                </ScrollView>

                {/* Pinned, so the price and the way out are both on screen
                    without scrolling. */}
                <View style={styles.stickyFooter}>
                    {statusMessage ? (
                        <Text accessibilityRole="alert" style={styles.message}>
                            {statusMessage}
                        </Text>
                    ) : null}

                    <TouchableOpacity
                        accessibilityRole="button"
                        disabled={isBusy || isInitializing}
                        style={[
                            styles.primary,
                            styles.stickyPrimary,
                            (isBusy || isInitializing) && styles.disabled,
                        ]}
                        onPress={() => void startPurchase()}
                    >
                        {isPurchasing || (isAndroid && isBusy) ? (
                            <ActivityIndicator color={colors.onAccent} />
                        ) : (
                            <Text style={styles.primaryText}>
                                {isUserPremium
                                    ? "Switch or Renew Plan"
                                    : isAndroid
                                      ? ANDROID_CTA_LABEL
                                      : IOS_CTA_LABEL}
                            </Text>
                        )}
                    </TouchableOpacity>

                    <View style={styles.commitRow}>
                        <Ionicons name="checkmark" size={16} color={colors.text} />
                        <Text style={styles.commitText}>
                            No Commitment - Cancel Anytime
                        </Text>
                    </View>

                    {!isUserPremium ? (
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Continue for free on the Starter Pack"
                            disabled={isBusy}
                            style={styles.dismissButton}
                            onPress={handleDismiss}
                        >
                            <Text style={styles.dismissButtonText}>
                                Continue for free with Starter
                            </Text>
                        </TouchableOpacity>
                    ) : null}
                </View>
            </View>
        </SafeAreaView>
    );
}
