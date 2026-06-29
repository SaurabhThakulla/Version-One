import { Ionicons } from "@expo/vector-icons";
import axios from "axios";
import React, { useState } from "react";
import {
    ActivityIndicator,
    Image,
    Linking,
    Modal,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import type {
    AdRewardVerificationMode,
    CoinPass,
    MembershipPlan,
    ProfileShopItem,
    ShopBanner,
} from "../../api/shop";
import TopToast from "../../components/TopToast";
import RewardedAdButton from "../../components/ads/RewardedAdButton";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import {
    useClaimAdRewardMutation,
    useCreateAdRewardSessionMutation,
    useCreateMembershipOrderMutation,
    useBuyProfileFrameMutation,
    usePurchaseMembershipMutation,
    usePurchaseBannerMutation,
} from "../../hooks/mutations/useShopMutation";
import { useProfileFramesQuery, useShopQuery } from "../../hooks/queries/useShopQuery";
import { styles } from "../../styling/Page/shopStyles";
import { colors } from "../../styling/theme";

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];
type PurchaseConfirmation =
    | { type: "membership"; plan: MembershipPlan }
    | { type: "coin-pass"; pass: CoinPass }
    | { type: "banner"; banner: ShopBanner }
    | { type: "frame"; frame: ProfileShopItem };

const premiumBenefits: { icon: IoniconName; label: string }[] = [
    { icon: "ban-outline", label: "Ad-free" },
    { icon: "analytics-outline", label: "Analytics" },
    { icon: "calendar-outline", label: "Challenges" },
    { icon: "headset-outline", label: "Support" },
    { icon: "gift-outline", label: "More perks" },
];

const formatCoins = (coins: number | null | undefined) =>
    Number.isFinite(coins) ? Number(coins).toLocaleString() : "0";

const formatMembershipPrice = (plan: MembershipPlan) => {
    const priceMinor = Number.isFinite(plan.priceMinor) ? plan.priceMinor : 0;
    const amount = priceMinor / 100;

    return plan.currency === "INR"
        ? `\u20B9${amount.toLocaleString("en-IN")}`
        : `${plan.currency} ${amount.toLocaleString()}`;
};

const formatDuration = (days: number) =>
    days === 1 ? "1 day" : days === 365 ? "1 year" : `${days} days`;

const formatResetDate = (value: string) => {
    const resetDate = new Date(value);

    if (Number.isNaN(resetDate.getTime())) {
        return "next month";
    }

    return resetDate.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
    });
};

const createIdempotencyKey = (scope: string) =>
    `${scope}:${Date.now()}:${Math.random().toString(36).slice(2)}`;

const getErrorMessage = (error: unknown, fallback: string) => {
    if (axios.isAxiosError<{ message?: string }>(error)) {
        return error.response?.data?.message ?? fallback;
    }

    return error instanceof Error ? error.message : fallback;
};

