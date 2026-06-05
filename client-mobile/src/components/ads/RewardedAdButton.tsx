import React, { useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import {
    AdEventType,
    RewardedAd,
    RewardedAdEventType,
} from "react-native-google-mobile-ads";

import {
    AD_UNIT_IDS,
    REWARDED_AD_COINS,
    isAdUnitConfigured,
} from "../../config/ads";
import { colors, fonts, radii } from "../../styling/theme";

type RewardedAdButtonProps = {
    disabled?: boolean;
    onRewardEarned(): Promise<void> | void;
    onMessage?(message: string): void;
};

export default function RewardedAdButton({
    disabled = false,
    onRewardEarned,
    onMessage,
}: RewardedAdButtonProps) {
    const [rewardedAd, setRewardedAd] = useState<RewardedAd | null>(null);
    const [isLoaded, setIsLoaded] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [isShowing, setIsShowing] = useState(false);
    const rewardHandledRef = useRef(false);
    const onRewardEarnedRef = useRef(onRewardEarned);
    const onMessageRef = useRef(onMessage);

    useEffect(function updateRewardCallback() {
        onRewardEarnedRef.current = onRewardEarned;
    }, [onRewardEarned]);

    useEffect(function updateMessageCallback() {
        onMessageRef.current = onMessage;
    }, [onMessage]);

    useEffect(function prepareRewardedAd() {
        if (!isAdUnitConfigured(AD_UNIT_IDS.rewarded)) {
            setIsLoading(false);
            return;
        }

        const ad = RewardedAd.createForAdRequest(AD_UNIT_IDS.rewarded, {
            requestNonPersonalizedAdsOnly: true,
        });

        setRewardedAd(ad);

        const unsubscribeLoaded = ad.addAdEventListener(
            RewardedAdEventType.LOADED,
            function handleLoaded() {
                setIsLoaded(true);
                setIsLoading(false);
                setIsShowing(false);
            }
        );

        const unsubscribeReward = ad.addAdEventListener(
            RewardedAdEventType.EARNED_REWARD,
            function handleEarnedReward() {
                if (rewardHandledRef.current) {
                    return;
                }

                rewardHandledRef.current = true;
                void Promise.resolve(onRewardEarnedRef.current()).catch(
                    function handleRewardError(error) {
                        console.warn("Reward could not be credited:", error);
                        onMessageRef.current?.(
                            "Your reward could not be credited. Please try again."
                        );
                    }
                );
            }
        );

        const unsubscribeClosed = ad.addAdEventListener(
            AdEventType.CLOSED,
            function handleClosed() {
                setIsLoaded(false);
                setIsShowing(false);
                setIsLoading(true);
                ad.load();
            }
        );

        const unsubscribeError = ad.addAdEventListener(
            AdEventType.ERROR,
            function handleError() {
                setIsLoaded(false);
                setIsShowing(false);
                setIsLoading(false);
                onMessageRef.current?.(
                    "Ad is unavailable right now. Please try again later."
                );
            }
        );

        ad.load();

        return function cleanupRewardedAd() {
            unsubscribeLoaded();
            unsubscribeReward();
            unsubscribeClosed();
            unsubscribeError();
            ad.removeAllListeners();
        };
    }, []);

    function handlePress() {
        if (disabled || isShowing) {
            return;
        }

        if (!rewardedAd || !isLoaded) {
            onMessageRef.current?.(
                "Ad is not ready yet. Please try again in a moment."
            );

            if (rewardedAd && !isLoading) {
                setIsLoading(true);
                rewardedAd.load();
            }

            return;
        }

        rewardHandledRef.current = false;
        setIsShowing(true);

        rewardedAd.show().catch(function handleShowError(error) {
            console.warn("Rewarded ad could not be shown:", error);
            setIsShowing(false);
            setIsLoaded(false);
            setIsLoading(true);
            onMessageRef.current?.(
                "Ad could not be opened. Please try again in a moment."
            );
            rewardedAd.load();
        });
    }

    const isButtonDisabled = disabled || isShowing;
    const buttonText = isShowing
        ? "Opening ad..."
        : isLoading
          ? "Loading ad..."
          : `Watch ad to earn ${REWARDED_AD_COINS} coins`;

    return (
        <View style={styles.wrapper}>
            <TouchableOpacity
                activeOpacity={0.86}
                style={[
                    styles.button,
                    isButtonDisabled && styles.buttonDisabled,
                ]}
                onPress={handlePress}
                disabled={isButtonDisabled}
            >
                {isLoading ? (
                    <ActivityIndicator size="small" color={colors.background} />
                ) : null}
                <Text style={styles.buttonText}>{buttonText}</Text>
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    wrapper: {
        alignItems: "flex-end",
    },
    button: {
        minHeight: 40,
        paddingHorizontal: 16,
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
        color: colors.background,
        fontFamily: fonts.button,
        fontSize: 12,
        fontWeight: "900",
    },
});
