import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";

import RewardedAdButton from "../ads/RewardedAdButton";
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
 * The toll, shown before it is taken.
 *
 * States the price, the balance and both ways out together, on purpose. A user
 * who would rather earn the coins than spend the ones they have, or who would
 * rather stop paying per run altogether, should be able to see that from here
 * rather than discover it after the coins are gone.
 *
 * The two ways out are not equivalent and are not presented as though they
 * were: watching an ad tops up this run, a coin pass ends the question. The pass
 * is the honest recommendation for anyone running regularly, so it is named
 * rather than buried behind "more options".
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
    // Null means "not loaded yet", which is not the same as "none left" --
    // telling someone they have used today's ads while the answer is still in
    // flight sends them to the shop for no reason.
    const adRewardKnown = adRewardCoins !== null && adRewardsLeftToday !== null;
    const canWatchAd = adRewardKnown && (adRewardsLeftToday ?? 0) > 0;

    return (
        <SequencedBottomSheetModal
            visible={visible}
            onClose={onClose}
            sheetStyle={styles.sheet}
        >
            {(close) => (
                <>
                    <View style={styles.handle} />

                    <View style={styles.iconBox}>
                        <Ionicons
                            name={activityType === "run" ? "walk" : "bicycle"}
                            size={24}
                            color={colors.accent}
                        />
                    </View>

                    <Text style={styles.title}>
                        {canAfford
                            ? `Start this ${noun} for ${coinCost} coins`
                            : "Not enough coins"}
                    </Text>

                    <Text style={styles.body}>
                        {canAfford
                            ? `Recording a ${noun} costs ${coinCost} coins on the free plan.`
                            : `A ${noun} costs ${coinCost} coins, and you have ${balance}. Earn ${shortfall} more, or stop paying per ${noun}.`}
                    </Text>

                    <View style={styles.ledger}>
                        <View style={styles.ledgerRow}>
                            <Text style={styles.ledgerLabel}>This {noun}</Text>
                            <Text style={styles.ledgerValue}>−{coinCost}</Text>
                        </View>
                        <View style={styles.ledgerDivider} />
                        <View style={styles.ledgerRow}>
                            <Text style={styles.ledgerLabel}>Your balance</Text>
                            <Text
                                style={[
                                    styles.ledgerValue,
                                    !canAfford && styles.ledgerValueShort,
                                ]}
                            >
                                {coinBalance === null ? "—" : balance}
                            </Text>
                        </View>
                    </View>

                    {error ? <Text style={styles.error}>{error}</Text> : null}

                    {canAfford ? (
                        <TouchableOpacity
                            accessibilityRole="button"
                            activeOpacity={0.88}
                            disabled={isCharging}
                            style={styles.primaryButton}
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
                                    : `PAY ${coinCost} AND START`}
                            </Text>
                        </TouchableOpacity>
                    ) : (
                        <>
                            {isAdRewardPending ? (
                                <View style={styles.pending}>
                                    <ActivityIndicator
                                        size="small"
                                        color={colors.accent}
                                    />
                                    <Text style={styles.pendingText}>
                                        Adding your coins…
                                    </Text>
                                </View>
                            ) : !adRewardKnown ? (
                                <View style={styles.pending}>
                                    <ActivityIndicator
                                        size="small"
                                        color={colors.accent}
                                    />
                                    <Text style={styles.pendingText}>
                                        Checking today&apos;s rewards…
                                    </Text>
                                </View>
                            ) : canWatchAd ? (
                                <View style={styles.adButtonWrap}>
                                    <RewardedAdButton
                                        rewardCoins={adRewardCoins ?? 0}
                                        createRewardSession={createRewardSession}
                                        onRewardEarned={onRewardEarned}
                                        {...(onAdMessage
                                            ? { onMessage: onAdMessage }
                                            : {})}
                                    />
                                </View>
                            ) : (
                                // Said plainly rather than shown as a dead
                                // button: the daily cap is the shop's, and a
                                // user who has hit it needs the other door.
                                <Text style={styles.adExhausted}>
                                    You have watched today&apos;s ads. They reset
                                    tomorrow.
                                </Text>
                            )}

                            <TouchableOpacity
                                accessibilityRole="button"
                                activeOpacity={0.88}
                                style={styles.primaryButton}
                                onPress={onOpenShop}
                            >
                                <Ionicons
                                    name="infinite"
                                    size={18}
                                    color={colors.onAccent}
                                />
                                <Text style={styles.primaryButtonText}>
                                    GET A COIN PASS
                                </Text>
                            </TouchableOpacity>

                            <Text style={styles.passNote}>
                                A pass drops the per-{noun} cost entirely for as
                                long as it lasts.
                            </Text>
                        </>
                    )}

                    <TouchableOpacity
                        accessibilityRole="button"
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
        // SequencedBottomSheetModal provides the frame, but intentionally does
        // not paint it. Without a surface here the map/content beneath shows
        // through this cost decision sheet.
        borderTopLeftRadius: radii.large,
        borderTopRightRadius: radii.large,
        borderTopWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        paddingHorizontal: spacing.lg,
        paddingBottom: spacing.lg,
    },
    handle: {
        alignSelf: "center",
        width: 36,
        height: 4,
        marginBottom: spacing.lg,
        borderRadius: radii.pill,
        backgroundColor: colors.border,
    },
    iconBox: {
        alignSelf: "center",
        width: 48,
        height: 48,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radii.pill,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },
    title: {
        marginTop: spacing.md,
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 18,
        textAlign: "center",
    },
    body: {
        marginTop: spacing.xs,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 13,
        lineHeight: 19,
        textAlign: "center",
    },
    ledger: {
        marginTop: spacing.lg,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: radii.card,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },
    ledgerRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingVertical: 6,
    },
    ledgerDivider: {
        height: 1,
        backgroundColor: colors.border,
    },
    ledgerLabel: {
        color: colors.textMuted,
        fontFamily: fonts.label,
        fontSize: 12,
    },
    ledgerValue: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 14,
    },
    ledgerValueShort: {
        color: colors.warning,
    },
    error: {
        marginTop: spacing.md,
        color: colors.danger,
        fontFamily: fonts.body,
        fontSize: 12,
        textAlign: "center",
    },
    adButtonWrap: {
        marginTop: spacing.lg,
        alignItems: "stretch",
    },
    adExhausted: {
        marginTop: spacing.lg,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 12,
        textAlign: "center",
    },
    pending: {
        marginTop: spacing.lg,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
    },
    pendingText: {
        color: colors.textSecondary,
        fontFamily: fonts.label,
        fontSize: 12,
    },
    primaryButton: {
        marginTop: spacing.md,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        minHeight: 52,
        borderRadius: radii.button,
        backgroundColor: colors.accent,
    },
    primaryButtonText: {
        color: colors.onAccent,
        fontFamily: fonts.display,
        fontSize: 14,
        letterSpacing: 1.4,
    },
    passNote: {
        marginTop: spacing.sm,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 11,
        lineHeight: 16,
        textAlign: "center",
    },
    dismissButton: {
        marginTop: spacing.sm,
        minHeight: 44,
        alignItems: "center",
        justifyContent: "center",
    },
    dismissText: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
    },
}));
