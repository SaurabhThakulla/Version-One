export const AD_UNIT_IDS = {
    banner: process.env.EXPO_PUBLIC_ADMOB_BANNER_AD_UNIT_ID?.trim() ?? "",
    leaderboardBanner:
        process.env.EXPO_PUBLIC_ADMOB_LEADERBOARD_BANNER_AD_UNIT_ID?.trim()
        ?? process.env.EXPO_PUBLIC_ADMOB_BANNER_AD_UNIT_ID?.trim()
        ?? "",
    interstitial:
        process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_AD_UNIT_ID?.trim() ?? "",
    rewarded:
        process.env.EXPO_PUBLIC_ADMOB_REWARDED_AD_UNIT_ID?.trim() ?? "",
    native: process.env.EXPO_PUBLIC_ADMOB_NATIVE_AD_UNIT_ID?.trim() ?? "",
} as const;


export const REWARDED_AD_COINS = 5;
// Show an interstitial at most once per N qualifying completions, and never
// more often than the frequency caps below (per user).
export const INTERSTITIAL_FREQUENCY = 2;
export const INTERSTITIAL_MIN_INTERVAL_MS = 5 * 60 * 1000;
export const INTERSTITIAL_DAILY_LIMIT = 3;

export function isAdUnitConfigured(adUnitId: string) {
    return /^ca-app-pub-\d+\/\d+$/.test(adUnitId);
}
