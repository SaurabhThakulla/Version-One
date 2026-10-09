import { Ionicons } from "@expo/vector-icons";
import axios from "axios";
import { useRef, useState } from "react";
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
import RewardRoadmap, { type RoadmapNode } from "../../components/shop/RewardRoadmap";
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

type RewardsTab = "progress" | "cosmetics";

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
    const [activeTab, setActiveTab] = useState<RewardsTab>("progress");
    // The roads start at the bottom, so the screen is scrolled to the stop you
    // are at rather than left at the top, among the far-off locked ones.
    const scrollRef = useRef<any>(null);
    const roadTopRef = useRef(0);
    const scrollToRoadStop = (stopTop: number) => {
        scrollRef.current?.scrollTo({ y: Math.max(0, roadTopRef.current + stopTop - 220), animated: true });
    };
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
    const balance = shop?.wallet.balance ?? 0;
    const currentLevel = shop?.xpRewards.currentLevel ?? 1;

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

    // The level road: one stop per Aura reward, in level order.
    const progressNodes: RoadmapNode[] = [...xpRewards]
        .sort((left, right) => left.level - right.level)
        .map((reward) => {
            const claimed = reward.status === "claimed";
            const claimable = reward.status === "claimable";
            const levelsLeft = Math.max(reward.level - currentLevel, 0);
            const coins = formatCoins(reward.rewardCoins);

            return {
                key: reward.id,
                state: claimed ? "done" : claimable ? "current" : "locked",
                icon: "gift-outline",
                badge: String(reward.level),
                title: `Level ${reward.level}`,
                subtitle: claimed
                    ? `${coins} coins collected`
                    : claimable
                      ? `${coins} coins ready`
                      : `${coins} coins · ${levelsLeft} level${levelsLeft === 1 ? "" : "s"} to go`,
                actionLabel: claimable ? `Claim ${coins}` : undefined,
                pending: pendingXpRewardId === reward.id,
                actionDisabled: claimXpRewardMutation.isPending && pendingXpRewardId !== reward.id,
                onAction: () => void executeClaimXpReward(reward),
            };
        });

    // The cosmetics road: banners and frames together, cheapest first, unlocked
    // one at a time -- only the first one not yet owned can be bought. The
    // order is the app's; the server sells any item on its own.
    const cosmeticItems = [
        ...(shop?.banners ?? []).map((banner) => ({
            key: `banner:${banner.id}`,
            kind: "Banner" as const,
            name: banner.title,
            priceCoins: banner.priceCoins,
            owned: banner.owned,
            imageUrl: banner.imageUrl,
            confirmation: { type: "banner", banner } as PurchaseConfirmation,
            pending: pendingBannerId === banner.id,
            busy: purchaseBannerMutation.isPending,
        })),
        ...profileFrames.map((frame) => ({
            key: `frame:${frame.id}`,
            kind: "Frame" as const,
            name: frame.name,
            priceCoins: frame.priceCoins,
            owned: frame.owned,
            imageUrl: frame.imageUrl,
            confirmation: { type: "frame", frame } as PurchaseConfirmation,
            pending: pendingFrameId === frame.id,
            busy: buyProfileFrameMutation.isPending,
        })),
    ].sort((left, right) => left.priceCoins - right.priceCoins);
    const nextCosmeticIndex = cosmeticItems.findIndex((item) => !item.owned);

    const cosmeticNodes: RoadmapNode[] = cosmeticItems.map((item, index) => {
        const isNext = index === nextCosmeticIndex;
        const shortBy = Math.max(item.priceCoins - balance, 0);
        const price = formatCoins(item.priceCoins);

        return {
            key: item.key,
            state: item.owned ? "done" : isNext ? "current" : "locked",
            icon: item.kind === "Banner" ? "ribbon-outline" : "person-circle-outline",
            imageUrl: item.imageUrl,
            title: item.name,
            subtitle: item.owned ? `${item.kind} · owned` : `${item.kind} · ${price} coins`,
            actionLabel: isNext
                ? shortBy > 0
                    ? `Need ${formatCoins(shortBy)} more`
                    : `Unlock · ${price}`
                : undefined,
            actionDisabled: shortBy > 0 || (item.busy && !item.pending),
            pending: item.pending,
            onAction: () => openPurchaseConfirmation(item.confirmation),
        };
    });

    const purchaseConfirmationCopy = purchaseConfirmation
        ? getPurchaseConfirmationCopy(purchaseConfirmation)
        : null;

    return (
        <SafeAreaView style={styles.container} edges={["left", "right"]}>
            <View style={styles.glowTop} />
            <View style={styles.glowLeft} />
            <View style={styles.glowRight} />
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />

            <SmoothScrollView contentContainerStyle={styles.scrollContent} scrollRef={scrollRef}>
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
                        <View style={styles.tabSwitch} accessibilityRole="tablist">
                            {([
                                ["progress", "Progress", "trending-up"],
                                ["cosmetics", "Cosmetics", "color-palette-outline"],
                            ] as const).map(([key, label, icon]) => {
                                const selected = activeTab === key;
                                return (
                                    <TouchableOpacity
                                        key={key}
                                        accessibilityRole="tab"
                                        accessibilityState={{ selected }}
                                        activeOpacity={0.86}
                                        style={[styles.tabOption, selected && styles.tabOptionActive]}
                                        onPress={() => setActiveTab(key)}
                                    >
                                        <Ionicons
                                            name={icon}
                                            size={16}
                                            color={selected ? colors.onAccent : colors.textMuted}
                                        />
                                        <Text style={[styles.tabText, selected && styles.tabTextActive]}>
                                            {label}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        {activeTab === "progress" ? (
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
                                    <Text style={styles.sectionTitle}>Level Road</Text>
                                    <Text style={styles.sectionSubtitle}>
                                        You are level {currentLevel}. Every milestone pays out coins.
                                    </Text>
                                </View>

                                {progressNodes.length > 0 ? (
                                    <View onLayout={(event) => { roadTopRef.current = event.nativeEvent.layout.y; }}>
                                        <RewardRoadmap nodes={progressNodes} onFocusY={scrollToRoadStop} />
                                    </View>
                                ) : (
                                    <View style={styles.stateCard}>
                                        <Text style={styles.stateText}>No level rewards yet.</Text>
                                    </View>
                                )}
                            </>
                        ) : (
                            <>
                                {coinPasses.length > 0 ? (
                                    <>
                                        <View style={styles.sectionHeader}>
                                            <Text style={styles.sectionTitle}>Passes</Text>
                                            <Text style={styles.sectionSubtitle}>
                                                Trade coins for Premium time.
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
                                        </ScrollView>
                                    </>
                                ) : null}

                                <View style={styles.sectionHeader}>
                                    <Text style={styles.sectionTitle}>Cosmetics Road</Text>
                                    <Text style={styles.sectionSubtitle}>
                                        Banners and frames, unlocked one by one.
                                    </Text>
                                </View>

                                {cosmeticNodes.length > 0 ? (
                                    <View onLayout={(event) => { roadTopRef.current = event.nativeEvent.layout.y; }}>
                                        <RewardRoadmap nodes={cosmeticNodes} onFocusY={scrollToRoadStop} />
                                    </View>
                                ) : (
                                    <View style={styles.stateCard}>
                                        <Text style={styles.stateText}>No cosmetics to unlock yet.</Text>
                                    </View>
                                )}
                            </>
                        )}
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
