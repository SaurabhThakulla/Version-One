// Official Google AdMob Android test ad unit IDs. Safe to use in any
// non-production build; they always fill and never affect real revenue.
const TEST_AD_UNIT_IDS = {
    banner: "ca-app-pub-3940256099942544/6300978111",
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

export const REWARDED_AD_COINS = 10;
// Show an interstitial at most once per N qualifying completions, and never
// more often than the frequency caps below (per user).
export const INTERSTITIAL_FREQUENCY = 2;
export const INTERSTITIAL_MIN_INTERVAL_MS = 5 * 60 * 1000;
export const INTERSTITIAL_DAILY_LIMIT = 3;

export function isAdUnitConfigured(adUnitId: string) {
    return /^ca-app-pub-\d+\/\d+$/.test(adUnitId);
}