function getPurchaseConfirmationCopy(confirmation: PurchaseConfirmation) {
    if (confirmation.type === "membership") {
        return {
            title: "Confirm membership",
            itemName: confirmation.plan.title,
            costLabel: formatMembershipPrice(confirmation.plan),
            detail: `Premium access for ${formatDuration(confirmation.plan.durationDays)}.`,
        };
    }

    if (confirmation.type === "coin-pass") {
        return {
            title: "Confirm coin purchase",
            itemName: confirmation.pass.title,
            costLabel: `${formatCoins(confirmation.pass.priceCoins)} coins`,
            detail: `Premium access for ${formatDuration(confirmation.pass.durationDays)}.`,
        };
    }

    if (confirmation.type === "banner") {
        return {
            title: "Confirm banner purchase",
            itemName: confirmation.banner.title,
            costLabel: `${formatCoins(confirmation.banner.priceCoins)} coins`,
            detail: confirmation.banner.subtitle,
        };
    }

    return {
        title: "Confirm frame purchase",
        itemName: confirmation.frame.name,
        costLabel: `${formatCoins(confirmation.frame.priceCoins)} coins`,
        detail: "Profile frame",
    };
}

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
    checkoutEnabled,
    onChoose,
}: {
    plan: MembershipPlan;
    fullWidth: boolean;
    pending: boolean;
    active: boolean;
    checkoutEnabled: boolean;
    onChoose: () => void;
}) {
    const monthlyLimit = plan.monthlyPurchaseLimit;
    const isMonthlyLimitBlocked = Boolean(monthlyLimit && !monthlyLimit.allowed);
    const resetLabel = monthlyLimit ? formatResetDate(monthlyLimit.resetAt) : "";
    const monthlyLimitTitle = (() => {
        if (!monthlyLimit) return null;
        if (monthlyLimit.status === "pending") return "Checkout started this month";
        if (monthlyLimit.status === "purchased") return "Used this month";
        return "Available this month";
    })();
    const monthlyLimitSubtitle = monthlyLimit
        ? monthlyLimit.allowed
            ? `One purchase before ${resetLabel}`
            : `Can buy again on ${resetLabel}`
        : null;

    return (
        <View style={[styles.planCard, fullWidth && styles.planCardFull]}>
            {plan.badge ? (
                <View style={styles.popularBadge}>
                    <Text style={styles.popularBadgeText}>{plan.badge}</Text>
                </View>
            ) : null}

            <Text style={styles.planTitle}>{plan.title}</Text>
            <View style={styles.priceRow}>
                <Text style={styles.planPrice}>{formatMembershipPrice(plan)}</Text>
                <View style={styles.durationPill}>
                    <Text style={styles.durationText}>
                        {formatDuration(plan.durationDays)}
                    </Text>
                </View>
            </View>

            {monthlyLimit && monthlyLimitTitle ? (
                <View
                    style={[
                        styles.planStatusBox,
                        monthlyLimit.allowed
                            ? styles.planStatusBoxAvailable
                            : styles.planStatusBoxLocked,
                    ]}
                >
                    <Ionicons
                        name={
                            monthlyLimit.allowed
                                ? "checkmark-circle-outline"
                                : monthlyLimit.status === "pending"
                                  ? "time-outline"
                                  : "lock-closed-outline"
                        }
                        size={16}
                        color={monthlyLimit.allowed ? colors.success : colors.warning}
                    />
                    <View style={styles.planStatusCopy}>
                        <Text
                            style={[
                                styles.planStatusTitle,
                                monthlyLimit.allowed
                                    ? styles.planStatusTitleAvailable
                                    : styles.planStatusTitleLocked,
                            ]}
                        >
                            {monthlyLimitTitle}
                        </Text>
                        <Text style={styles.planStatusSubtitle}>
                            {monthlyLimitSubtitle}
                        </Text>
                    </View>
                </View>
            ) : null}

            <View style={styles.planDivider} />

            <View style={styles.benefitList}>
                {(Array.isArray(plan.benefits) ? plan.benefits : []).map((benefit) => (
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
                    (pending || active || !checkoutEnabled || isMonthlyLimitBlocked) &&
                        styles.buttonDisabled,
                ]}
                onPress={onChoose}
                disabled={pending || active || !checkoutEnabled || isMonthlyLimitBlocked}
            >
                <Text style={styles.chooseButtonText}>
                    {active
                        ? "Current plan"
                        : !checkoutEnabled
                          ? "Checkout coming soon"
                        : isMonthlyLimitBlocked
                          ? monthlyLimit?.status === "pending"
                              ? "Checkout already started"
                              : "Available next month"
                        : pending
                          ? "Creating order..."
                          : `Choose ${plan.title.replace(" Membership", "")}`}
                </Text>
            </TouchableOpacity>
        </View>
    );
}

function CoinPassRow({
    pass,
    pending,
    disabled,
    onBuy,
}: {
    pass: CoinPass;
    pending: boolean;
    disabled: boolean;
    onBuy: () => void;
}) {
    const monthlyLimit = pass.monthlyPurchaseLimit;
    const isMonthlyLimitBlocked = Boolean(monthlyLimit && !monthlyLimit.allowed);
    const resetLabel = monthlyLimit ? formatResetDate(monthlyLimit.resetAt) : "";

    return (
        <View style={styles.bannerCard}>
            <View style={styles.bannerPreview}>
                <Ionicons
                    name={pass.durationDays === 1 ? "flash-outline" : "calendar-outline"}
                    size={24}
                    color={colors.accent}
                />
            </View>
            <View style={styles.bannerCopy}>
                <Text style={styles.bannerTitle}>{pass.title}</Text>
                <Text style={styles.bannerSubtitle}>
                    {isMonthlyLimitBlocked
                        ? `Used this month · resets ${resetLabel}`
                        : `Premium access for ${formatDuration(pass.durationDays)}`}
                </Text>
            </View>
            <TouchableOpacity
                activeOpacity={0.86}
                style={[
                    styles.coinButton,
                    (pending || disabled || isMonthlyLimitBlocked) &&
                        styles.buttonDisabled,
                ]}
                onPress={onBuy}
                disabled={pending || disabled || isMonthlyLimitBlocked}
            >
                {isMonthlyLimitBlocked ? (
                    <Ionicons
                        name="lock-closed-outline"
                        size={18}
                        color={colors.warning}
                    />
                ) : (
                    <CoinIcon size={18} />
                )}
                <Text style={styles.coinButtonText}>
                    {isMonthlyLimitBlocked
                        ? "Next month"
                        : pending
                          ? "..."
                          : formatCoins(pass.priceCoins)}
                </Text>
            </TouchableOpacity>
        </View>
    );
}

function ProfileCustomizationRow({
    item,
    pending,
    disabled,
    onBuy,
}: {
    item: ProfileShopItem;
    pending: boolean;
    disabled: boolean;
    onBuy: () => void;
}) {
    return (
        <View style={styles.bannerCard}>
            <View style={styles.bannerPreview}>
                <Image
                    source={{ uri: item.imageUrl }}
                    resizeMode="contain"
                    style={styles.profileShopImage}
                />
            </View>
            <View style={styles.bannerCopy}>
                <Text style={styles.bannerTitle}>{item.name}</Text>
                <Text style={styles.bannerSubtitle}>
                    Profile frame
                </Text>
            </View>
            <TouchableOpacity
                activeOpacity={0.86}
                style={[
                    styles.coinButton,
                    item.owned && styles.coinButtonOwned,
                    (pending || disabled) && styles.buttonDisabled,
                ]}
                onPress={onBuy}
                disabled={item.owned || pending || disabled}
            >
                {item.owned ? (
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
                        item.owned && styles.coinButtonOwnedText,
                    ]}
                >
                    {pending
                        ? "..."
                        : item.owned
                          ? "Owned"
                          : formatCoins(item.priceCoins)}
                </Text>
            </TouchableOpacity>
        </View>
    );
}

export default function ShopScreen() {
    const { width } = useWindowDimensions();
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [pendingPlanId, setPendingPlanId] = useState<string | null>(null);
    const [pendingCoinPassId, setPendingCoinPassId] = useState<string | null>(
        null
    );
    const [pendingBannerId, setPendingBannerId] = useState<string | null>(null);
    const [pendingFrameId, setPendingFrameId] = useState<string | null>(null);
    const [purchaseConfirmation, setPurchaseConfirmation] =
        useState<PurchaseConfirmation | null>(null);
    const [rewardProcessing, setRewardProcessing] = useState(false);
    const shopQuery = useShopQuery();
    const profileFramesQuery = useProfileFramesQuery();
    const claimAdMutation = useClaimAdRewardMutation();
    const createAdSessionMutation = useCreateAdRewardSessionMutation();
    const purchaseBannerMutation = usePurchaseBannerMutation();
    const buyProfileFrameMutation = useBuyProfileFrameMutation();
    const createOrderMutation = useCreateMembershipOrderMutation();
    const purchaseMembershipMutation = usePurchaseMembershipMutation();
    const compactPlans = width < 680;
    const showMembershipSection = false;
    const shop = shopQuery.data?.shop;
    const coinPasses = Array.isArray(shop?.coinPasses)
        ? shop.coinPasses
        : [];
    const profileFrames = profileFramesQuery.data?.frames ?? [];

    async function handleRewardEarned(
        verificationMode: AdRewardVerificationMode
    ) {
        if (!shop || shop.adReward.remainingToday <= 0) {
            setToastMsg("Daily ad reward limit reached.");
            return;
        }

        setRewardProcessing(true);

        try {
            if (verificationMode === "ssv") {
                const startingBalance = shop.wallet.balance;
                const startingClaims = shop.adReward.watchedToday;
                setToastMsg("Ad completed. Verifying your reward...");

                for (const delayMs of [1000, 2000, 4000, 8000]) {
                    await new Promise((resolve) => setTimeout(resolve, delayMs));
                    const result = await shopQuery.refetch();
                    const refreshedShop = result.data?.shop;

                    if (
                        refreshedShop &&
                        (refreshedShop.wallet.balance > startingBalance ||
                            refreshedShop.adReward.watchedToday > startingClaims)
                    ) {
                        setToastMsg(
                            `You earned ${refreshedShop.adReward.rewardCoins} coins.`
                        );
                        return;
                    }
                }

                setToastMsg(
                    "Ad completed. Your verified reward may take another moment to appear."
                );
                return;
            }

            const response = await claimAdMutation.mutateAsync(
                createIdempotencyKey("ad")
            );
            setToastMsg(response.message);
        } catch (error) {
            setToastMsg(getErrorMessage(error, "Failed to claim ad reward."));
        } finally {
            setRewardProcessing(false);
        }
    }

    const executeChoosePlan = async (plan: MembershipPlan) => {
        if (createOrderMutation.isPending) return;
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

    const executeBuyCoinPass = async (pass: CoinPass) => {
        if (purchaseMembershipMutation.isPending) return;
        setPendingCoinPassId(pass.id);

        try {
            const response = await purchaseMembershipMutation.mutateAsync({
                planId: pass.id,
                idempotencyKey: createIdempotencyKey(`coin-pass:${pass.id}`),
            });
            setToastMsg(response.message);
        } catch (error) {
            setToastMsg(getErrorMessage(error, "Failed to buy premium pass."));
        } finally {
            setPendingCoinPassId(null);
        }
    };

    const executeBuyBanner = async (banner: ShopBanner) => {
        if (purchaseBannerMutation.isPending) return;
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

    const executeBuyFrame = async (frame: ProfileShopItem) => {
        if (buyProfileFrameMutation.isPending) return;
        if (frame.owned) {
            setToastMsg("You already own this frame.");
            return;
        }

        setPendingFrameId(frame.id);

        try {
            const response = await buyProfileFrameMutation.mutateAsync(frame.id);
            setToastMsg(response.message);
        } catch (error) {
            setToastMsg(getErrorMessage(error, "Failed to purchase frame."));
        } finally {
            setPendingFrameId(null);
        }
    };

    const openPurchaseConfirmation = (confirmation: PurchaseConfirmation) => {
        setPurchaseConfirmation(confirmation);
    };

    const closePurchaseConfirmation = () => {
        if (
            createOrderMutation.isPending ||
            purchaseMembershipMutation.isPending ||
            purchaseBannerMutation.isPending ||
            buyProfileFrameMutation.isPending
        ) {
            return;
        }

        setPurchaseConfirmation(null);
    };

    const confirmPurchase = async () => {
        if (!purchaseConfirmation) return;

        const confirmation = purchaseConfirmation;
        setPurchaseConfirmation(null);

        if (confirmation.type === "membership") {
            await executeChoosePlan(confirmation.plan);
            return;
        }

        if (confirmation.type === "coin-pass") {
            await executeBuyCoinPass(confirmation.pass);
            return;
        }

        if (confirmation.type === "banner") {
            await executeBuyBanner(confirmation.banner);
            return;
        }

        await executeBuyFrame(confirmation.frame);
    };

    const handleVisitWebsite = () => {
        void Linking.openURL("https://dashboard.aurax.fit/login").catch(() => {
            setToastMsg("Could not open the website.");
        });
    };

    const purchaseConfirmationCopy = purchaseConfirmation
        ? getPurchaseConfirmationCopy(purchaseConfirmation)
        : null;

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

                <TouchableOpacity
                    activeOpacity={0.86}
                    style={styles.websiteNotice}
                    onPress={handleVisitWebsite}
                >
                    <View style={styles.websiteNoticeIcon}>
                        <Ionicons
                            name="globe-outline"
                            size={22}
                            color={colors.accent}
                        />
                    </View>
                    <View style={styles.websiteNoticeCopy}>
                        <Text style={styles.websiteNoticeTitle}>
                            Visit our website
                        </Text>
                        <Text style={styles.websiteNoticeText}>
                            Open dashboard.aurax.fit/login for a better view.
                        </Text>
                    </View>
                    <Ionicons
                        name="chevron-forward"
                        size={20}
                        color={colors.textTertiary}
                    />
                </TouchableOpacity>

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
                                        Watch a short rewarded ad and earn{" "}
                                        {shop.adReward.rewardCoins} coins.
                                    </Text>
                                    <Text style={styles.adMeta}>
                                        {shop.adReward.watchedToday} /{" "}
                                        {shop.adReward.dailyLimit} ads watched today
                                    </Text>
                                </View>

                                <RewardedAdButton
                                    rewardCoins={shop.adReward.rewardCoins}
                                    disabled={
                                        claimAdMutation.isPending ||
                                        rewardProcessing ||
                                        shop.adReward.remainingToday <= 0
                                    }
                                    createRewardSession={() =>
                                        createAdSessionMutation.mutateAsync()
                                    }
                                    onRewardEarned={handleRewardEarned}
                                    onMessage={setToastMsg}
                                />
                        </View>

                        {showMembershipSection ? (
                            <>
                                <View style={styles.sectionHeader}>
                                    <Text style={styles.sectionTitle}>Membership</Text>
                                    <Text style={styles.sectionSubtitle}>
                                        {shop.cashCheckoutEnabled
                                            ? "Unlock premium features and maximize your progress."
                                            : "Cash checkout is coming soon. Prices are shown for reference."}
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
                                                shop.activeSubscription?.planId ===
                                                plan.id
                                            }
                                            checkoutEnabled={Boolean(
                                                shop.cashCheckoutEnabled
                                            )}
                                            onChoose={() =>
                                                openPurchaseConfirmation({
                                                    type: "membership",
                                                    plan,
                                                })
                                            }
                                        />
                                    ))}
                                </View>
                            </>
                        ) : null}
                        <View style={styles.sectionHeader}>
                            <Text style={styles.sectionTitle}>Coin Purchases</Text>
                            <Text style={styles.sectionSubtitle}>
                                Spend earned coins on premium passes and profile frames.
                            </Text>
                        </View>

                        <View style={styles.bannerList}>
                            {coinPasses.map((pass) => (
                                <CoinPassRow
                                    key={pass.id}
                                    pass={pass}
                                    pending={pendingCoinPassId === pass.id}
                                    disabled={
                                        purchaseMembershipMutation.isPending &&
                                        pendingCoinPassId !== pass.id
                                    }
                                    onBuy={() =>
                                        openPurchaseConfirmation({
                                            type: "coin-pass",
                                            pass,
                                        })
                                    }
                                />
                            ))}

                            {shop.banners.map((banner) => (
                                <View key={banner.id} style={styles.bannerCard}>
                                    <View style={styles.bannerPreview}>
                                        {banner.imageUrl ? (
                                            <Image
                                                source={{ uri: banner.imageUrl }}
                                                resizeMode="cover"
                                                style={styles.bannerPreviewImage}
                                            />
                                        ) : (
                                            <Ionicons
                                                name="ribbon-outline"
                                                size={24}
                                                color={colors.accent}
                                            />
                                        )}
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
                                            purchaseBannerMutation.isPending &&
                                                pendingBannerId !== banner.id &&
                                                styles.buttonDisabled,
                                        ]}
                                        onPress={() =>
                                            openPurchaseConfirmation({
                                                type: "banner",
                                                banner,
                                            })
                                        }
                                        disabled={
                                            banner.owned ||
                                            pendingBannerId === banner.id ||
                                            (purchaseBannerMutation.isPending &&
                                                pendingBannerId !== banner.id)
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
                                                  : formatCoins(
                                                        banner.priceCoins
                                                    )}
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            ))}

                            {profileFrames.length > 0 ? (
                                <View style={styles.inlineListHeader}>
                                    <Text style={styles.inlineListTitle}>Profile Frames</Text>
                                </View>
                            ) : null}
                            {profileFrames.map((frame) => (
                                <ProfileCustomizationRow
                                    key={frame.id}
                                    item={frame}
                                    pending={pendingFrameId === frame.id}
                                    disabled={
                                        buyProfileFrameMutation.isPending &&
                                        pendingFrameId !== frame.id
                                    }
                                    onBuy={() =>
                                        openPurchaseConfirmation({
                                            type: "frame",
                                            frame,
                                        })
                                    }
                                />
                            ))}
                        </View>
                    </>
                ) : null}
            </SmoothScrollView>

            <Modal
                visible={!!purchaseConfirmationCopy}
                transparent
                animationType="none"
                statusBarTranslucent
                onRequestClose={closePurchaseConfirmation}
            >
                <View style={styles.confirmModalRoot}>
                    <TouchableOpacity
                        activeOpacity={1}
                        style={styles.confirmModalBackdrop}
                        onPress={closePurchaseConfirmation}
                    />
                    <View style={styles.confirmModalCard}>
                        <View style={styles.confirmIconWrap}>
                            <Ionicons
                                name="bag-check-outline"
                                size={24}
                                color={colors.warning}
                            />
                        </View>
                        <Text style={styles.confirmTitle}>
                            {purchaseConfirmationCopy?.title}
                        </Text>
                        <Text style={styles.confirmBody}>
                            Buy{" "}
                            <Text style={styles.confirmStrong}>
                                {purchaseConfirmationCopy?.itemName}
                            </Text>{" "}
                            for{" "}
                            <Text style={styles.confirmStrong}>
                                {purchaseConfirmationCopy?.costLabel}
                            </Text>
                            ?
                        </Text>
                        <Text style={styles.confirmDetail}>
                            {purchaseConfirmationCopy?.detail}
                        </Text>
                        <View style={styles.confirmActions}>
                            <TouchableOpacity
                                activeOpacity={0.86}
                                style={styles.confirmCancelButton}
                                onPress={closePurchaseConfirmation}
                            >
                                <Text style={styles.confirmCancelText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                activeOpacity={0.86}
                                style={styles.confirmBuyButton}
                                onPress={() => void confirmPurchase()}
                            >
                                <Text style={styles.confirmBuyText}>Confirm</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}
