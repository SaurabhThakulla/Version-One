import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";

import SequencedBottomSheetModal from "./SequencedBottomSheetModal";
import type { FeatureCredits, UsageFeature } from "../../api/usageCredits";
import { getResetLabel } from "../../utils/usageReset";
import { colors, createThemedStyles, fonts, radii, spacing } from "../../styling/theme";

const FEATURE_COPY: Record<
    UsageFeature,
    { title: string; noun: string; icon: React.ComponentProps<typeof Ionicons>["name"] }
> = {
    meal_scan: {
        title: "Out of photo scans",
        noun: "photo scan",
        icon: "camera",
    },
    text_scan: {
        title: "Out of text scans",
        noun: "text scan",
        icon: "create",
    },
    barcode_scan: {
        title: "Out of barcode scans",
        noun: "barcode scan",
        icon: "barcode",
    },
};

export type UnlockWithCoinsSheetProps = {
    visible: boolean;
    feature: UsageFeature;
    /** Null while the balance is still loading; the sheet stays honest about it. */
    credits: FeatureCredits | null;
    coinBalance: number | null;
    isPurchasing: boolean;
    error?: string | null;
    onClose: () => void;
    onUnlock: () => void;
    /** Shown as the way out when the user cannot afford an unlock. */
    onOpenShop?: () => void;
};

/**
 * Offered when a daily allowance runs out: pay coins for exactly one more use.
 *
 * Deliberately states the price, the balance and the free reset time together.
 * A user who would rather wait a few hours than spend should be able to see
 * that from here, rather than finding out after paying.
 */
export default function UnlockWithCoinsSheet({
    visible,
    feature,
    credits,
    coinBalance,
    isPurchasing,
    error,
    onClose,
    onUnlock,
    onOpenShop,
}: UnlockWithCoinsSheetProps) {
    const copy = FEATURE_COPY[feature];
    const price = credits?.coinPrice ?? null;
    const balance = coinBalance ?? 0;
    const canAfford = price !== null && balance >= price;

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
                        <Ionicons name={copy.icon} size={24} color={colors.accent} />
                    </View>

                    <Text style={styles.title}>{copy.title}</Text>
                    <Text style={styles.body}>
                        {credits
                            ? `You have used all ${credits.limit} of today's ${copy.noun}${credits.limit === 1 ? "" : "s"}. ${getResetLabel(credits.resetAt)}.`
                            : "You have used today's allowance."}
                    </Text>

                    <View style={styles.balanceRow}>
                        <View style={styles.coinIcon}>
                            <Text style={styles.coinIconText}>C</Text>
                        </View>
                        <Text style={styles.balanceText}>
                            {coinBalance === null
                                ? "Checking your balance…"
                                : `${balance.toLocaleString()} coins`}
                        </Text>
                    </View>

                    {error ? <Text style={styles.error}>{error}</Text> : null}

                    {canAfford ? (
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel={`Use ${price} coins for one more ${copy.noun}`}
                            activeOpacity={0.88}
                            disabled={isPurchasing}
                            style={[
                                styles.primaryButton,
                                isPurchasing && styles.primaryButtonBusy,
                            ]}
                            onPress={onUnlock}
                        >
                            {isPurchasing ? (
                                <ActivityIndicator size="small" color={colors.onAccent} />
                            ) : (
                                <>
                                    <Ionicons
                                        name="flash"
                                        size={18}
                                        color={colors.onAccent}
                                    />
                                    <Text style={styles.primaryButtonText}>
                                        Use {price} coins for 1 more
                                    </Text>
                                </>
                            )}
                        </TouchableOpacity>
                    ) : (
                        <>
                            <Text style={styles.shortfall}>
                                {price === null
                                    ? "One more use can be unlocked with coins."
                                    : `One more ${copy.noun} costs ${price} coins — you need ${price - balance} more.`}
                            </Text>
                            {onOpenShop ? (
                                <TouchableOpacity
                                    accessibilityRole="button"
                                    activeOpacity={0.88}
                                    style={styles.primaryButton}
                                    onPress={() => {
                                        close();
                                        onOpenShop();
                                    }}
                                >
                                    <Text style={styles.primaryButtonText}>
                                        Get coins
                                    </Text>
                                </TouchableOpacity>
                            ) : null}
                        </>
                    )}

                    <TouchableOpacity
                        accessibilityRole="button"
                        activeOpacity={0.8}
                        style={styles.secondaryButton}
                        onPress={close}
                    >
                        <Text style={styles.secondaryButtonText}>
                            {canAfford ? "Not now" : "Close"}
                        </Text>
                    </TouchableOpacity>
                </>
            )}
        </SequencedBottomSheetModal>
    );
}

const styles = createThemedStyles((colors) => ({
    sheet: {
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.sm,
        paddingBottom: spacing.xl,
        alignItems: "center",
    },
    handle: {
        width: 40,
        height: 4,
        borderRadius: radii.pill,
        backgroundColor: colors.border,
        marginBottom: spacing.lg,
    },
    iconBox: {
        width: 56,
        height: 56,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accentSoft,
        marginBottom: spacing.md,
    },
    title: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 19,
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
    balanceRow: {
        marginTop: spacing.lg,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm,
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
    },
    coinIcon: {
        width: 22,
        height: 22,
        borderRadius: 11,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#FFD65A",
    },
    coinIconText: {
        color: "#6B4B00",
        fontFamily: fonts.labelStrong,
        fontSize: 11,
    },
    balanceText: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 14,
    },
    shortfall: {
        marginTop: spacing.md,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 18,
        textAlign: "center",
    },
    error: {
        marginTop: spacing.md,
        color: colors.danger,
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 18,
        textAlign: "center",
    },
    primaryButton: {
        marginTop: spacing.lg,
        alignSelf: "stretch",
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.sm,
        minHeight: 52,
        borderRadius: radii.button,
        backgroundColor: colors.accent,
    },
    primaryButtonBusy: {
        opacity: 0.7,
    },
    primaryButtonText: {
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 15,
    },
    secondaryButton: {
        marginTop: spacing.sm,
        alignSelf: "stretch",
        alignItems: "center",
        justifyContent: "center",
        minHeight: 46,
    },
    secondaryButtonText: {
        color: colors.textMuted,
        fontFamily: fonts.button,
        fontSize: 14,
    },
}));
