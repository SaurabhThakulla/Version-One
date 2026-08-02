import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import {
    ActivityIndicator,
    Image,
    ScrollView,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { getUserFriendlyApiErrorMessage } from "../../api/axios";
import { PAYWALL_RESULT, useRevenueCat } from "../../hooks/useRevenueCat";
import { queryClient } from "../../lib/queryClient";
import {
    redeemAccessCodeForCurrentUser,
    refreshSubscriptionAccess,
} from "../../services/subscriptionAccess";
import { useAuthStore } from "../../store/authStore";
import { useSubscriptionAccessStore } from "../../store/subscriptionAccessStore";
import {
    colors,
    createThemedStyles,
    fonts,
    radii,
    spacing,
    type,
} from "../../styling/theme";

const logo = require("../../../assets/logo.png");

const statusCopy: Record<string, string> = {
    billing_issue:
        "Your store could not renew the subscription. Update the payment method, then retry.",
    grace_period:
        "Your payment needs attention, but access remains available through the grace period.",
    account_hold:
        "Your subscription is on hold until the store resolves the payment issue.",
    expired:
        "Your previous access has expired. Choose a plan to continue.",
    refunded: "This purchase was refunded, so access has ended.",
    revoked:
        "The store revoked this purchase. Choose a plan or contact support.",
    cancelled:
        "Your previous subscription reached its expiry date. Choose a plan to continue.",
};

export default function SubscriptionPaywallScreen() {
    const userId = useAuthStore((state) => state.user?.id ?? null);
    const clearAuth = useAuthStore((state) => state.clearAuth);
    const access = useSubscriptionAccessStore((state) => state.access);
    const accessPhase = useSubscriptionAccessStore((state) => state.phase);
    const accessError = useSubscriptionAccessStore((state) => state.error);
    const {
        presentPaywall,
        restorePurchases,
        presentCustomerCenter,
        isCustomerCenterSupported,
        hasPurchaseHistory,
        isInitializing,
        isPresentingPaywall,
        isRestoring,
        isPresentingCustomerCenter,
        error: revenueCatError,
    } = useRevenueCat();
    const [code, setCode] = useState("");
    const [isRedeeming, setRedeeming] = useState(false);
    const [isChecking, setChecking] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const isBusy =
        isPresentingPaywall ||
        isRestoring ||
        isPresentingCustomerCenter ||
        isRedeeming ||
        isChecking;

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

    const openPlans = async () => {
        if (!userId || isBusy) return;
        setMessage(null);
        try {
            const result = await presentPaywall();
            const transactionCompleted =
                result === PAYWALL_RESULT.PURCHASED ||
                result === PAYWALL_RESULT.RESTORED;
            const nextAccess = await refresh(
                transactionCompleted ? 5 : 1,
                transactionCompleted
            );
            if (
                !nextAccess?.authorized &&
                result === PAYWALL_RESULT.PURCHASED
            ) {
                setMessage(
                    "The store confirmed your purchase. Access is still syncing; tap Check access in a moment."
                );
            }
        } catch (error) {
            setMessage(
                error instanceof Error
                    ? error.message
                    : "The subscription screen could not be opened."
            );
        }
    };

    const restore = async () => {
        if (!userId || isBusy) return;
        setMessage(null);
        try {
            await restorePurchases();
            const nextAccess = await refresh(5, true);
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
            const nextAccess = await redeemAccessCodeForCurrentUser(
                userId,
                value
            );
            if (nextAccess?.authorized) {
                setCode("");
                setMessage(
                    `${
                        nextAccess.tier === "premium"
                            ? "Premium"
                            : "Starter Pack"
                    } access granted.`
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

    return (
        <SafeAreaView style={styles.safe}>
            <ScrollView
                contentContainerStyle={styles.content}
                keyboardShouldPersistTaps="handled"
            >
                <Image source={logo} style={styles.logo} />
                <Text style={styles.eyebrow}>AURAX FIT MEMBERSHIP</Text>
                <Text style={styles.title}>Choose how you want to train</Text>
                <Text style={styles.subtitle}>
                    {lifecycleMessage ??
                        "Starter Pack unlocks the complete app. Premium adds extended insights, offline tools, and an ad-free experience."}
                </Text>

                <View style={styles.tierRow}>
                    <View style={styles.tierCard}>
                        <Ionicons
                            name="sparkles"
                            size={22}
                            color={colors.accent}
                        />
                        <Text style={styles.tierTitle}>Starter Pack</Text>
                        <Text style={styles.tierCopy}>
                            Full app access and 30-day insights
                        </Text>
                    </View>
                    <View style={styles.tierCard}>
                        <Ionicons
                            name="diamond"
                            size={22}
                            color={colors.accent}
                        />
                        <Text style={styles.tierTitle}>Premium</Text>
                        <Text style={styles.tierCopy}>
                            Extended insights, offline tools, no ads
                        </Text>
                    </View>
                </View>

                <TouchableOpacity
                    accessibilityRole="button"
                    disabled={isBusy || isInitializing}
                    style={[
                        styles.primary,
                        (isBusy || isInitializing) && styles.disabled,
                    ]}
                    onPress={() => void openPlans()}
                >
                    {isPresentingPaywall ? (
                        <ActivityIndicator color={colors.onAccent} />
                    ) : (
                        <Text style={styles.primaryText}>
                            View monthly and yearly plans
                        </Text>
                    )}
                </TouchableOpacity>
                <TouchableOpacity
                    accessibilityRole="button"
                    disabled={isBusy}
                    style={[styles.secondary, isBusy && styles.disabled]}
                    onPress={() => void restore()}
                >
                    {isRestoring ? (
                        <ActivityIndicator color={colors.text} />
                    ) : (
                        <Text style={styles.secondaryText}>
                            Restore purchases
                        </Text>
                    )}
                </TouchableOpacity>

                <View style={styles.codeCard}>
                    <Text style={styles.codeTitle}>Have an access code?</Text>
                    <Text style={styles.codeCopy}>
                        Codes grant access directly to your account and do not
                        create a store purchase.
                    </Text>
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
                </View>

                {message || accessError || revenueCatError?.message ? (
                    <Text accessibilityRole="alert" style={styles.message}>
                        {message ?? accessError ?? revenueCatError?.message}
                    </Text>
                ) : null}
                <TouchableOpacity
                    accessibilityRole="button"
                    disabled={isBusy}
                    style={styles.linkButton}
                    onPress={() => void refresh(3, true)}
                >
                    <Text style={styles.link}>Check access again</Text>
                </TouchableOpacity>
                {isCustomerCenterSupported && hasPurchaseHistory ? (
                    <TouchableOpacity
                        accessibilityRole="button"
                        disabled={isBusy}
                        style={styles.linkButton}
                        onPress={() => void manage()}
                    >
                        <Text style={styles.link}>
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
                        Aurax Fit stays locked whenever the server cannot verify
                        access. Your account data remains safe.
                    </Text>
                ) : null}
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = createThemedStyles((colors) => ({
    safe: { flex: 1, backgroundColor: colors.background },
    content: {
        flexGrow: 1,
        padding: spacing.xl,
        paddingBottom: spacing.xxxl,
        alignItems: "stretch",
    },
    logo: {
        width: 64,
        height: 64,
        borderRadius: 32,
        alignSelf: "center",
        marginTop: spacing.lg,
        marginBottom: spacing.lg,
    },
    eyebrow: { ...type.label, color: colors.accent, textAlign: "center" },
    title: {
        ...type.display,
        color: colors.text,
        textAlign: "center",
        marginTop: spacing.sm,
    },
    subtitle: {
        ...type.body,
        color: colors.textSecondary,
        textAlign: "center",
        marginTop: spacing.md,
    },
    tierRow: { flexDirection: "row", gap: spacing.md, marginTop: spacing.xxl },
    tierCard: {
        flex: 1,
        minWidth: 0,
        padding: spacing.lg,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
    },
    tierTitle: {
        fontFamily: fonts.heading,
        fontSize: 16,
        color: colors.text,
        marginTop: spacing.sm,
    },
    tierCopy: {
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 18,
        color: colors.textSecondary,
        marginTop: spacing.xs,
    },
    primary: {
        minHeight: 54,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radii.button,
        backgroundColor: colors.accent,
        marginTop: spacing.xl,
        paddingHorizontal: spacing.lg,
    },
    primaryText: {
        fontFamily: fonts.button,
        fontSize: 15,
        color: colors.onAccent,
    },
    secondary: {
        minHeight: 50,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radii.button,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        backgroundColor: colors.card,
        marginTop: spacing.md,
    },
    secondaryText: {
        fontFamily: fonts.button,
        fontSize: 14,
        color: colors.text,
    },
    disabled: { opacity: 0.5 },
    codeCard: {
        marginTop: spacing.xl,
        padding: spacing.lg,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
    },
    codeTitle: {
        fontFamily: fonts.heading,
        fontSize: 16,
        color: colors.text,
    },
    codeCopy: {
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 18,
        color: colors.textSecondary,
        marginTop: spacing.xs,
    },
    codeRow: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.md },
    input: {
        flex: 1,
        minHeight: 48,
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        backgroundColor: colors.surface,
        color: colors.text,
        paddingHorizontal: spacing.md,
        fontFamily: fonts.labelStrong,
        letterSpacing: 1,
    },
    redeem: {
        minWidth: 76,
        minHeight: 48,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radii.button,
        backgroundColor: colors.accent,
        paddingHorizontal: spacing.md,
    },
    redeemText: { fontFamily: fonts.button, color: colors.onAccent },
    message: {
        ...type.caption,
        color: colors.warning,
        textAlign: "center",
        marginTop: spacing.lg,
    },
    linkButton: {
        minHeight: 44,
        alignItems: "center",
        justifyContent: "center",
        marginTop: spacing.xs,
    },
    link: { fontFamily: fonts.labelStrong, fontSize: 13, color: colors.accent },
    logout: {
        fontFamily: fonts.labelStrong,
        fontSize: 13,
        color: colors.textSecondary,
    },
    footnote: {
        ...type.caption,
        color: colors.textMuted,
        textAlign: "center",
        marginTop: spacing.sm,
    },
}));
