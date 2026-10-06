import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Image,
    Keyboard,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { getUserFriendlyApiErrorMessage } from "../../api/axios";
import { TIER_COPY, TIER_HIGHLIGHTS } from "../../config/membershipBenefits";
import {
    buildPlanPriceDisplay,
    minorUnitExponent,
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
import {
    redeemAccessCodeForCurrentUser,
    refreshSubscriptionAccess,
} from "../../services/subscriptionAccess";
import { useAuthStore } from "../../store/authStore";
import { useSubscriptionAccessStore } from "../../store/subscriptionAccessStore";
import { colors, spacing } from "../../styling/theme";
import { styles } from "../../styling/Page/paywallStyles";

const isAndroid = Platform.OS === "android";

const logo = require("../../../assets/logo.png");

// Product-owned copy. No trial is configured on the store products yet, so this
// wording is ahead of the store: change it here (or configure a real
// introductory offer) rather than editing the button in place.
const TRIAL_CTA_LABEL = "Start my 3-day free trial";
// No trial is configured on Paddle either, and Paddle checkout opens a
// browser rather than starting a store subscription directly, so Android
// gets its own, more literal label instead of promising a trial.
const ANDROID_CTA_LABEL = "Continue to payment";

const statusCopy: Record<string, string> = {
    billing_issue:
        "Your store could not renew the subscription. Update the payment method, then retry.",
    grace_period:
        "Your payment needs attention, but access remains available through the grace period.",
    account_hold:
        "Your subscription is on hold until the store resolves the payment issue.",
    expired: "Your previous access has expired. Choose a plan to continue.",
    refunded: "This purchase was refunded, so access has ended.",
    revoked:
        "The store revoked this purchase. Choose a plan or contact support.",
    cancelled:
        "Your previous subscription reached its expiry date. Choose a plan to continue.",
};

// Starter is never purchased here -- it's the free tier every account gets
// automatically (see PAYWALL_ENABLED on the server), and with the paywall
// permanently off this screen's "paywall" navigation gate essentially never
// fires for a normal signed-in user any more (resolveSubscriptionAccess always
// returns authorized: true, either from a real grant or from free_mode). Kept
// working rather than deleted, since it's still reachable if the paywall is
// ever switched back on. Premium is the only tier offered here.
//
// Every benefit line below is a real, enforced difference (meal-scan.service.ts's
// daily limit, ProfileScreen's premium-only extended history range, and the
// Home banner ad gating) so this never promises something the app does not
// actually do.
export default function SubscriptionPaywallScreen() {
    const navigation = useNavigation();
    const scrollViewRef = useRef<ScrollView>(null);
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
    const [isCodeVisible, setCodeVisible] = useState(false);
    const [code, setCode] = useState("");
    const [isRedeeming, setRedeeming] = useState(false);
    const [isChecking, setChecking] = useState(false);
    const [isContinuingFree, setContinuingFree] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const [keyboardHeight, setKeyboardHeight] = useState(0);
    // Someone whose access has lapsed can reach nothing but this screen -- the
    // paywall gate is the whole navigator (see AppNavigator). Without this they
    // would have no way to stop a Paddle subscription that keeps billing, short
    // of signing out, so the cancel action has to exist here too rather than
    // only in Settings.
    const [paddleSubscription, setPaddleSubscription] =
        useState<ActivePaddleSubscription | null>(null);
    const [isCancellingSubscription, setCancellingSubscription] =
        useState(false);

    const scrollToBottom = (delay = 100) => {
        setTimeout(() => {
            scrollViewRef.current?.scrollToEnd({ animated: true });
        }, delay);
    };

    useEffect(() => {
        const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
        const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

        const showSubscription = Keyboard.addListener(showEvent, (event) => {
            const height = event.endCoordinates?.height ?? 280;
            setKeyboardHeight(height);
            scrollToBottom(50);
            scrollToBottom(200);
        });

        const hideSubscription = Keyboard.addListener(hideEvent, () => {
            setKeyboardHeight(0);
        });

        return () => {
            showSubscription.remove();
            hideSubscription.remove();
        };
    }, []);

    useEffect(() => {
        if (isCodeVisible) {
            scrollToBottom(80);
            scrollToBottom(250);
        }
    }, [isCodeVisible]);

    useEffect(() => {
        if (!isAndroid || !accessToken) return;

        let cancelled = false;

        (async () => {
            try {
                const result = await getPaddleSubscription(accessToken);
                if (!cancelled) setPaddleSubscription(result.subscription);
            } catch {
                // The purchase options below are the point of this screen and
                // must render regardless; a missing cancel link is recoverable
                // from Settings once access is restored.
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
        ? paddle.isBusy || isRedeeming || isChecking
        : isPurchasing ||
          isRestoring ||
          isPresentingCustomerCenter ||
          isRedeeming ||
          isChecking;

    // iOS prices come from the store via RevenueCat; Android prices come from
    // the shop API since Paddle checkout happens in a browser, not a native
    // store sheet. Neither is ever hardcoded, so both stay correct per
    // currency and region.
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

    // Both platforms feed the same promo formatter so rounding and the "was"
    // figure stay identical between the store sheet and Paddle checkout.
    const priceDisplayFor = (
        forTier: RevenueCatTier,
        forPeriod: RevenueCatPeriod
    ): PlanPriceDisplay | null => {
        const months = forPeriod === "yearly" ? 12 : 1;

        // Android pricing depends on region (India/Nepal/elsewhere) -- the
        // hook owns that choice.
        if (isAndroid) {
            return paddle.displayFor(forTier, forPeriod);
        }

        const identifier = REVENUECAT_PACKAGE_IDENTIFIERS[forTier][forPeriod];
        const match = (currentOffering?.availablePackages ?? []).find(
            (item) => item.identifier === identifier
        );
        if (!match) return null;

        // RevenueCat reports price in major units; the formatter works in minor.
        // Not a flat x100: yen has no minor unit, so ¥500 became ¥50,000.
        return buildPlanPriceDisplay(
            Math.round(match.product.price * 10 ** minorUnitExponent(match.product.currencyCode)),
            match.product.currencyCode,
            months
        );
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

        // Android prices come from the shop API, and the buy button below stays
        // enabled even when that fetch failed or has not returned a matching
        // plan yet -- previously it just disabled itself with no explanation,
        // which reads as "nothing happens" when someone taps it. These two
        // checks are what used to be silent no-ops; now they say why.
        if (isAndroid && paddle.isPlansError) {
            setMessage(
                "Plans couldn't be loaded. Check your connection and try again."
            );
            return;
        }
        if (isAndroid && !selectedPrice) {
            setMessage(
                "This plan isn't available right now. Please try again shortly."
            );
            return;
        }

        try {
            if (isAndroid) {
                const result = await paddle.purchase(tier, period);
                if (result.status === "redirected") {
                    setMessage(
                        "Finish your purchase on aurax.fit. Your access updates once the payment is confirmed."
                    );
                } else if (result.status === "pending") {
                    setMessage(
                        "Payment wasn't completed yet. If you already paid, access will update automatically in a moment."
                    );
                } else if (result.status === "authorized" && navigation.canGoBack()) {
                    navigation.goBack();
                }
                return;
            }

            const result = await purchasePlan(tier, period);
            if (!result) return; // Cancelled by the user.
            const nextAccess = await refresh(5, true);
            if (nextAccess?.authorized && navigation.canGoBack()) {
                navigation.goBack();
            } else if (!nextAccess?.authorized) {
                setMessage(
                    "The store confirmed your purchase. Access is still syncing; tap Continue in a moment."
                );
            }
        } catch (error) {
            // Android failures come back from our API (a 503 when Paddle pricing
            // is unverified, for one), so they need the same friendly mapping the
            // access-code path uses rather than "Request failed with status 503".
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
            if (nextAccess?.authorized && navigation.canGoBack()) {
                navigation.goBack();
                return;
            }
            setMessage(
                nextAccess?.authorized
                    ? "Purchase restored. Opening Aurax Fit..."
                    : "No active purchase was confirmed for this account yet."
            );
        } catch (error) {
            setMessage(
                error instanceof Error
                    ? error.message
                    : "Purchases could not be restored."
            );
        }
    };

    /**
     * Re-asks the server for access instead of granting anything locally.
     *
     * Starter is free now (PAYWALL_ENABLED=false), so resolveSubscriptionAccess
     * answers "authorized" and the navigation gate lets the user through on its
     * own -- this screen never has to decide that itself. Also the "Check
     * access" action the post-purchase message has always told people to tap,
     * which did not exist until now.
     *
     * Owns its own busy flag rather than going through refresh(): that helper
     * sets isChecking, which feeds isBusy, which drives the spinner on the
     * *payment* button -- so tapping this used to spin both buttons at once.
     * Deliberately kept out of isBusy for the same reason; the button disables
     * itself directly instead.
     */
    const continueFree = async () => {
        if (isBusy || isContinuingFree) return;

        if (navigation.canGoBack()) {
            navigation.goBack();
            return;
        }

        if (!userId) return;
        setMessage(null);
        setContinuingFree(true);
        try {
            const nextAccess = await refreshSubscriptionAccess(userId, {
                attempts: 3,
                authoritative: true,
            });
            if (nextAccess?.authorized && navigation.canGoBack()) {
                navigation.goBack();
            }
        } catch (error) {
            setMessage(
                getUserFriendlyApiErrorMessage(
                    error,
                    "Could not confirm access. Please try again."
                )
            );
        } finally {
            setContinuingFree(false);
        }
    };

    const redeem = async () => {
        if (!userId || isBusy) return;
        const value = code.trim();
        if (!value) {
            setMessage("Enter an access code.");
            return;
        }

        setRedeeming(true);
        setMessage(null);
        try {
            const nextAccess = await redeemAccessCodeForCurrentUser(userId, value);
            if (nextAccess?.authorized) {
                setCode("");
                if (navigation.canGoBack()) {
                    navigation.goBack();
                    return;
                }
                setMessage(
                    `${nextAccess.tier === "premium" ? "Premium" : "Starter Pack"} access granted.`
                );
            } else {
                setMessage("The code did not grant active access.");
            }
        } catch (error) {
            setMessage(
                getUserFriendlyApiErrorMessage(
                    error,
                    "The code is invalid, expired, or unavailable."
                )
            );
        } finally {
            setRedeeming(false);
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

    const renderPlanCard = (cardPeriod: RevenueCatPeriod) => {
        const isSelected = period === cardPeriod;
        const display = priceDisplayFor(tier, cardPeriod);
        const isYearly = cardPeriod === "yearly";

        return (
            <TouchableOpacity
                key={cardPeriod}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                activeOpacity={0.88}
                style={[styles.planCard, isSelected && styles.planCardSelected]}
                onPress={() => setPeriod(cardPeriod)}
            >
                <Text style={[styles.planName, isSelected && styles.planNameSelected]}>
                    {isYearly ? "Yearly" : "Monthly"}
                </Text>
                {display ? (
                    <>
                        <View style={styles.planPriceRow}>
                            {display.wasPrice ? (
                                <Text style={styles.planWasPrice}>
                                    {display.wasPrice}
                                </Text>
                            ) : null}
                            <Text
                                style={[
                                    styles.planPrice,
                                    isSelected && styles.planPriceSelected,
                                ]}
                            >
                                {display.price}
                            </Text>
                            <Text style={styles.planPriceUnit}>{display.unit}</Text>
                        </View>
                        {display.badge ? (
                            <View style={styles.promoBadge}>
                                <Text style={styles.promoBadgeText}>
                                    {display.badge}
                                </Text>
                            </View>
                        ) : null}
                        <Text
                            style={[
                                styles.planNote,
                                isSelected && styles.planNoteSelected,
                            ]}
                        >
                            {display.billingNote}
                        </Text>
                    </>
                ) : (
                    <Text
                        style={[
                            styles.planPrice,
                            isSelected && styles.planPriceSelected,
                        ]}
                    >
                        --
                    </Text>
                )}
            </TouchableOpacity>
        );
    };

    return (
        <SafeAreaView style={styles.safe}>
            <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === "ios" ? "padding" : undefined}
            >
                <ScrollView
                    ref={scrollViewRef}
                    contentContainerStyle={[
                        styles.content,
                        {
                            paddingBottom:
                                keyboardHeight > 0
                                    ? keyboardHeight + 80
                                    : isCodeVisible
                                      ? 140
                                      : spacing.xxxl,
                        },
                    ]}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                <Image source={logo} style={styles.logo} />
                <Text style={styles.title}>
                    {isUserPremium ? "Renew or switch your Gold Pass" : "Train for real this time."}
                </Text>
                <Text style={styles.subtitle}>
                    {lifecycleMessage ??
                        (isUserPremium
                            ? "Renew your Gold Pass or switch between monthly and yearly."
                            : "Unlock the full Aurax Fit experience.")}
                </Text>

                {TIER_COPY[tier].badge ? (
                    <View style={styles.tierBadge}>
                        <Text style={styles.tierBadgeText}>
                            {TIER_COPY[tier].badge}
                        </Text>
                    </View>
                ) : null}
                <Text style={styles.tierName}>{TIER_COPY[tier].name}</Text>
                <Text style={styles.tierTagline}>
                    {isUserPremium
                        ? "Keep your Gold Pass benefits going"
                        : TIER_COPY[tier].tagline}
                </Text>

                <View style={styles.highlightList}>
                    {TIER_HIGHLIGHTS[tier].map((item) => (
                        <View key={item} style={styles.highlightRow}>
                            <Ionicons
                                name="checkmark-circle"
                                size={16}
                                color={colors.accent}
                            />
                            <Text style={styles.highlightText}>{item}</Text>
                        </View>
                    ))}
                </View>

                {isAndroid && paddle.isPlansError ? (
                    <View style={styles.planLoadError}>
                        <Text style={styles.planLoadErrorText}>
                            Couldn&apos;t load plans. Check your connection
                            and try again.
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

                <View style={styles.planRow}>
                    {(["monthly", "yearly"] as RevenueCatPeriod[]).map(renderPlanCard)}
                </View>

                <TouchableOpacity
                    accessibilityRole="button"
                    // Only disabled while genuinely mid-action -- both states
                    // already show a spinner below. A missing price or a failed
                    // fetch used to disable this silently too; startPurchase()
                    // now answers a tap on those with an explicit message
                    // instead, so this button is never a dead end.
                    disabled={isBusy || isInitializing}
                    style={[
                        styles.primary,
                        (isBusy || isInitializing) && styles.disabled,
                    ]}
                    onPress={() => void startPurchase()}
                >
                    {isPurchasing || (isAndroid && isBusy) ? (
                        <ActivityIndicator color={colors.onAccent} />
                    ) : (
                        <Text style={styles.primaryText}>
                            {isUserPremium
                                ? "Renew or switch your Gold Pass"
                                : isAndroid
                                  ? ANDROID_CTA_LABEL
                                  : TRIAL_CTA_LABEL}
                        </Text>
                    )}
                </TouchableOpacity>

                {!isUserPremium ? (
                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel="Continue for free on the Starter Pack"
                        disabled={isBusy || isContinuingFree}
                        style={styles.linkButton}
                        onPress={() => void continueFree()}
                    >
                        {isContinuingFree ? (
                            <ActivityIndicator color={colors.textSecondary} />
                        ) : (
                            <Text style={styles.footerLink}>
                                Continue for free with Starter
                            </Text>
                        )}
                    </TouchableOpacity>
                ) : navigation.canGoBack() ? (
                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel="Close"
                        disabled={isBusy}
                        style={styles.linkButton}
                        onPress={() => navigation.goBack()}
                    >
                        <Text style={styles.footerLink}>Close</Text>
                    </TouchableOpacity>
                ) : null}

                {!isAndroid ? (
                    <TouchableOpacity
                        accessibilityRole="button"
                        disabled={isBusy}
                        style={styles.linkButton}
                        onPress={() => void restore()}
                    >
                        <Text style={styles.footerLink}>Restore Purchase</Text>
                    </TouchableOpacity>
                ) : null}

                {isCodeVisible ? (
                    <View style={styles.codeRow}>
                        <TextInput
                            accessibilityLabel="Access code"
                            value={code}
                            onChangeText={setCode}
                            placeholder="ENTER CODE"
                            placeholderTextColor={colors.textMuted}
                            autoCapitalize="characters"
                            autoCorrect={false}
                            maxLength={128}
                            autoFocus
                            onFocus={() => {
                                scrollToBottom(50);
                                scrollToBottom(200);
                            }}
                            style={styles.input}
                        />
                        <TouchableOpacity
                            accessibilityRole="button"
                            disabled={isBusy || !code.trim()}
                            style={[
                                styles.redeem,
                                (isBusy || !code.trim()) && styles.disabled,
                            ]}
                            onPress={() => void redeem()}
                        >
                            {isRedeeming ? (
                                <ActivityIndicator color={colors.onAccent} />
                            ) : (
                                <Text style={styles.redeemText}>Apply</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                ) : (
                    <TouchableOpacity
                        accessibilityRole="button"
                        disabled={isBusy}
                        style={styles.linkButton}
                        onPress={() => {
                            setCodeVisible(true);
                            scrollToBottom(80);
                        }}
                    >
                        <Text style={styles.footerLink}>Have an access code?</Text>
                    </TouchableOpacity>
                )}

                {message || accessError || revenueCatError?.message ? (
                    <Text accessibilityRole="alert" style={styles.message}>
                        {message ?? accessError ?? revenueCatError?.message}
                    </Text>
                ) : null}

                {paddleSubscription?.cancellable ? (
                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel="Cancel your Aurax Fit subscription"
                        accessibilityState={{ disabled: isCancellingSubscription }}
                        disabled={isCancellingSubscription}
                        style={styles.linkButton}
                        onPress={confirmCancelSubscription}
                    >
                        <Text style={styles.footerLink}>
                            {isCancellingSubscription
                                ? "Cancelling..."
                                : "Cancel subscription"}
                        </Text>
                    </TouchableOpacity>
                ) : null}

                {isCustomerCenterSupported && hasPurchaseHistory ? (
                    <TouchableOpacity
                        accessibilityRole="button"
                        disabled={isBusy}
                        style={styles.linkButton}
                        onPress={() => void manage()}
                    >
                        <Text style={styles.footerLink}>
                            Manage subscription or get help
                        </Text>
                    </TouchableOpacity>
                ) : null}

                <TouchableOpacity
                    accessibilityRole="button"
                    disabled={isBusy}
                    style={styles.linkButton}
                    onPress={() => void logout()}
                >
                    <Text style={styles.logout}>Sign out</Text>
                </TouchableOpacity>

                {accessPhase === "error" ? (
                    <Text style={styles.footnote}>
                        Aurax Fit stays locked whenever the server cannot verify access.
                        Your account data remains safe.
                    </Text>
                ) : null}
            </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}
