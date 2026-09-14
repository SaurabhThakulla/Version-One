import React from "react";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";

import type {
    AdRewardSessionResponse,
    AdRewardVerificationMode,
} from "../../api/shop";
import { useRewardedAd } from "./useRewardedAd";
import { colors, createThemedStyles, fonts, radii } from "../../styling/theme";

type RewardedAdButtonProps = {
    disabled?: boolean;
    rewardCoins: number;
    createRewardSession(): Promise<AdRewardSessionResponse>;
    onRewardEarned(
        verificationMode: AdRewardVerificationMode
    ): Promise<void> | void;
    onMessage?(message: string): void;
};

/**
 * The shop's "watch an ad for coins" button.
 *
 * Only the button now: the ad lifecycle lives in useRewardedAd, which the
 * activity start gate shares.
 */
export default function RewardedAdButton({
    disabled = false,
    rewardCoins,
    createRewardSession,
    onRewardEarned,
    onMessage,
}: RewardedAdButtonProps) {
    const { status, request, isBusy, isShowing } = useRewardedAd({
        createRewardSession,
        onRewardEarned,
        ...(onMessage ? { onMessage } : {}),
    });

    const isButtonDisabled = disabled || isShowing;
    const buttonText =
        status === "unavailable"
            ? "Ads unavailable in Expo Go"
            : status === "unconfigured"
              ? "Rewarded ad not configured"
              : isShowing
                ? "Opening ad..."
                : isBusy
                  ? "Loading ad..."
                  : status === "error"
                    ? "Retry rewarded ad"
                    : `Watch ad to earn ${rewardCoins} coins`;

    return (
        <View style={styles.wrapper}>
            <TouchableOpacity
                activeOpacity={0.86}
                style={[
                    styles.button,
                    isButtonDisabled && styles.buttonDisabled,
                ]}
                onPress={() => {
                    if (!disabled) {
                        request();
                    }
                }}
                disabled={isButtonDisabled}
            >
                {isBusy ? (
                    <ActivityIndicator size="small" color={colors.onAccent} />
                ) : null}
                <Text style={styles.buttonText} numberOfLines={1} ellipsizeMode="tail">
                    {buttonText}
                </Text>
            </TouchableOpacity>
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    wrapper: {
        alignItems: "flex-end",
        maxWidth: "100%",
    },
    button: {
        minHeight: 40,
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: radii.button,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        backgroundColor: colors.accent,
    },
    buttonDisabled: {
        opacity: 0.55,
    },
    buttonText: {
        flexShrink: 1,
        color: colors.onAccent,
        fontFamily: fonts.button,
        fontSize: 12,
        fontWeight: "900",
        textAlign: "center",
    },
}));
