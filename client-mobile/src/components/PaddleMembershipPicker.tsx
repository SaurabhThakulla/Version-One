import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import {
    ActivityIndicator,
    Modal,
    ScrollView,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { getUserFriendlyApiErrorMessage } from "../api/axios";
import { TIER_COPY, TIER_HIGHLIGHTS } from "../config/membershipBenefits";
import type { RevenueCatPeriod, RevenueCatTier } from "../config/revenueCat";
import { usePaddleMembershipCheckout } from "../hooks/usePaddleMembershipCheckout";
import { useSubscriptionAccessStore } from "../store/subscriptionAccessStore";
import { styles } from "../styling/Page/paywallStyles";
import { colors } from "../styling/theme";

type PaddleMembershipPickerProps = {
    visible: boolean;
    onClose: () => void;
    onMessage: (message: string) => void;
};

// Starter is never purchased here -- it's the free tier every account gets
// automatically (see PAYWALL_ENABLED on the server). Premium is the only
// thing Paddle sells, so this picker has no tier to choose, only a period.
const tier: RevenueCatTier = "premium";

/**
 * Android's "change plan" surface from Settings. SubscriptionPaywallScreen
 * only mounts before a user is authorized (see AppNavigator's access gate),
 * so an already-subscribed or upgrading user needs this reachable from
 * Settings instead -- it reuses the same period picker shape, sourced from
 * usePaddleMembershipCheckout instead of RevenueCat.
 */
export default function PaddleMembershipPicker({
    visible,
    onClose,
    onMessage,
}: PaddleMembershipPickerProps) {
    const serverAccess = useSubscriptionAccessStore((state) => state.access);
    const isUserPremium =
        Boolean(serverAccess?.authorized) && serverAccess?.tier === "premium";
    const [period, setPeriod] = useState<RevenueCatPeriod>("yearly");
    const {
        planFor,
        priceFor,
        displayFor,
        purchase,
        isBusy,
        isLoadingPlans,
        isPlansError,
        refetchPlans,
        region,
    } = usePaddleMembershipCheckout();

    const paidWith = region === "india" ? "Paid by UPI" : "Paid through Paddle";
    const selectedPrice = priceFor(tier, period);
    // Prefer the catalogue's own benefits so copy changes ship from the server,
    // and fall back to the bundled list when the tier has no plan row yet.
    const selectedPlan = planFor(tier, period);
    const benefits = selectedPlan?.benefits?.length
        ? selectedPlan.benefits
        : TIER_HIGHLIGHTS[tier];

    // Same formatter the paywall uses, so both surfaces round identically.
    const priceDisplayFor = (cardPeriod: RevenueCatPeriod) =>
        displayFor(tier, cardPeriod);

    const handleBuy = async () => {
        if (isBusy) return;

        if (isPlansError) {
            onMessage(
                "Plans couldn't be loaded. Check your connection and tap Retry above."
            );
            return;
        }

        // Nepal has no catalogue plan to check -- checkout is on aurax.fit.
        if (!selectedPrice || (region !== "nepal" && !selectedPlan)) {
            onMessage(
                "This plan isn't available right now. Please try again shortly."
            );
            return;
        }

        try {
            const result = await purchase(tier, period);
            if (result.status === "redirected") {
                onMessage(
                    "Finish your purchase on aurax.fit. Your plan updates once the payment is confirmed."
                );
                onClose();
            } else if (result.status === "pending") {
                onMessage(
                    "Payment wasn't completed yet. If you already paid, access will update automatically in a moment."
                );
            } else {
                onMessage("Your plan is now active.");
                onClose();
            }
        } catch (error) {
            // Failures come back from our API (a 503 when Paddle pricing cannot
            // be verified, for one), so map them rather than surfacing
            // "Request failed with status code 503".
            onMessage(
                getUserFriendlyApiErrorMessage(
                    error,
                    "The purchase could not be completed."
                )
            );
        }
    };

    return (
        <Modal
            visible={visible}
            transparent
            animationType="slide"
            statusBarTranslucent
            navigationBarTranslucent
            onRequestClose={() => (isBusy ? null : onClose())}
        >
            <SafeAreaView style={styles.safe}>
                {/* Scrolls because the benefit list makes the sheet taller than
                    a short screen can hold. */}
                <ScrollView
                    contentContainerStyle={[styles.content, { padding: 24, paddingTop: 24 }]}
                    showsVerticalScrollIndicator={false}
                >
                    <Text style={styles.title}>
                        {isUserPremium ? "Renew or switch your Gold Pass" : "Get a Gold Pass"}
                    </Text>
                    <Text style={styles.subtitle}>
                        {isUserPremium
                            ? `Renew your Gold Pass or switch between monthly and yearly. ${paidWith} -- your new time is added on top of what you already have.`
                            : `Starter is already included on your account, free. ${paidWith} -- access unlocks once the payment is confirmed.`}
                    </Text>

                    {isPlansError ? (
                        // Previously the buy button just went quietly disabled
                        // here -- no spinner, no error, indistinguishable from a
                        // dead tap. Plans failing to load is the single most
                        // common reason "nothing happens" when someone presses
                        // Continue, so it gets its own message and a retry
                        // instead of falling through to a silent no-op.
                        <View style={styles.planLoadError}>
                            <Text style={styles.planLoadErrorText}>
                                Couldn&apos;t load plans. Check your
                                connection and try again.
                            </Text>
                            <TouchableOpacity
                                accessibilityRole="button"
                                style={styles.planLoadRetry}
                                onPress={() => void refetchPlans()}
                            >
                                <Text style={styles.planLoadRetryText}>
                                    Retry
                                </Text>
                            </TouchableOpacity>
                        </View>
                    ) : null}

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
                        {benefits.map((item) => (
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

                    <View style={styles.planRow}>
                        {(["monthly", "yearly"] as RevenueCatPeriod[]).map(
                            (cardPeriod) => {
                                const isSelected = period === cardPeriod;
                                const display = priceDisplayFor(cardPeriod);
                                const isYearly = cardPeriod === "yearly";

                                return (
                                    <TouchableOpacity
                                        key={cardPeriod}
                                        accessibilityRole="radio"
                                        accessibilityState={{
                                            selected: isSelected,
                                        }}
                                        activeOpacity={0.88}
                                        style={[
                                            styles.planCard,
                                            isSelected &&
                                                styles.planCardSelected,
                                        ]}
                                        onPress={() => setPeriod(cardPeriod)}
                                    >
                                        <Text
                                            style={[
                                                styles.planName,
                                                isSelected &&
                                                    styles.planNameSelected,
                                            ]}
                                        >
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
                                                            isSelected &&
                                                                styles.planPriceSelected,
                                                        ]}
                                                    >
                                                        {display.price}
                                                    </Text>
                                                    <Text style={styles.planPriceUnit}>
                                                        {display.unit}
                                                    </Text>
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
                                                        isSelected &&
                                                            styles.planNoteSelected,
                                                    ]}
                                                >
                                                    {display.billingNote}
                                                </Text>
                                            </>
                                        ) : (
                                            <Text
                                                style={[
                                                    styles.planPrice,
                                                    isSelected &&
                                                        styles.planPriceSelected,
                                                ]}
                                            >
                                                --
                                            </Text>
                                        )}
                                    </TouchableOpacity>
                                );
                            }
                        )}
                    </View>

                    <TouchableOpacity
                        accessibilityRole="button"
                        // Only disabled while genuinely mid-action, both of which
                        // already show a spinner. A missing plan or a failed
                        // catalogue fetch used to disable this silently too --
                        // now handleBuy() answers a tap on those with an explicit
                        // message instead, so the button is never a dead end.
                        disabled={isBusy || isLoadingPlans}
                        style={[
                            styles.primary,
                            (isBusy || isLoadingPlans) && styles.disabled,
                        ]}
                        onPress={() => void handleBuy()}
                    >
                        {isBusy || isLoadingPlans ? (
                            <ActivityIndicator color={colors.onAccent} />
                        ) : (
                            <Text style={styles.primaryText}>
                                {isUserPremium
                                    ? "Renew or switch your Gold Pass"
                                    : "Continue to payment"}
                            </Text>
                        )}
                    </TouchableOpacity>

                    {!isUserPremium ? (
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Continue for free on the Starter Pack"
                            disabled={isBusy}
                            style={styles.linkButton}
                            onPress={onClose}
                        >
                            <Text style={styles.footerLink}>
                                Continue for free with Starter
                            </Text>
                        </TouchableOpacity>
                    ) : (
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Close"
                            disabled={isBusy}
                            style={styles.linkButton}
                            onPress={onClose}
                        >
                            <Text style={styles.footerLink}>Close</Text>
                        </TouchableOpacity>
                    )}
                </ScrollView>
            </SafeAreaView>
        </Modal>
    );
}
