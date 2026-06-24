const appJson = require("./app.json");

const TEST_APP_IDS = {
    android: "ca-app-pub-3940256099942544~3347511713",
    ios: "ca-app-pub-3940256099942544~1458002511",
};

const isProductionBuild = process.env.EAS_BUILD_PROFILE === "production";
const useTestAds =
    process.env.EXPO_PUBLIC_GOOGLE_MOBILE_ADS_USE_TEST_IDS === "true" ||
    !isProductionBuild;

if (
    isProductionBuild &&
    process.env.EXPO_PUBLIC_GOOGLE_MOBILE_ADS_USE_TEST_IDS === "true"
) {
    throw new Error("Production builds cannot use Google test ad IDs.");
}

const requireProductionValue = (name, pattern) => {
    const value = process.env[name]?.trim() ?? "";

    if (!pattern.test(value)) {
        throw new Error(`${name} must be configured for production builds.`);
    }

    return value;
};

// iOS AdMob ids are optional for Android-only production builds. Use a
// provided iOS app id when present (and valid), otherwise fall back to the
// Google test iOS app id so the native plugin still receives a valid value.
const resolveProductionIosAppId = () => {
    const value = process.env.EXPO_PUBLIC_ADMOB_IOS_APP_ID?.trim() ?? "";

    if (!value) {
        return TEST_APP_IDS.ios;
    }

    if (!/^ca-app-pub-\d+~\d+$/.test(value)) {
        throw new Error(
            "EXPO_PUBLIC_ADMOB_IOS_APP_ID must be a valid AdMob app id when set."
        );
    }

    return value;
};

const productionAppIds = {
    android: isProductionBuild
        ? requireProductionValue(
              "EXPO_PUBLIC_ADMOB_ANDROID_APP_ID",
              /^ca-app-pub-\d+~\d+$/
          )
        : "",
    ios: isProductionBuild ? resolveProductionIosAppId() : "",
};

if (isProductionBuild) {
    for (const name of [
        "EXPO_PUBLIC_ADMOB_BANNER_AD_UNIT_ID",
        "EXPO_PUBLIC_ADMOB_INTERSTITIAL_AD_UNIT_ID",
        "EXPO_PUBLIC_ADMOB_REWARDED_AD_UNIT_ID",
        "EXPO_PUBLIC_ADMOB_NATIVE_AD_UNIT_ID",
    ]) {
        requireProductionValue(name, /^ca-app-pub-\d+\/\d+$/);
    }
}

const baseConfig = appJson.expo;
const plugins = baseConfig.plugins.filter((plugin) => {
    const name = Array.isArray(plugin) ? plugin[0] : plugin;
    return name !== "react-native-google-mobile-ads";
});

module.exports = {
    ...baseConfig,
    plugins: [
        ...plugins,
        [
            "react-native-google-mobile-ads",
            {
                androidAppId: useTestAds
                    ? TEST_APP_IDS.android
                    : productionAppIds.android,
                iosAppId: useTestAds
                    ? TEST_APP_IDS.ios
                    : productionAppIds.ios,
            },
        ],
        // Sentry: wires native builds for crash reporting + source map upload.
        // Upload runs at `eas build` only when SENTRY_AUTH_TOKEN (+ org/project,
        // via sentry.properties or env) are set; otherwise it's a safe no-op.
        "@sentry/react-native",
    ],
};
