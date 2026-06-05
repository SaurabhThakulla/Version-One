const TEST_AD_UNIT_IDS = {
    banner: "ca-app-pub-3940256099942544/9214589741",
    interstitial: "ca-app-pub-3940256099942544/1033173712",
    rewarded: "ca-app-pub-3940256099942544/5224354917",
    native: "ca-app-pub-3940256099942544/2247696110",
} as const;

const PRODUCTION_AD_UNIT_IDS = {
    banner: process.env.EXPO_PUBLIC_ADMOB_BANNER_AD_UNIT_ID?.trim() ?? "",
    interstitial:
        process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_AD_UNIT_ID?.trim() ?? "",
    rewarded:
        process.env.EXPO_PUBLIC_ADMOB_REWARDED_AD_UNIT_ID?.trim() ?? "",
    native: process.env.EXPO_PUBLIC_ADMOB_NATIVE_AD_UNIT_ID?.trim() ?? "",
} as const;

export const USE_TEST_ADS =
    __DEV__ ||
    process.env.EXPO_PUBLIC_GOOGLE_MOBILE_ADS_USE_TEST_IDS === "true";

export const AD_UNIT_IDS = USE_TEST_ADS
    ? TEST_AD_UNIT_IDS
    : PRODUCTION_AD_UNIT_IDS;

export const REWARDED_AD_COINS = 30;
export const INTERSTITIAL_FREQUENCY = 3;

export function isAdUnitConfigured(adUnitId: string) {
    return /^ca-app-pub-\d+\/\d+$/.test(adUnitId);
}
