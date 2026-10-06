import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";

import { useRewardedAd } from "../ads/useRewardedAd";
import SequencedBottomSheetModal from "../ui/SequencedBottomSheetModal";
import type {
    AdRewardVerificationMode,
    AdRewardSessionResponse,
} from "../../api/shop";
import { colors, createThemedStyles, fonts, radii, spacing } from "../../styling/theme";

export type ActivityStartCostSheetProps = {
    visible: boolean;
    activityType: "run" | "ride";
    coinCost: number;
    /** Null while the balance is still loading; the sheet stays honest about it. */
    coinBalance: number | null;
    isCharging: boolean;
    error?: string | null;
    /** Coins one ad pays, and whether there are any left to watch today. */
    adRewardCoins: number | null;
    adRewardsLeftToday: number | null;
    isAdRewardPending: boolean;
    createRewardSession: () => Promise<AdRewardSessionResponse>;
    onRewardEarned: (mode: AdRewardVerificationMode) => Promise<void> | void;
    onAdMessage?: (message: string) => void;
    onClose: () => void;
    onStart: () => void;
    onOpenShop: () => void;
};

/**
 * A miniature golden coin token for metric labels and cards.
 */
function MiniCoinIcon({ size = 16 }: { size?: number }) {
    return (
        <View
            style={[
                styles.miniCoin,
                { width: size, height: size, borderRadius: size / 2 },
            ]}
        >
            <Text style={[styles.miniCoinText, { fontSize: Math.max(8, size * 0.5) }]}>
                C
            </Text>
        </View>
    );
}

/**
 * The toll decision sheet, presented when an activity requires coins.
 *
 * Provides a clear breakdown of required cost vs current balance,
 * and elegant interactive ways to acquire coins or proceed.
 */
