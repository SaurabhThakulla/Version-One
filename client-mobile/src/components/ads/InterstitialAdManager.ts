import AsyncStorage from "@react-native-async-storage/async-storage";
import type { InterstitialAd } from "react-native-google-mobile-ads";

import {
    AD_UNIT_IDS,
    INTERSTITIAL_FREQUENCY,
    isAdUnitConfigured,
} from "../../config/ads";
import { getGoogleMobileAdsModule } from "../../lib/googleMobileAds";

export type InterstitialPlacement = "workout" | "food";

let interstitialAd: InterstitialAd | null = null;
let isLoaded = false;
let isLoading = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleReload() {
    if (retryTimer) {
        clearTimeout(retryTimer);
    }

    retryTimer = setTimeout(function retryInterstitialLoad() {
        retryTimer = null;
        loadInterstitial();
    }, 15000);
}

function createInterstitial() {
    if (!isAdUnitConfigured(AD_UNIT_IDS.interstitial)) {
        return null;
    }

    const googleMobileAds = getGoogleMobileAdsModule();

    if (!googleMobileAds) {
        return null;
    }

    const ad = googleMobileAds.InterstitialAd.createForAdRequest(
        AD_UNIT_IDS.interstitial,
        {
        requestNonPersonalizedAdsOnly: true,
        }
    );

    ad.addAdEventListener(googleMobileAds.AdEventType.LOADED, function handleLoaded() {
        isLoaded = true;
        isLoading = false;
    });

    ad.addAdEventListener(googleMobileAds.AdEventType.CLOSED, function handleClosed() {
        isLoaded = false;
        isLoading = false;
        loadInterstitial();
    });

    ad.addAdEventListener(googleMobileAds.AdEventType.ERROR, function handleError() {
        isLoaded = false;
        isLoading = false;
        scheduleReload();
    });

    return ad;
}

function loadInterstitial() {
    if (isLoaded || isLoading) {
        return;
    }

    if (!interstitialAd) {
        interstitialAd = createInterstitial();
    }

    if (!interstitialAd) {
        return;
    }

    isLoading = true;
    interstitialAd.load();
}

async function incrementCompletionCount(
    placement: InterstitialPlacement,
    userId: string
) {
    const storageKey = `aura_ads_${placement}_completion_count_${userId}`;
    const storedCount = await AsyncStorage.getItem(storageKey);
    const currentCount = Number(storedCount ?? "0");
    const nextCount = Number.isFinite(currentCount) ? currentCount + 1 : 1;

    await AsyncStorage.setItem(storageKey, String(nextCount));
    return nextCount;
}

async function showAfterCompletion(
    placement: InterstitialPlacement,
    isFreeUser: boolean,
    userId?: string | null
) {
    if (!isFreeUser || !userId) {
        return false;
    }

    try {
        const completionCount = await incrementCompletionCount(
            placement,
            userId
        );

        loadInterstitial();

        if (completionCount % INTERSTITIAL_FREQUENCY !== 0) {
            return false;
        }

        if (!interstitialAd || !isLoaded) {
            return false;
        }

        isLoaded = false;
        await interstitialAd.show();
        return true;
    } catch (error) {
        console.warn("Interstitial ad could not be shown:", error);
        isLoaded = false;
        isLoading = false;
        scheduleReload();
        return false;
    }
}

export const InterstitialAdManager = {
    load: loadInterstitial,
    showAfterCompletion,
};
