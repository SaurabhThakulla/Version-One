// Web stub for react-native-google-mobile-ads.
//
// The real package imports react-native internals (codegenNativeComponent),
// which Metro refuses to bundle for web. Every caller in src/ already gates on
// isGoogleMobileAdsAvailable(), which returns false when Platform.OS === "web",
// so nothing here is ever invoked at runtime — it exists purely so the web
// bundle can resolve the module.
const React = require("react");

function NullAdComponent() {
    return null;
}

class UnavailableAd {
    static createForAdRequest() {
        return new UnavailableAd();
    }

    addAdEventListener() {
        return function removeListener() {};
    }

    load() {}

    show() {
        return Promise.reject(new Error("Ads are unavailable on web."));
    }

    get loaded() {
        return false;
    }
}

const TestIds = {
    ADAPTIVE_BANNER: "",
    APP_OPEN: "",
    BANNER: "",
    INTERSTITIAL: "",
    NATIVE: "",
    REWARDED: "",
    REWARDED_INTERSTITIAL: "",
};

const AdEventType = {
    LOADED: "loaded",
    ERROR: "error",
    OPENED: "opened",
    CLICKED: "clicked",
    CLOSED: "closed",
    PAID: "paid",
};

const RewardedAdEventType = {
    LOADED: "rewarded_loaded",
    EARNED_REWARD: "rewarded_earned_reward",
};

const BannerAdSize = {
    BANNER: "BANNER",
    FULL_BANNER: "FULL_BANNER",
    LARGE_BANNER: "LARGE_BANNER",
    MEDIUM_RECTANGLE: "MEDIUM_RECTANGLE",
    ANCHORED_ADAPTIVE_BANNER: "ANCHORED_ADAPTIVE_BANNER",
    INLINE_ADAPTIVE_BANNER: "INLINE_ADAPTIVE_BANNER",
};

const NativeAdEventType = {
    CLICKED: "clicked",
    IMPRESSION: "impression",
};

function mobileAds() {
    return {
        initialize() {
            return Promise.resolve([]);
        },
        setRequestConfiguration() {
            return Promise.resolve();
        },
    };
}

module.exports = {
    __esModule: true,
    default: mobileAds,
    AdEventType,
    AdsConsent: {
        requestInfoUpdate: () => Promise.resolve({}),
        loadAndShowConsentFormIfRequired: () => Promise.resolve({}),
    },
    BannerAd: NullAdComponent,
    BannerAdSize,
    InterstitialAd: UnavailableAd,
    NativeAd: UnavailableAd,
    NativeAdEventType,
    NativeAdView: NullAdComponent,
    NativeAsset: NullAdComponent,
    NativeMediaView: NullAdComponent,
    RewardedAd: UnavailableAd,
    RewardedAdEventType,
    RewardedInterstitialAd: UnavailableAd,
    TestIds,
};
