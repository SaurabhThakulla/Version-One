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

import { getUserFriendlyApiErrorMessage } from "../api/axios";
import { TIER_COPY, TIER_HIGHLIGHTS } from "../config/membershipBenefits";
import { buildPlanPriceDisplay } from "../config/membershipPromo";
import type { RevenueCatPeriod, RevenueCatTier } from "../config/revenueCat";
import { usePaddleMembershipCheckout } from "../hooks/usePaddleMembershipCheckout";
import { styles } from "../styling/Page/paywallStyles";
import { colors } from "../styling/theme";

type PaddleMembershipPickerProps = {
    visible: boolean;
    onClose: () => void;
    onMessage: (message: string) => void;
};

/**
 * Android's "change plan" surface from Settings. SubscriptionPaywallScreen
 * only mounts before a user is authorized (see AppNavigator's access gate),
 * so an already-subscribed or upgrading user needs this reachable from
 * Settings instead -- it reuses the same tier/period picker shape, sourced
 * from usePaddleMembershipCheckout instead of RevenueCat.
 */
export default function PaddleMembershipPicker({
    visible,
    onClose,
    onMessage,
}: PaddleMembershipPickerProps) {
    const [tier, setTier] = useState<RevenueCatTier>("premium");
    const [period, setPeriod] = useState<RevenueCatPeriod>("yearly");
    const {
        planFor,
        priceFor,
        purchase,
        isBusy,
        isLoadingPlans,
        isPlansError,
        refetchPlans,
    } = usePaddleMembershipCheckout();

    const selectedPrice = priceFor(tier, period);
    // Prefer the catalogue's own benefits so copy changes ship from the server,
    // and fall back to the bundled list when the tier has no plan row yet.
    const selectedPlan = planFor(tier, period);
    const benefits = selectedPlan?.benefits?.length
        ? selectedPlan.benefits
        : TIER_HIGHLIGHTS[tier];

    // Same formatter the paywall uses, so both surfaces round identically.
    const priceDisplayFor = (cardPeriod: RevenueCatPeriod) => {
        const plan = planFor(tier, cardPeriod);
        return plan
            ? buildPlanPriceDisplay(
                  plan.priceMinor,
                  plan.currency,
                  cardPeriod === "yearly" ? 12 : 1
              )
            : null;
    };

    const handleBuy = async () => {
        if (isBusy) return;

        if (isPlansError) {
            onMessage(
                "Plans couldn't be loaded. Check your connection and tap Retry above."
            );
            return;
        }

        if (!selectedPlan || !selectedPrice) {
            onMessage(
                "This plan isn't available right now. Please try again shortly."
            );
            return;
        }

        try {
            const result = await purchase(tier, period);
            if (result.status === "pending") {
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
            <View style={styles.safe}>
                {/* Scrolls because the benefit list makes the sheet taller than
                    a short screen can hold. */}
                <ScrollView
                    contentContainerStyle={{ padding: 24 }}
                    showsVerticalScrollIndicator={false}
                >
                    <Text style={styles.title}>Choose your plan</Text>
                    <Text style={styles.subtitle}>
                        Paid through Paddle. Access unlocks right after
                        payment.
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

                    <View style={styles.tierToggle} accessibilityRole="tablist">
                        {(["starter", "premium"] as RevenueCatTier[]).map(
                            (option) => (
                                <TouchableOpacity
                                    key={option}
                                    accessibilityRole="tab"
                                    accessibilityState={{
                                        selected: tier === option,
                                    }}
                                    activeOpacity={0.88}
                                    style={[
                                        styles.tierOption,
                                        tier === option &&
                                            styles.tierOptionSelected,
                                    ]}
                                    onPress={() => setTier(option)}
                                >
                                    <Text
                                        style={[
                                            styles.tierOptionText,
                                            tier === option &&
                                                styles.tierOptionTextSelected,
                                        ]}
                                    >
                                        {option === "starter"
                                            ? "Starter"
                                            : "Premium"}
                                    </Text>
                                </TouchableOpacity>
                            )
                        )}
                    </View>

                    {TIER_COPY[tier].badge ? (
                        <View style={styles.tierBadge}>
                            <Text style={styles.tierBadgeText}>
                                {TIER_COPY[tier].badge}
                            </Text>
                        </View>
                    ) : null}
                    <Text style={styles.tierName}>{TIER_COPY[tier].name}</Text>
                    <Text style={styles.tierTagline}>
                        {TIER_COPY[tier].tagline}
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
                                                    {display.wasPerMonth ? (
                                                        <Text style={styles.planWasPrice}>
                                                            {display.wasPerMonth}
                                                        </Text>
                                                    ) : null}
                                                    <Text
                                                        style={[
                                                            styles.planPrice,
                                                            isSelected &&
                                                                styles.planPriceSelected,
                                                        ]}
                                                    >
                                                        {display.perMonth}
                                                    </Text>
                                                    <Text style={styles.planPriceUnit}>
                                                        / month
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
                                Continue to payment
                            </Text>
                        )}
                    </TouchableOpacity>

                    <TouchableOpacity
                        accessibilityRole="button"
                        disabled={isBusy}
                        style={styles.linkButton}
                        onPress={onClose}
                    >
                        <Text style={styles.footerLink}>Cancel</Text>
                    </TouchableOpacity>
                </ScrollView>
            </View>
        </Modal>
    );
}
