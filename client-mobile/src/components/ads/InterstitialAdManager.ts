import AsyncStorage from "@react-native-async-storage/async-storage";
import type { InterstitialAd } from "react-native-google-mobile-ads";

import {
    AD_UNIT_IDS,
    INTERSTITIAL_DAILY_LIMIT,
    INTERSTITIAL_FREQUENCY,
    INTERSTITIAL_MIN_INTERVAL_MS,
    isAdUnitConfigured,
} from "../../config/ads";
import { getGoogleMobileAdsModule } from "../../lib/googleMobileAds";
import { getLocalDateKey } from "../../utils/date";

export type InterstitialPlacement = "workout" | "food";

type ImpressionRecord = {
    day: string;
    count: number;
    lastShownAt: number;
};

const getDayKey = getLocalDateKey;

const impressionStorageKey = (userId: string) =>
    `aura_ads_interstitial_impressions_${userId}`;

async function readImpressionRecord(userId: string): Promise<ImpressionRecord> {
    const fallback: ImpressionRecord = {
        day: getDayKey(),
        count: 0,
        lastShownAt: 0,
    };

    try {
        const stored = await AsyncStorage.getItem(impressionStorageKey(userId));

        if (!stored) {
            return fallback;
        }

        const parsed = JSON.parse(stored) as Partial<ImpressionRecord>;

        // Reset the counter when the stored day is not today.
        if (parsed.day !== fallback.day) {
            return fallback;
        }

        return {
            day: fallback.day,
            count: Number.isFinite(parsed.count) ? Number(parsed.count) : 0,
            lastShownAt: Number.isFinite(parsed.lastShownAt)
                ? Number(parsed.lastShownAt)
                : 0,
        };
    } catch {
        return fallback;
    }
}

async function canShowInterstitial(userId: string) {
    const record = await readImpressionRecord(userId);

    if (record.count >= INTERSTITIAL_DAILY_LIMIT) {
        return false;
    }

    return Date.now() - record.lastShownAt >= INTERSTITIAL_MIN_INTERVAL_MS;
}

async function recordInterstitialShown(userId: string) {
    const record = await readImpressionRecord(userId);

    await AsyncStorage.setItem(
        impressionStorageKey(userId),
        JSON.stringify({
            day: getDayKey(),
            count: record.count + 1,
            lastShownAt: Date.now(),
        } satisfies ImpressionRecord)
    );
}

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

        // Per-user frequency caps: minimum 5 minutes between impressions and a
        // maximum of 3 impressions per day. Stored in AsyncStorage per user.
        if (!(await canShowInterstitial(userId))) {
            return false;
        }

        if (!interstitialAd || !isLoaded) {
            return false;
        }

        isLoaded = false;
        await interstitialAd.show();
        await recordInterstitialShown(userId);
        return true;
    } catch (error) {
        isLoaded = false;
        isLoading = false;
        scheduleReload();
        return false;
    }
}

async function showPerScanAd(
    isFreeUser: boolean,
    userId?: string | null
): Promise<boolean> {
    if (!isFreeUser) {
        return false;
    }

    try {
        if (!interstitialAd || !isLoaded) {
            loadInterstitial();
            return false;
        }

        const ad = interstitialAd;
        isLoaded = false;

        const closedPromise = new Promise<void>((resolve) => {
            const googleMobileAds = getGoogleMobileAdsModule();
            if (!googleMobileAds) {
                resolve();
                return;
            }
            const unsubscribeClosed = ad.addAdEventListener(
                googleMobileAds.AdEventType.CLOSED,
                () => {
                    unsubscribeClosed();
                    resolve();
                }
            );
            const unsubscribeError = ad.addAdEventListener(
                googleMobileAds.AdEventType.ERROR,
                () => {
                    unsubscribeError();
                    resolve();
                }
            );
        });

        await ad.show();
        if (userId) {
            void recordInterstitialShown(userId);
        }
        await closedPromise;
        scheduleReload();
        return true;
    } catch (error) {
        isLoaded = false;
        isLoading = false;
        scheduleReload();
        return false;
    }
}

export const InterstitialAdManager = {
    load: loadInterstitial,
    showAfterCompletion,
    showPerScanAd,
};