export default function ActivityStartCostSheet({
    visible,
    activityType,
    coinCost,
    coinBalance,
    isCharging,
    error,
    adRewardCoins,
    adRewardsLeftToday,
    isAdRewardPending,
    createRewardSession,
    onRewardEarned,
    onAdMessage,
    onClose,
    onStart,
    onOpenShop,
}: ActivityStartCostSheetProps) {
    const noun = activityType === "run" ? "run" : "ride";
    const balance = coinBalance ?? 0;
    const canAfford = coinBalance !== null && balance >= coinCost;
    const shortfall = Math.max(0, coinCost - balance);

    const adRewardKnown = adRewardCoins !== null && adRewardsLeftToday !== null;
    const canWatchAd = adRewardKnown && (adRewardsLeftToday ?? 0) > 0;

    const rewardedAd = useRewardedAd({
        createRewardSession,
        onRewardEarned,
        ...(onAdMessage ? { onMessage: onAdMessage } : {}),
    });

    const progressPercent = Math.max(
        5,
        Math.min(
            100,
            coinCost > 0 ? Math.round((balance / coinCost) * 100) : 100
        )
    );

    return (
        <SequencedBottomSheetModal
            visible={visible}
            onClose={onClose}
            sheetStyle={styles.sheet}
        >
            {(close) => (
                <>
                    <View style={styles.handle} />

                    {/* Hero Medallion */}
                    <View style={styles.medallionWrap}>
                        <View
                            style={[
                                styles.medallionOuter,
                                !canAfford
                                    ? styles.medallionOuterDeficit
                                    : styles.medallionOuterReady,
                            ]}
                        >
                            <View
                                style={[
                                    styles.medallionInner,
                                    !canAfford
                                        ? styles.medallionInnerDeficit
                                        : styles.medallionInnerReady,
                                ]}
                            >
                                {!canAfford ? (
                                    <Text style={styles.medallionCoinText}>C</Text>
                                ) : (
                                    <Ionicons
                                        name={
                                            activityType === "run"
                                                ? "walk"
                                                : "bicycle"
                                        }
                                        size={26}
                                        color={colors.onAccent}
                                    />
                                )}
                            </View>

                            {/* Floating activity tag on deficit */}
                            {!canAfford ? (
                                <View style={styles.medallionBadge}>
                                    <Ionicons
                                        name={
                                            activityType === "run"
                                                ? "walk"
                                                : "bicycle"
                                        }
                                        size={12}
                                        color={colors.text}
                                    />
                                </View>
                            ) : null}
                        </View>
                    </View>

                    {/* Status Pill */}
                    <View style={styles.statusPillWrap}>
                        <View
                            style={[
                                styles.statusPill,
                                canAfford
                                    ? styles.statusPillSuccess
                                    : styles.statusPillWarning,
                            ]}
                        >
                            <Ionicons
                                name={
                                    canAfford
                                        ? "checkmark-circle"
                                        : "alert-circle"
                                }
                                size={13}
                                color={
                                    canAfford ? colors.success : colors.warning
                                }
                            />
                            <Text
                                style={[
                                    styles.statusPillText,
                                    canAfford
                                        ? styles.statusPillSuccessText
                                        : styles.statusPillWarningText,
                                ]}
                            >
                                {canAfford
                                    ? "READY TO START"
                                    : "INSUFFICIENT COINS"}
                            </Text>
                        </View>
                    </View>

                    {/* Headline */}
                    <Text style={styles.title}>
                        {canAfford
                            ? `Start ${activityType === "run" ? "Run" : "Ride"}`
                            : "Not Enough Coins"}
                    </Text>

                    <Text style={styles.subtitle}>
                        {canAfford
                            ? `This ${noun} requires ${coinCost} coins from your balance.`
                            : `You need ${shortfall} more ${shortfall === 1 ? "coin" : "coins"} to start this ${noun}. Top up instantly below or unlock unlimited access.`}
                    </Text>

                    {/* Metric Comparison Card */}
                    <View style={styles.comparisonCard}>
                        <View style={styles.comparisonCols}>
                            {/* Required */}
                            <View style={styles.comparisonCol}>
                                <Text style={styles.colLabel}>REQUIRED</Text>
                                <View style={styles.colValueRow}>
                                    <MiniCoinIcon size={16} />
                                    <Text style={styles.colValue}>
                                        {coinCost}
                                    </Text>
                                </View>
                                <Text style={styles.colSub}>This {noun}</Text>
                            </View>

                            {/* Separator */}
                            <View style={styles.comparisonDivider}>
                                <View style={styles.dividerCircle}>
                                    <Ionicons
                                        name="arrow-forward"
                                        size={12}
                                        color={colors.textMuted}
                                    />
                                </View>
                            </View>

                            {/* Current Balance */}
                            <View style={styles.comparisonCol}>
                                <Text style={styles.colLabel}>
                                    YOUR BALANCE
                                </Text>
                                <View style={styles.colValueRow}>
                                    <MiniCoinIcon size={16} />
                                    <Text
                                        style={[
                                            styles.colValue,
                                            !canAfford && styles.colValueDeficit,
                                        ]}
                                    >
                                        {coinBalance === null ? "—" : balance}
                                    </Text>
                                </View>
                                <Text
                                    style={[
                                        styles.colSub,
                                        !canAfford && styles.colSubDeficit,
                                    ]}
                                >
                                    {!canAfford
                                        ? `Short by ${shortfall}`
                                        : "Sufficient"}
                                </Text>
                            </View>
                        </View>

                        {/* Deficit Progress Bar */}
                        {!canAfford ? (
                            <View style={styles.progressWrap}>
                                <View style={styles.progressTrack}>
                                    <View
                                        style={[
                                            styles.progressFill,
                                            { width: `${progressPercent}%` },
                                        ]}
                                    />
                                </View>
                                <View style={styles.progressInfoRow}>
                                    <Text style={styles.progressAmountText}>
                                        {balance} of {coinCost} coins
                                    </Text>
                                    <View style={styles.shortfallTag}>
                                        <Text style={styles.shortfallTagText}>
                                            −{shortfall} needed
                                        </Text>
                                    </View>
                                </View>
                            </View>
                        ) : (
                            <View style={styles.balanceAfterRow}>
                                <Ionicons
                                    name="wallet-outline"
                                    size={13}
                                    color={colors.textMuted}
                                />
                                <Text style={styles.balanceAfterText}>
                                    Balance after start:{" "}
                                    <Text style={styles.balanceAfterBold}>
                                        {balance - coinCost} coins
                                    </Text>
                                </Text>
                            </View>
                        )}
                    </View>

                    {/* Error Notice */}
                    {error ? (
                        <View style={styles.errorBox}>
                            <Ionicons
                                name="alert-circle"
                                size={16}
                                color={colors.danger}
                            />
                            <Text style={styles.errorText}>{error}</Text>
                        </View>
                    ) : null}

                    {/* Actions */}
                    {canAfford ? (
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel={`Pay ${coinCost} coins and start ${noun}`}
                            activeOpacity={0.88}
                            disabled={isCharging}
                            style={[
                                styles.primaryButton,
                                isCharging && styles.primaryButtonDisabled,
                            ]}
                            onPress={onStart}
                        >
                            {isCharging ? (
                                <ActivityIndicator
                                    size="small"
                                    color={colors.onAccent}
                                />
                            ) : (
                                <Ionicons
                                    name="play"
                                    size={18}
                                    color={colors.onAccent}
                                />
                            )}
                            <Text style={styles.primaryButtonText}>
                                {isCharging
                                    ? "STARTING…"
                                    : `PAY ${coinCost} COINS & START`}
                            </Text>
                        </TouchableOpacity>
                    ) : (
                        <View style={styles.waysSection}>
                            <Text style={styles.waysHeading}>
                                WAYS TO PROCEED
                            </Text>

                            {/* Option 1: Watch ad for instant coins */}
                            {isAdRewardPending ? (
                                <View style={styles.actionCardNotice}>
                                    <ActivityIndicator
                                        size="small"
                                        color={colors.warning}
                                    />
                                    <Text style={styles.actionNoticeText}>
                                        Crediting your coins to balance…
                                    </Text>
                                </View>
                            ) : !adRewardKnown ? (
                                <View style={styles.actionCardNotice}>
                                    <ActivityIndicator
                                        size="small"
                                        color={colors.accent}
                                    />
                                    <Text style={styles.actionNoticeText}>
                                        Checking today&apos;s ad rewards…
                                    </Text>
                                </View>
                            ) : canWatchAd ? (
                                <TouchableOpacity
                                    accessibilityRole="button"
                                    accessibilityLabel={`Watch ad to earn ${adRewardCoins} coins`}
                                    activeOpacity={0.86}
                                    disabled={
                                        rewardedAd.isBusy ||
                                        rewardedAd.isShowing
                                    }
                                    style={[
                                        styles.actionCard,
                                        styles.adCard,
                                        (rewardedAd.isBusy ||
                                            rewardedAd.isShowing) &&
                                            styles.actionCardDisabled,
                                    ]}
                                    onPress={rewardedAd.request}
                                >
                                    <View style={styles.actionIconWrapAd}>
                                        <Ionicons
                                            name="play-circle"
                                            size={22}
                                            color={colors.warning}
                                        />
                                    </View>
                                    <View style={styles.actionContent}>
                                        <Text style={styles.actionTitle}>
                                            Watch a Quick Ad
                                        </Text>
                                        <Text style={styles.actionSubtitle}>
                                            Earn +{adRewardCoins} coins •{" "}
                                            {adRewardsLeftToday} left today
                                        </Text>
                                    </View>
                                    <View style={styles.actionBadgeAd}>
                                        {rewardedAd.isBusy ? (
                                            <ActivityIndicator
                                                size="small"
                                                color="#000000"
                                            />
                                        ) : (
                                            <Text
                                                style={
                                                    styles.actionBadgeTextAd
                                                }
                                            >
                                                +{adRewardCoins} COINS
                                            </Text>
                                        )}
                                    </View>
                                </TouchableOpacity>
                            ) : (
                                <View style={styles.actionCardNotice}>
                                    <Ionicons
                                        name="time-outline"
                                        size={18}
                                        color={colors.textMuted}
                                    />
                                    <Text style={styles.actionNoticeText}>
                                        Daily ad limit reached. Resets tomorrow.
                                    </Text>
                                </View>
                            )}

                            {/* Option 2: Get a Coin Pass for zero tolls */}
                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel="Get a Coin Pass for unlimited activities"
                                activeOpacity={0.86}
                                style={[styles.actionCard, styles.passCard]}
                                onPress={onOpenShop}
                            >
                                <View style={styles.actionIconWrapPass}>
                                    <Ionicons
                                        name="infinite"
                                        size={22}
                                        color={colors.accentSecondary}
                                    />
                                </View>
                                <View style={styles.actionContent}>
                                    <View style={styles.passHeaderRow}>
                                        <Text style={styles.actionTitle}>
                                            Unlimited Pass
                                        </Text>
                                        <View style={styles.passBestTag}>
                                            <Text
                                                style={styles.passBestTagText}
                                            >
                                                POPULAR
                                            </Text>
                                        </View>
                                    </View>
                                    <Text style={styles.actionSubtitle}>
                                        Zero coin tolls • Unlimited {noun}s
                                    </Text>
                                </View>
                                <View style={styles.actionBadgePass}>
                                    <Text style={styles.actionBadgeTextPass}>
                                        EXPLORE
                                    </Text>
                                    <Ionicons
                                        name="chevron-forward"
                                        size={12}
                                        color={colors.onAccent}
                                    />
                                </View>
                            </TouchableOpacity>
                        </View>
                    )}

                    {/* Dismiss Button */}
                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel="Dismiss modal"
                        activeOpacity={0.85}
                        style={styles.dismissButton}
                        onPress={close}
                    >
                        <Text style={styles.dismissText}>Not now</Text>
                    </TouchableOpacity>
                </>
            )}
        </SequencedBottomSheetModal>
    );
}

