import { Ionicons } from "@expo/vector-icons";
import axios from "axios";
import React, { useState } from "react";
import {
    ActivityIndicator,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import type { MembershipPlan, ShopBanner } from "../../api/shop";
import TopToast from "../../components/TopToast";
import RewardedAdButton from "../../components/ads/RewardedAdButton";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import {
    useClaimAdRewardMutation,
    useCreateMembershipOrderMutation,
    usePurchaseBannerMutation,
} from "../../hooks/mutations/useShopMutation";
import { useShopQuery } from "../../hooks/queries/useShopQuery";
import { useAdEligibility } from "../../hooks/useAdEligibility";
import { styles } from "../../styling/Page/shopStyles";
import { colors } from "../../styling/theme";

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

const premiumBenefits: { icon: IoniconName; label: string }[] = [
    { icon: "ban-outline", label: "Ad-free" },
    { icon: "analytics-outline", label: "Analytics" },
    { icon: "calendar-outline", label: "Challenges" },
    { icon: "headset-outline", label: "Support" },
    { icon: "gift-outline", label: "More perks" },
];

const formatCoins = (coins: number) => coins.toLocaleString();

const formatPlanPrice = (plan: MembershipPlan) => {
    const amount = (plan.priceMinor / 100).toLocaleString("en-IN");
    return plan.currency === "INR" ? `\u20B9${amount}` : `${plan.currency} ${amount}`;
};

const formatDuration = (days: number) =>
    days === 365 ? "12 months" : `${days} days`;

const createIdempotencyKey = (scope: string) =>
    `${scope}:${Date.now()}:${Math.random().toString(36).slice(2)}`;

const getErrorMessage = (error: unknown, fallback: string) => {
    if (axios.isAxiosError<{ message?: string }>(error)) {
        return error.response?.data?.message ?? fallback;
    }

    return error instanceof Error ? error.message : fallback;
};

function CoinIcon({ size = 24 }: { size?: number }) {
    return (
        <View
            style={[
                styles.coinIcon,
                { width: size, height: size, borderRadius: size / 2 },
            ]}
        >
            <Text
                style={[
                    styles.coinIconText,
                    { fontSize: Math.max(10, size * 0.45) },
                ]}
            >
                C
            </Text>
        </View>
    );
}

function PlanCard({
    plan,
    fullWidth,
    pending,
    active,
    onChoose,
}: {
    plan: MembershipPlan;
    fullWidth: boolean;
    pending: boolean;
    active: boolean;
    onChoose: () => void;
}) {
    return (
        <View style={[styles.planCard, fullWidth && styles.planCardFull]}>
            {plan.badge ? (
                <View style={styles.popularBadge}>
                    <Text style={styles.popularBadgeText}>{plan.badge}</Text>
                </View>
            ) : null}

            <Text style={styles.planTitle}>{plan.title}</Text>
            <View style={styles.priceRow}>
                <Text style={styles.planPrice}>{formatPlanPrice(plan)}</Text>
                <View style={styles.durationPill}>
                    <Text style={styles.durationText}>
                        {formatDuration(plan.durationDays)}
                    </Text>
                </View>
            </View>

            <View style={styles.planDivider} />

            <View style={styles.benefitList}>
                {plan.benefits.map((benefit) => (
                    <View key={benefit} style={styles.benefitRow}>
                        <Ionicons
                            name="checkmark"
                            size={16}
                            color={colors.accent}
                        />
                        <Text style={styles.benefitText}>{benefit}</Text>
                    </View>
                ))}
            </View>

            <TouchableOpacity
                activeOpacity={0.86}
                style={[
                    styles.chooseButton,
                    (pending || active) && styles.buttonDisabled,
                ]}
                onPress={onChoose}
                disabled={pending || active}
            >
                <Text style={styles.chooseButtonText}>
                    {active
                        ? "Current plan"
                        : pending
                        ? "Creating order..."
                        : `Choose ${plan.title.replace(" Membership", "")}`}
                </Text>
            </TouchableOpacity>
        </View>
    );
}

export default function ShopScreen() {
    const { width } = useWindowDimensions();
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [pendingPlanId, setPendingPlanId] = useState<string | null>(null);
    const [pendingBannerId, setPendingBannerId] = useState<string | null>(null);
    const shopQuery = useShopQuery();
    const claimAdMutation = useClaimAdRewardMutation();
    const purchaseBannerMutation = usePurchaseBannerMutation();
    const createOrderMutation = useCreateMembershipOrderMutation();
    const { isFreeUser } = useAdEligibility();
    const compactPlans = width < 680;
    const shop = shopQuery.data?.shop;

    async function handleRewardEarned() {
        if (!shop || shop.adReward.remainingToday <= 0) {
            setToastMsg("Daily ad reward limit reached.");
            return;
        }

        try {
            const response = await claimAdMutation.mutateAsync(
                createIdempotencyKey("ad")
            );
            setToastMsg(response.message);
        } catch (error) {
            setToastMsg(getErrorMessage(error, "Failed to claim ad reward."));
        }
    }

    const handleChoosePlan = async (plan: MembershipPlan) => {
        if (shop?.activeSubscription?.planId === plan.id) {
            setToastMsg("This is your current membership plan.");
            return;
        }

        setPendingPlanId(plan.id);

        try {
            const response = await createOrderMutation.mutateAsync({
                planId: plan.id,
                idempotencyKey: createIdempotencyKey(`membership:${plan.id}`),
            });
            setToastMsg(response.message);
        } catch (error) {
            setToastMsg(
                getErrorMessage(error, "Failed to create membership order.")
            );
        } finally {
            setPendingPlanId(null);
        }
    };

    const handleBuyBanner = async (banner: ShopBanner) => {
        if (banner.owned) {
            setToastMsg("You already own this banner.");
            return;
        }

        setPendingBannerId(banner.id);

        try {
            const response = await purchaseBannerMutation.mutateAsync({
                bannerId: banner.id,
                idempotencyKey: createIdempotencyKey(`banner:${banner.id}`),
            });
            setToastMsg(response.message);
        } catch (error) {
            setToastMsg(getErrorMessage(error, "Failed to purchase banner."));
        } finally {
            setPendingBannerId(null);
        }
    };

    return (
        <SafeAreaView style={styles.container} edges={["left", "right"]}>
            <View style={styles.glowTop} />
            <View style={styles.glowLeft} />
            <View style={styles.glowRight} />
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />

            <SmoothScrollView contentContainerStyle={styles.scrollContent}>
                <View style={styles.header}>
                    <View style={styles.headerCopy}>
                        <Text style={styles.eyebrow}>Aura Rewards</Text>
                        <Text style={styles.title}>Shop</Text>
                        <Text style={styles.subtitle}>
                            Earn coins, unlock premium features, and grow your best
                            self.
                        </Text>
                    </View>

                    <View style={styles.balanceCard}>
                        <CoinIcon size={34} />
                        <View>
                            <Text style={styles.balanceLabel}>Balance</Text>
                            <Text style={styles.balanceValue}>
                                {formatCoins(shop?.wallet.balance ?? 0)}
                            </Text>
                        </View>
                    </View>
                </View>

                {shopQuery.isLoading ? (
                    <View style={styles.stateCard}>
                        <ActivityIndicator color={colors.accent} />
                        <Text style={styles.stateText}>Loading your shop...</Text>
                    </View>
                ) : null}

                {shopQuery.isError ? (
                    <View style={styles.stateCard}>
                        <Text style={styles.stateTitle}>Shop unavailable</Text>
                        <Text style={styles.stateText}>
                            {getErrorMessage(
                                shopQuery.error,
                                "Could not load the shop."
                            )}
                        </Text>
                        <TouchableOpacity
                            activeOpacity={0.86}
                            style={styles.retryButton}
                            onPress={() => void shopQuery.refetch()}
                        >
                            <Text style={styles.retryButtonText}>Try again</Text>
                        </TouchableOpacity>
                    </View>
                ) : null}

                {shop ? (
                    <>
                        {isFreeUser ? (
                            <View style={styles.adCard}>
                                <View style={styles.adIconWrap}>
                                    <Ionicons
                                        name="play"
                                        size={30}
                                        color={colors.accent}
                                    />
                                </View>

                                <View style={styles.adCopy}>
                                    <Text style={styles.adTitle}>Watch Ads</Text>
                                    <Text style={styles.adSubtitle}>
                                        Watch a short rewarded ad and earn 30 coins.
                                    </Text>
                                    <Text style={styles.adMeta}>
                                        {shop.adReward.watchedToday} /{" "}
                                        {shop.adReward.dailyLimit} ads watched today
                                    </Text>
                                </View>

                                <RewardedAdButton
                                    disabled={
                                        claimAdMutation.isPending ||
                                        shop.adReward.remainingToday <= 0
                                    }
                                    onRewardEarned={handleRewardEarned}
                                    onMessage={setToastMsg}
                                />
                            </View>
                        ) : null}

                        <View style={styles.sectionHeader}>
                            <Text style={styles.sectionTitle}>Membership</Text>
                            <Text style={styles.sectionSubtitle}>
                                Unlock premium features and maximize your progress.
                            </Text>
                        </View>

                        <View style={styles.planGrid}>
                            {shop.membershipPlans.map((plan) => (
                                <PlanCard
                                    key={plan.id}
                                    plan={plan}
                                    fullWidth={compactPlans}
                                    pending={pendingPlanId === plan.id}
                                    active={
                                        shop.activeSubscription?.planId === plan.id
                                    }
                                    onChoose={() => void handleChoosePlan(plan)}
                                />
                            ))}
                        </View>

                        <View style={styles.sectionHeadingRow}>
                            <Text style={styles.sectionTitle}>Premium Banners</Text>
                            <Text style={styles.viewAllText}>View all</Text>
                        </View>

                        <View style={styles.bannerList}>
                            {shop.banners.map((banner) => (
                                <View key={banner.id} style={styles.bannerCard}>
                                    <View style={styles.bannerPreview}>
                                        <Ionicons
                                            name="ribbon-outline"
                                            size={24}
                                            color={colors.accent}
                                        />
                                    </View>
                                    <View style={styles.bannerCopy}>
                                        <Text style={styles.bannerTitle}>
                                            {banner.title}
                                        </Text>
                                        <Text style={styles.bannerSubtitle}>
                                            {banner.subtitle}
                                        </Text>
                                    </View>
                                    <TouchableOpacity
                                        activeOpacity={0.86}
                                        style={[
                                            styles.coinButton,
                                            banner.owned && styles.coinButtonOwned,
                                            pendingBannerId === banner.id &&
                                                styles.buttonDisabled,
                                        ]}
                                        onPress={() => void handleBuyBanner(banner)}
                                        disabled={
                                            banner.owned ||
                                            pendingBannerId === banner.id
                                        }
                                    >
                                        {banner.owned ? (
                                            <Ionicons
                                                name="checkmark-circle"
                                                size={18}
                                                color={colors.success}
                                            />
                                        ) : (
                                            <CoinIcon size={18} />
                                        )}
                                        <Text
                                            style={[
                                                styles.coinButtonText,
                                                banner.owned &&
                                                    styles.coinButtonOwnedText,
                                            ]}
                                        >
                                            {pendingBannerId === banner.id
                                                ? "..."
                                                : banner.owned
                                                  ? "Owned"
                                                  : banner.priceCoins}
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            ))}
                        </View>

                        <Text
                            style={[styles.sectionTitle, styles.premiumTitle]}
                        >
                            Why Go Premium?
                        </Text>
                        <View style={styles.premiumBenefits}>
                            {premiumBenefits.map((benefit) => (
                                <View
                                    key={benefit.label}
                                    style={styles.premiumBenefit}
                                >
                                    <View style={styles.premiumBenefitIcon}>
                                        <Ionicons
                                            name={benefit.icon}
                                            size={21}
                                            color={colors.accent}
                                        />
                                    </View>
                                    <Text style={styles.premiumBenefitText}>
                                        {benefit.label}
                                    </Text>
                                </View>
                            ))}
                        </View>
                    </>
                ) : null}
            </SmoothScrollView>
        </SafeAreaView>
    );
}
