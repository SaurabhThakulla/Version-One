import Constants from "expo-constants";
import { Platform, TurboModuleRegistry } from "react-native";

type GoogleMobileAdsModule = typeof import("react-native-google-mobile-ads");

export const EXPO_GO_REAL_ADS_MESSAGE =
    "Expo Go cannot run real ads. Use a production build to show AdMob ads.";

let cachedModule: GoogleMobileAdsModule | null | undefined;
let initializationPromise: Promise<boolean> | undefined;

export function isExpoGo() {
    return Constants.appOwnership === "expo";
}

export function getGoogleMobileAdsUnavailableMessage() {
    return isExpoGo() ? EXPO_GO_REAL_ADS_MESSAGE : "Ads are unavailable on this build.";
}

export function isGoogleMobileAdsAvailable() {
    if (Platform.OS === "web" || isExpoGo()) {
        return false;
    }

    return Boolean(TurboModuleRegistry.get("RNGoogleMobileAdsModule"));
}

export function getGoogleMobileAdsModule(): GoogleMobileAdsModule | null {
    if (cachedModule !== undefined) {
        return cachedModule;
    }

    if (!isGoogleMobileAdsAvailable()) {
        cachedModule = null;
        return cachedModule;
    }

    try {
        cachedModule = require("react-native-google-mobile-ads") as GoogleMobileAdsModule;
    } catch (error) {
        cachedModule = null;
    }

    return cachedModule;
}

export function initializeGoogleMobileAds() {
    const googleMobileAds = getGoogleMobileAdsModule();

    if (!googleMobileAds) {
        return Promise.resolve(false);
    }

    if (!initializationPromise) {
        initializationPromise = googleMobileAds
            .default()
            .initialize()
            .then(function handleInitialized() {
                return true;
            })
            .catch(function handleInitializationError(error) {
                initializationPromise = undefined;
                return false;
            });
    }

    return initializationPromise;
}