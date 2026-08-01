import { Ionicons } from "@expo/vector-icons";
import axios from "axios";
import React, { useState } from "react";
import {
    ActivityIndicator,
    Image,
    Modal,
    ScrollView,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import type {
    AdRewardVerificationMode,
    CoinPass,
    ProfileShopItem,
    ShopBanner,
    XpReward,
} from "../../api/shop";
import TopToast from "../../components/TopToast";
import RewardedAdButton from "../../components/ads/RewardedAdButton";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import {
    useClaimAdRewardMutation,
    useClaimXpRewardMutation,
    useCreateAdRewardSessionMutation,
    useBuyProfileFrameMutation,
    usePurchaseMembershipMutation,
    usePurchaseBannerMutation,
} from "../../hooks/mutations/useShopMutation";
import { useProfileFramesQuery, useShopQuery } from "../../hooks/queries/useShopQuery";
import { styles } from "../../styling/Page/shopStyles";
import { colors } from "../../styling/theme";

type PurchaseConfirmation =
    | { type: "coin-pass"; pass: CoinPass }
    | { type: "banner"; banner: ShopBanner }
    | { type: "frame"; frame: ProfileShopItem };

const formatCoins = (coins: number | null | undefined) =>
    Number.isFinite(coins) ? Number(coins).toLocaleString() : "0";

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
    if (confirmation.type === "coin-pass") {
        return {
            title: "Redeem coin pass",
            itemName: confirmation.pass.title,
            costLabel: `${formatCoins(confirmation.pass.priceCoins)} coins`,
            detail: `Coin pass access for ${formatDuration(confirmation.pass.durationDays)}.`,
        };
    }

    if (confirmation.type === "banner") {
        return {
            title: "Unlock banner",
            itemName: confirmation.banner.title,
            costLabel: `${formatCoins(confirmation.banner.priceCoins)} coins`,
            detail: confirmation.banner.subtitle,
        };
    }

    return {
        title: "Unlock frame",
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

function XpRewardCard({
    reward,
    currentLevel,
    pending,
    disabled,
    onClaim,
}: {
    reward: XpReward;
    currentLevel: number;
    pending: boolean;
    disabled: boolean;
    onClaim: () => void;
}) {
    const isClaimed = reward.status === "claimed";
    const isClaimable = reward.status === "claimable";
    const levelsLeft = Math.max(reward.level - currentLevel, 0);

    return (
        <View style={styles.xpRewardCard}>
            <View style={styles.xpRewardTopRow}>
                <View style={styles.xpRewardIcon}>
                    <Ionicons
                        name={isClaimed ? "checkmark" : "sparkles-outline"}
                        size={22}
                        color={isClaimed ? colors.success : colors.accent}
                    />
                </View>
                <View style={styles.xpRewardCoinPill}>
                    <CoinIcon size={17} />
                    <Text style={styles.xpRewardCoinText}>
                        {formatCoins(reward.rewardCoins)}
                    </Text>
                </View>
            </View>

            <View style={styles.xpRewardCopy}>
                <Text style={styles.xpRewardTitle}>Level {reward.level}</Text>
                <Text style={styles.xpRewardSubtitle}>
                    {isClaimed
                        ? "Reward collected"
                        : isClaimable
                          ? "Ready to collect"
                          : `${levelsLeft} level${levelsLeft === 1 ? "" : "s"} left`}
                </Text>
            </View>

            <TouchableOpacity
                activeOpacity={0.86}
                style={[
                    styles.coinButton,
                    isClaimed && styles.coinButtonOwned,
                    ((!isClaimable && !isClaimed) || disabled || pending) &&
                        styles.buttonDisabled,
                ]}
                onPress={onClaim}
                disabled={!isClaimable || isClaimed || disabled || pending}
            >
                {isClaimed ? (
                    <Ionicons
                        name="checkmark-circle"
                        size={18}
                        color={colors.success}
                    />
                ) : isClaimable ? (
                    <CoinIcon size={18} />
                ) : (
                    <Ionicons
                        name="lock-closed-outline"
                        size={18}
                        color={colors.textTertiary}
                    />
                )}
                <Text
                    style={[
                        styles.coinButtonText,
                        isClaimed && styles.coinButtonOwnedText,
                        !isClaimed && !isClaimable && styles.xpLockedButtonText,
                    ]}
                >
                    {pending
                        ? "..."
                        : isClaimed
                          ? "Claimed"
                          : isClaimable
                            ? "Claim"
                            : `Lvl ${reward.level}`}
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
                        ? `Used this month - resets ${resetLabel}`
                        : `Coin pass access for ${formatDuration(pass.durationDays)}`}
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
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [pendingCoinPassId, setPendingCoinPassId] = useState<string | null>(
        null
    );
    const [pendingBannerId, setPendingBannerId] = useState<string | null>(null);
    const [pendingFrameId, setPendingFrameId] = useState<string | null>(null);
    const [pendingXpRewardId, setPendingXpRewardId] = useState<string | null>(null);
    const [purchaseConfirmation, setPurchaseConfirmation] =
        useState<PurchaseConfirmation | null>(null);
    const [rewardProcessing, setRewardProcessing] = useState(false);
    const shopQuery = useShopQuery();
    const profileFramesQuery = useProfileFramesQuery();
    const claimAdMutation = useClaimAdRewardMutation();
    const claimXpRewardMutation = useClaimXpRewardMutation();
    const createAdSessionMutation = useCreateAdRewardSessionMutation();
    const purchaseBannerMutation = usePurchaseBannerMutation();
    const buyProfileFrameMutation = useBuyProfileFrameMutation();
    const purchaseMembershipMutation = usePurchaseMembershipMutation();
    const shop = shopQuery.data?.shop;
    const coinPasses = Array.isArray(shop?.coinPasses)
        ? shop.coinPasses
        : [];
    const xpRewards = Array.isArray(shop?.xpRewards?.rewards)
        ? shop.xpRewards.rewards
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
            setToastMsg(getErrorMessage(error, "Failed to redeem coin pass."));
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
            setToastMsg(getErrorMessage(error, "Failed to unlock banner."));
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
            setToastMsg(getErrorMessage(error, "Failed to unlock frame."));
        } finally {
            setPendingFrameId(null);
        }
    };

    const executeClaimXpReward = async (reward: XpReward) => {
        if (claimXpRewardMutation.isPending) return;

        if (reward.status === "claimed") {
            setToastMsg("You already collected this Aura reward.");
            return;
        }

        if (reward.status !== "claimable") {
            setToastMsg(`Reach level ${reward.level} to collect this reward.`);
            return;
        }

        setPendingXpRewardId(reward.id);

        try {
            const response = await claimXpRewardMutation.mutateAsync({
                level: reward.level,
                idempotencyKey: createIdempotencyKey(`xp-reward:${reward.id}`),
            });
            setToastMsg(response.message);
        } catch (error) {
            setToastMsg(getErrorMessage(error, "Failed to claim Aura reward."));
        } finally {
            setPendingXpRewardId(null);
        }
    };

    const openPurchaseConfirmation = (confirmation: PurchaseConfirmation) => {
        setPurchaseConfirmation(confirmation);
    };

    const closePurchaseConfirmation = () => {
        if (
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
                        <Text style={styles.title}>Rewards</Text>
                        <Text style={styles.subtitle}>
                            Earn coins from rewarded ads and redeem them inside
                            Aurax Fit.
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
                        <Text style={styles.stateText}>Loading your rewards...</Text>
                    </View>
                ) : null}

                {shopQuery.isError ? (
                    <View style={styles.stateCard}>
                        <Text style={styles.stateTitle}>Rewards unavailable</Text>
                        <Text style={styles.stateText}>
                            {getErrorMessage(
                                shopQuery.error,
                                "Could not load rewards."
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

                        <View style={styles.sectionHeader}>
                            <Text style={styles.sectionTitle}>Coin Redemptions</Text>
                            <Text style={styles.sectionSubtitle}>
                                Use earned coins on passes, banners, and profile items.
                            </Text>
                        </View>

                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={styles.horizontalShelfContent}
                            style={styles.horizontalShelf}
                        >
                            {coinPasses.map((pass) => (
                                <View key={pass.id} style={styles.horizontalSpendItem}>
                                    <CoinPassRow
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
                                </View>
                            ))}

                            {shop.banners.map((banner) => (
                                <View key={banner.id} style={styles.horizontalSpendItem}>
                                    <View style={styles.bannerCard}>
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
                                </View>
                            ))}

                            {profileFrames.map((frame) => (
                                <View key={frame.id} style={styles.horizontalSpendItem}>
                                    <ProfileCustomizationRow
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
                                </View>
                            ))}
                        </ScrollView>

                        <View style={styles.sectionHeader}>
                            <Text style={styles.sectionTitle}>Aura Rewards</Text>
                            <Text style={styles.sectionSubtitle}>
                                Collect bonus coins when your profile reaches new
                                levels.
                            </Text>
                        </View>
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={styles.horizontalShelfContent}
                            style={styles.horizontalShelf}
                        >
                            {xpRewards.map((reward) => (
                                <View key={reward.id} style={styles.horizontalRewardItem}>
                                    <XpRewardCard
                                        reward={reward}
                                        currentLevel={shop.xpRewards.currentLevel}
                                        pending={pendingXpRewardId === reward.id}
                                        disabled={
                                            claimXpRewardMutation.isPending &&
                                            pendingXpRewardId !== reward.id
                                        }
                                        onClaim={() => void executeClaimXpReward(reward)}
                                    />
                                </View>
                            ))}
                        </ScrollView>
                    </>
                ) : null}
            </SmoothScrollView>

            <Modal
                visible={!!purchaseConfirmationCopy}
                transparent
                animationType="none"
                statusBarTranslucent
                navigationBarTranslucent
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
                            Use earned coins for{" "}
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
