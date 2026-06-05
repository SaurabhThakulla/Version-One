import { Platform, TurboModuleRegistry } from "react-native";

type GoogleMobileAdsModule = typeof import("react-native-google-mobile-ads");

let cachedModule: GoogleMobileAdsModule | null | undefined;
let initializationPromise: Promise<boolean> | undefined;

export function isGoogleMobileAdsAvailable() {
    if (Platform.OS === "web") {
        return false;
    }

    return Boolean(
        TurboModuleRegistry.get("RNGoogleMobileAdsModule")
    );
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
        console.warn("Google Mobile Ads native module is unavailable:", error);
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
                console.warn("Google Mobile Ads initialization failed:", error);
                initializationPromise = undefined;
                return false;
            });
    }

    return initializationPromise;
}
