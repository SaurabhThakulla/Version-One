const appJson = require("./app.json");

const TEST_APP_IDS = {
    android: "ca-app-pub-3940256099942544~3347511713",
    ios: "ca-app-pub-3940256099942544~1458002511",
};

const isProductionBuild = process.env.EAS_BUILD_PROFILE === "production";
const explicitTestIds =
    process.env.EXPO_PUBLIC_GOOGLE_MOBILE_ADS_USE_TEST_IDS === "true";

// A production build that is explicitly told to use test ids is almost always a
// misconfiguration, so fail fast on that one case only.
if (isProductionBuild && explicitTestIds) {
    throw new Error("Production builds cannot use Google test ad IDs.");
}

// Test ids everywhere except production. Production uses the real ids from EAS
// env when present; when they are missing we fall back to the test app id and
// leave the ad unit ids empty (see src/config/ads.ts) so the build still
// succeeds and simply renders no ads until the real ids are configured.
const useTestAds = explicitTestIds || !isProductionBuild;

const APP_ID_PATTERN = /^ca-app-pub-\d+~\d+$/;
const AD_UNIT_PATTERN = /^ca-app-pub-\d+\/\d+$/;

const resolveProductionAppId = (name, fallback) => {
    const value = process.env[name]?.trim() ?? "";

    if (!value) {
        console.warn(
            `[app.config] ${name} is not set; using a test AdMob app id for this ` +
                `production build. Set the real id in EAS env before serving live ads.`
        );
        return fallback;
    }

    if (!APP_ID_PATTERN.test(value)) {
        // A value that is present but malformed is a real mistake, so stop.
        throw new Error(`${name} must be a valid AdMob app id when set.`);
    }

    return value;
};

const androidAppId = useTestAds
    ? TEST_APP_IDS.android
    : resolveProductionAppId(
          "EXPO_PUBLIC_ADMOB_ANDROID_APP_ID",
          TEST_APP_IDS.android
      );

const iosAppId = useTestAds
    ? TEST_APP_IDS.ios
    : resolveProductionAppId("EXPO_PUBLIC_ADMOB_IOS_APP_ID", TEST_APP_IDS.ios);

const googleIosUrlScheme = process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME?.trim();
const googleSignInPlugin = googleIosUrlScheme
    ? [
          "@react-native-google-signin/google-signin",
          { iosUrlScheme: googleIosUrlScheme },
      ]
    : "@react-native-google-signin/google-signin";

// Surface (but don't block on) production ad unit ids that are missing or
// malformed: those placements just won't render until configured in EAS env.
if (isProductionBuild && !useTestAds) {
    const missingAdUnits = [
        "EXPO_PUBLIC_ADMOB_BANNER_AD_UNIT_ID",
        "EXPO_PUBLIC_ADMOB_INTERSTITIAL_AD_UNIT_ID",
        "EXPO_PUBLIC_ADMOB_REWARDED_AD_UNIT_ID",
        "EXPO_PUBLIC_ADMOB_NATIVE_AD_UNIT_ID",
    ].filter((name) => !AD_UNIT_PATTERN.test(process.env[name]?.trim() ?? ""));

    if (missingAdUnits.length > 0) {
        console.warn(
            `[app.config] Production AdMob ad unit ids not set (${missingAdUnits.join(", ")}); ` +
                "those placements will not render until they are configured in EAS env."
        );
    }
}

const baseConfig = appJson.expo;
// app.json intentionally does not declare react-native-google-mobile-ads: its
// app ids depend on the build profile (test ids for dev/preview, real ids from
// EAS env for production), so the plugin is added here with resolved values.
// The filter stays as a guard in case the plugin is ever re-added to app.json.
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
                androidAppId,
                iosAppId,
            },
        ],
        googleSignInPlugin,
        // Sentry: wires native builds for crash reporting + source map upload.
        // Upload runs at `eas build` only when SENTRY_AUTH_TOKEN (+ org/project,
        // via sentry.properties or env) are set; otherwise it's a safe no-op.
        "@sentry/react-native",
    ],
};
