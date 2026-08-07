import { createThemedStyles } from "../../styling/theme";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import type { RewardedAd } from "react-native-google-mobile-ads";

import type {
    AdRewardSessionResponse,
    AdRewardVerificationMode,
} from "../../api/shop";
import {
    AD_UNIT_IDS,
    REWARDED_AD_MAX_AGE_MS,
    isAdUnitConfigured,
} from "../../config/ads";
import { colors, fonts, radii } from "../../styling/theme";
import {
    getGoogleMobileAdsModule,
    getGoogleMobileAdsUnavailableMessage,
    initializeGoogleMobileAds,
    isGoogleMobileAdsAvailable,
} from "../../lib/googleMobileAds";

type RewardedAdButtonProps = {
    disabled?: boolean;
    rewardCoins: number;
    createRewardSession(): Promise<AdRewardSessionResponse>;
    onRewardEarned(
        verificationMode: AdRewardVerificationMode
    ): Promise<void> | void;
    onMessage?(message: string): void;
};

type RewardedAdStatus =
    | "idle"
    | "initializing"
    | "loading"
    | "ready"
    | "showing"
    | "error"
    | "unavailable"
    | "unconfigured";

// Both checks are synchronous and never change for the life of the build, so
// they resolve straight into the initial state instead of needing an effect.
function getInitialStatus(): RewardedAdStatus {
    if (!isAdUnitConfigured(AD_UNIT_IDS.rewarded)) {
        return "unconfigured";
    }

    if (!isGoogleMobileAdsAvailable()) {
        return "unavailable";
    }

    return "idle";
}

