const TEST_AD_UNIT_IDS = {
    banner: "ca-app-pub-3940256099942544/9214589741",
    interstitial: "ca-app-pub-3940256099942544/1033173712",
    rewarded: "ca-app-pub-3940256099942544/5224354917",
    native: "ca-app-pub-3940256099942544/2247696110",
} as const;

const PRODUCTION_AD_UNIT_IDS = {
    banner: "REPLACE_WITH_PRODUCTION_BANNER_AD_UNIT_ID",
    interstitial: "REPLACE_WITH_PRODUCTION_INTERSTITIAL_AD_UNIT_ID",
    rewarded: "REPLACE_WITH_PRODUCTION_REWARDED_AD_UNIT_ID",
    native: "REPLACE_WITH_PRODUCTION_NATIVE_AD_UNIT_ID",
} as const;

export const AD_UNIT_IDS = __DEV__
    ? TEST_AD_UNIT_IDS
    : PRODUCTION_AD_UNIT_IDS;

export const REWARDED_AD_COINS = 30;
export const INTERSTITIAL_FREQUENCY = 3;

export function isAdUnitConfigured(adUnitId: string) {
    return !adUnitId.startsWith("REPLACE_WITH_");
}