const styles = createThemedStyles((colors) => ({
    sheet: {
        borderTopLeftRadius: radii.large,
        borderTopRightRadius: radii.large,
        borderTopWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        paddingHorizontal: spacing.xl,
        paddingBottom: spacing.xl,
    },
    handle: {
        alignSelf: "center",
        width: 38,
        height: 4,
        marginTop: spacing.xs,
        marginBottom: spacing.md,
        borderRadius: radii.pill,
        backgroundColor: colors.borderStrong,
    },
    medallionWrap: {
        alignItems: "center",
        justifyContent: "center",
        marginBottom: spacing.sm,
    },
    medallionOuter: {
        width: 64,
        height: 64,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1.5,
    },
    medallionOuterDeficit: {
        backgroundColor: colors.warningSoft,
        borderColor: colors.warningBorder,
    },
    medallionOuterReady: {
        backgroundColor: colors.accentSoft,
        borderColor: colors.accentBorder,
    },
    medallionInner: {
        width: 44,
        height: 44,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
    },
    medallionInnerDeficit: {
        backgroundColor: colors.warning,
    },
    medallionInnerReady: {
        backgroundColor: colors.accent,
    },
    medallionCoinText: {
        color: "#000000",
        fontFamily: fonts.display,
        fontSize: 21,
        fontWeight: "900",
    },
    medallionBadge: {
        position: "absolute",
        bottom: -2,
        right: -2,
        width: 22,
        height: 22,
        borderRadius: radii.pill,
        backgroundColor: colors.elevated,
        borderWidth: 1.5,
        borderColor: colors.card,
        alignItems: "center",
        justifyContent: "center",
    },
    statusPillWrap: {
        alignItems: "center",
        marginBottom: spacing.xs,
    },
    statusPill: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        paddingHorizontal: spacing.md,
        paddingVertical: 4,
        borderRadius: radii.pill,
        borderWidth: 1,
    },
    statusPillWarning: {
        backgroundColor: colors.warningSoft,
        borderColor: colors.warningBorder,
    },
    statusPillSuccess: {
        backgroundColor: colors.successSoft,
        borderColor: colors.successBorder,
    },
    statusPillText: {
        fontFamily: fonts.labelStrong,
        fontSize: 10.5,
        letterSpacing: 0.8,
    },
    statusPillWarningText: {
        color: colors.warning,
    },
    statusPillSuccessText: {
        color: colors.success,
    },
    title: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 20,
        textAlign: "center",
    },
    subtitle: {
        marginTop: 4,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 13,
        lineHeight: 18,
        textAlign: "center",
        paddingHorizontal: spacing.sm,
    },
    comparisonCard: {
        marginTop: spacing.lg,
        padding: spacing.md,
        borderRadius: radii.card,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },
    comparisonCols: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    comparisonCol: {
        flex: 1,
        alignItems: "center",
    },
    colLabel: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        letterSpacing: 0.8,
    },
    colValueRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        marginTop: 3,
    },
    colValue: {
        color: colors.text,
        fontFamily: fonts.display,
        fontSize: 22,
    },
    colValueDeficit: {
        color: colors.warning,
    },
    colSub: {
        marginTop: 2,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 11,
    },
    colSubDeficit: {
        color: colors.warning,
        fontFamily: fonts.labelStrong,
    },
    comparisonDivider: {
        paddingHorizontal: spacing.sm,
    },
    dividerCircle: {
        width: 24,
        height: 24,
        borderRadius: radii.pill,
        backgroundColor: colors.elevated,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: "center",
        justifyContent: "center",
    },
    progressWrap: {
        marginTop: spacing.md,
        paddingTop: spacing.sm,
        borderTopWidth: 1,
        borderTopColor: colors.border,
    },
    progressTrack: {
        height: 6,
        borderRadius: radii.pill,
        backgroundColor: colors.surfaceMuted,
        overflow: "hidden",
    },
    progressFill: {
        height: "100%",
        borderRadius: radii.pill,
        backgroundColor: colors.warning,
    },
    progressInfoRow: {
        marginTop: 6,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    progressAmountText: {
        color: colors.textMuted,
        fontFamily: fonts.label,
        fontSize: 11,
    },
    shortfallTag: {
        paddingHorizontal: spacing.sm,
        paddingVertical: 2,
        borderRadius: radii.pill,
        backgroundColor: colors.warningSoft,
        borderWidth: 1,
        borderColor: colors.warningBorder,
    },
    shortfallTagText: {
        color: colors.warning,
        fontFamily: fonts.labelStrong,
        fontSize: 10.5,
    },
    balanceAfterRow: {
        marginTop: spacing.sm,
        paddingTop: spacing.sm,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
    },
    balanceAfterText: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 12,
    },
    balanceAfterBold: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
    },
    errorBox: {
        marginTop: spacing.md,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: radii.button,
        backgroundColor: colors.dangerSoft,
        borderWidth: 1,
        borderColor: colors.dangerBorder,
    },
    errorText: {
        flex: 1,
        color: colors.danger,
        fontFamily: fonts.body,
        fontSize: 12,
    },
    waysSection: {
        marginTop: spacing.lg,
        gap: spacing.sm,
    },
    waysHeading: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        letterSpacing: 0.9,
        marginBottom: 2,
    },
    actionCard: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        padding: spacing.md,
        borderRadius: radii.card,
        borderWidth: 1,
        backgroundColor: colors.surface,
    },
    actionCardDisabled: {
        opacity: 0.6,
    },
    adCard: {
        borderColor: colors.warningBorder,
    },
    passCard: {
        borderColor: colors.accentBorder,
    },
    actionIconWrapAd: {
        width: 40,
        height: 40,
        borderRadius: radii.pill,
        backgroundColor: colors.warningSoft,
        alignItems: "center",
        justifyContent: "center",
    },
    actionIconWrapPass: {
        width: 40,
        height: 40,
        borderRadius: radii.pill,
        backgroundColor: colors.accentSoft,
        alignItems: "center",
        justifyContent: "center",
    },
    actionContent: {
        flex: 1,
    },
    actionTitle: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 14,
    },
    actionSubtitle: {
        marginTop: 2,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 11.5,
    },
    actionBadgeAd: {
        paddingHorizontal: spacing.md,
        paddingVertical: 7,
        borderRadius: radii.pill,
        backgroundColor: colors.warning,
        minWidth: 92,
        alignItems: "center",
        justifyContent: "center",
    },
    actionBadgeTextAd: {
        color: "#000000",
        fontFamily: fonts.button,
        fontSize: 11,
        fontWeight: "900",
        letterSpacing: 0.4,
    },
    passHeaderRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
    },
    passBestTag: {
        paddingHorizontal: 6,
        paddingVertical: 1,
        borderRadius: radii.pill,
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
    },
    passBestTagText: {
        color: colors.accentSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 9,
        letterSpacing: 0.5,
    },
    actionBadgePass: {
        flexDirection: "row",
        alignItems: "center",
        gap: 3,
        paddingHorizontal: spacing.md,
        paddingVertical: 7,
        borderRadius: radii.pill,
        backgroundColor: colors.accent,
    },
    actionBadgeTextPass: {
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 11,
        fontWeight: "900",
        letterSpacing: 0.4,
    },
    actionCardNotice: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.lg,
        borderRadius: radii.card,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },
    actionNoticeText: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 12,
        textAlign: "center",
    },
    primaryButton: {
        marginTop: spacing.lg,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        minHeight: 52,
        borderRadius: radii.button,
        backgroundColor: colors.accent,
    },
    primaryButtonDisabled: {
        opacity: 0.5,
    },
    primaryButtonText: {
        color: colors.onAccent,
        fontFamily: fonts.display,
        fontSize: 14,
        letterSpacing: 1.4,
    },
    dismissButton: {
        marginTop: spacing.md,
        minHeight: 40,
        alignItems: "center",
        justifyContent: "center",
    },
    dismissText: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
    },
    miniCoin: {
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.warning,
    },
    miniCoinText: {
        color: "#000000",
        fontWeight: "900",
    },
}));
