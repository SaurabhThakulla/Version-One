export const AD_UNIT_IDS = {
    banner: process.env.EXPO_PUBLIC_ADMOB_BANNER_AD_UNIT_ID?.trim() ?? "",
    interstitial:
        process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_AD_UNIT_ID?.trim() ?? "",
    rewarded:
        process.env.EXPO_PUBLIC_ADMOB_REWARDED_AD_UNIT_ID?.trim() ?? "",
    native: process.env.EXPO_PUBLIC_ADMOB_NATIVE_AD_UNIT_ID?.trim() ?? "",
} as const;


export const REWARDED_AD_COINS = 5;
// A rewarded ad request carries a signed reward session that expires after an
// hour, and AdMob itself expires a loaded rewarded ad on a similar schedule.
// Rebuild both well before either lapses so a late tap still earns coins.
export const REWARDED_AD_MAX_AGE_MS = 30 * 60 * 1000;
// Show an interstitial at most once per N qualifying completions, and never
// more often than the frequency caps below (per user).
export const INTERSTITIAL_FREQUENCY = 2;
export const INTERSTITIAL_MIN_INTERVAL_MS = 5 * 60 * 1000;
export const INTERSTITIAL_DAILY_LIMIT = 3;

export function isAdUnitConfigured(adUnitId: string) {
    return /^ca-app-pub-\d+\/\d+$/.test(adUnitId);
}