function getAdLoadErrorMessage(error: unknown) {
    const adError = error as { code?: string; message?: string };
    const details = adError.code ?? adError.message;

    return details
        ? `Ad is unavailable right now (${details}). Tap again to retry.`
        : "Ad is unavailable right now. Tap again to retry.";
}
export default function RewardedAdButton({
    disabled = false,
    rewardCoins,
    createRewardSession,
    onRewardEarned,
    onMessage,
}: RewardedAdButtonProps) {
    const [rewardedAd, setRewardedAd] = useState<RewardedAd | null>(null);
    const [status, setStatus] = useState<RewardedAdStatus>(getInitialStatus);
    const [loadAttempt, setLoadAttempt] = useState(0);
    const rewardHandledRef = useRef(false);
    const preparedAtRef = useRef(0);
    const autoShowRef = useRef(false);
    const verificationModeRef =
        useRef<AdRewardVerificationMode>("client");
    const createRewardSessionRef = useRef(createRewardSession);
    const onRewardEarnedRef = useRef(onRewardEarned);
    const onMessageRef = useRef(onMessage);

    useEffect(function updateSessionCallback() {
        createRewardSessionRef.current = createRewardSession;
    }, [createRewardSession]);

    useEffect(function updateRewardCallback() {
        onRewardEarnedRef.current = onRewardEarned;
    }, [onRewardEarned]);

    useEffect(function updateMessageCallback() {
        onMessageRef.current = onMessage;
    }, [onMessage]);

    const showRewardedAd = useCallback(async function showRewardedAd(
        ad: RewardedAd
    ) {
        rewardHandledRef.current = false;
        setStatus("showing");

        try {
            // show() throws synchronously when the native ad is no longer
            // loaded, so it cannot be handled by chaining .catch() onto it.
            await ad.show();
        } catch (error) {
            setRewardedAd(null);
            setStatus("error");
            onMessageRef.current?.(
                "Ad could not be opened. Tap again to retry."
            );
        }
    }, []);

    useEffect(function prepareRewardedAd() {
        let active = true;
        let ad: RewardedAd | null = null;
        let unsubscribeLoaded: (() => void) | undefined;
        let unsubscribeReward: (() => void) | undefined;
        let unsubscribeClosed: (() => void) | undefined;
        let unsubscribeError: (() => void) | undefined;

        // Nothing is prepared until the first tap. The reward session is signed
        // for one ad request and expires within the hour, so creating it while
        // the user is only passing through the tab risks spending it on an ad
        // that is never watched.
        if (loadAttempt === 0) {
            return;
        }

        if (!isAdUnitConfigured(AD_UNIT_IDS.rewarded)) {
            setStatus("unconfigured");
            return;
        }

        if (!isGoogleMobileAdsAvailable()) {
            setStatus("unavailable");
            return;
        }

        async function initializeAndLoadAd() {
            const initialized = await initializeGoogleMobileAds();

            if (!active) {
                return;
            }

            const googleMobileAds = getGoogleMobileAdsModule();

            if (!initialized || !googleMobileAds) {
                setStatus("error");
                return;
            }

            let session: AdRewardSessionResponse;

            try {
                session = await createRewardSessionRef.current();
            } catch (error) {
                setStatus("error");
                onMessageRef.current?.(
                    "Reward verification is unavailable right now."
                );
                return;
            }

            if (!active) {
                return;
            }

            verificationModeRef.current = session.verificationMode;
            const rewarded = googleMobileAds.RewardedAd.createForAdRequest(
                AD_UNIT_IDS.rewarded,
                {
                    requestNonPersonalizedAdsOnly: true,
                    ...(session.serverSideVerificationOptions
                        ? {
                              serverSideVerificationOptions:
                                  session.serverSideVerificationOptions,
                          }
                        : {}),
                }
            );

            ad = rewarded;
            preparedAtRef.current = Date.now();
            setRewardedAd(rewarded);
            setStatus("loading");

            unsubscribeLoaded = rewarded.addAdEventListener(
                googleMobileAds.RewardedAdEventType.LOADED,
                function handleLoaded() {
                    if (!active) {
                        return;
                    }

                    setStatus("ready");

                    // The tap that asked for this ad is still waiting on it.
                    if (autoShowRef.current) {
                        autoShowRef.current = false;
                        void showRewardedAd(rewarded);
                    }
                }
            );

            unsubscribeReward = rewarded.addAdEventListener(
                googleMobileAds.RewardedAdEventType.EARNED_REWARD,
                function handleEarnedReward() {
                    if (rewardHandledRef.current) {
                        return;
                    }

                    rewardHandledRef.current = true;
                    void Promise.resolve(
                        onRewardEarnedRef.current(
                            verificationModeRef.current
                        )
                    ).catch(
                        function handleRewardError(error) {
                            onMessageRef.current?.(
                                "Your reward could not be credited. Please try again."
                            );
                        }
                    );
                }
            );

            unsubscribeClosed = rewarded.addAdEventListener(
                googleMobileAds.AdEventType.CLOSED,
                function handleClosed() {
                    if (!active) {
                        return;
                    }

                    // Warm the next ad so the following tap opens immediately.
                    autoShowRef.current = false;
                    setRewardedAd(null);
                    setStatus("initializing");
                    setLoadAttempt((attempt) => attempt + 1);
                }
            );

            unsubscribeError = rewarded.addAdEventListener(
                googleMobileAds.AdEventType.ERROR,
                function handleError(error) {
                    if (!active) {
                        return;
                    }

                    autoShowRef.current = false;
                    setRewardedAd(null);
                    setStatus("error");
                    onMessageRef.current?.(getAdLoadErrorMessage(error));
                }
            );

            rewarded.load();
        }

        void initializeAndLoadAd();

        return function cleanupRewardedAd() {
            active = false;
            unsubscribeLoaded?.();
            unsubscribeReward?.();
            unsubscribeClosed?.();
            unsubscribeError?.();
            ad?.removeAllListeners();
        };
    }, [loadAttempt, showRewardedAd]);

    function handlePress() {
        if (disabled || status === "showing") {
            return;
        }

        if (status === "unavailable") {
            onMessageRef.current?.(
                getGoogleMobileAdsUnavailableMessage()
            );
            return;
        }

        if (status === "unconfigured") {
            onMessageRef.current?.(
                "The rewarded ad unit is not configured for this build."
            );
            return;
        }

        if (status === "initializing" || status === "loading") {
            // An ad is already on the way; open it the moment it lands.
            autoShowRef.current = true;
            return;
        }

        const isStale =
            Date.now() - preparedAtRef.current > REWARDED_AD_MAX_AGE_MS;

        if (rewardedAd && status === "ready" && !isStale) {
            void showRewardedAd(rewardedAd);
            return;
        }

        // Idle, errored, or holding an ad whose signed reward session has aged
        // out. Rebuild from a fresh session and show it once it loads.
        autoShowRef.current = true;
        setRewardedAd(null);
        setStatus("initializing");
        setLoadAttempt((attempt) => attempt + 1);
    }

    const isBusy = status === "initializing" || status === "loading";
    const isButtonDisabled = disabled || status === "showing";
    const buttonText =
        status === "unavailable"
            ? "Ads unavailable in Expo Go"
            : status === "unconfigured"
              ? "Rewarded ad not configured"
              : status === "showing"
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
                onPress={handlePress}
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
