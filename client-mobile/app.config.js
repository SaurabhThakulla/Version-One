const { withAndroidManifest, withGradleProperties, withMainActivity } = require("@expo/config-plugins");

const isProductionBuild = process.env.EAS_BUILD_PROFILE?.startsWith("production");
const buildPlatform = process.env.EAS_BUILD_PLATFORM;

const APP_ID_PATTERN = /^ca-app-pub-\d+~\d+$/;
const AD_UNIT_PATTERN = /^ca-app-pub-\d+\/\d+$/;
const TEST_ADMOB_APP_IDS = {
    android: "ca-app-pub-3940256099942544~3347511713",
    ios: "ca-app-pub-3940256099942544~1458002511",
};

const GRADLE_MEMORY_PROPERTIES = {
    "org.gradle.jvmargs": "-Xmx1536m -XX:MaxMetaspaceSize=384m -XX:ReservedCodeCacheSize=256m",
    "org.gradle.parallel": "false",
    "org.gradle.workers.max": "2",
};

const upsertGradleProperty = (properties, key, value) => {
    const existing = properties.find(
        (property) => property.type === "property" && property.key === key
    );

    if (existing) {
        existing.value = value;
        return;
    }

    properties.push({ type: "property", key, value });
};

const withAndroidGradleMemory = (config) =>
    withGradleProperties(config, (config) => {
        for (const [key, value] of Object.entries(GRADLE_MEMORY_PROPERTIES)) {
            upsertGradleProperty(config.modResults, key, value);
        }

        return config;
    });
const ensureUsesPermission = (manifest, permissionName) => {
    manifest["uses-permission"] ??= [];

    const exists = manifest["uses-permission"].some(
        (permission) => permission.$?.["android:name"] === permissionName
    );

    if (!exists) {
        manifest["uses-permission"].push({
            $: { "android:name": permissionName },
        });
    }
};

const removeUsesPermission = (manifest, permissionName) => {
    manifest["uses-permission"] = (manifest["uses-permission"] ?? []).filter(
        (permission) => permission.$?.["android:name"] !== permissionName
    );
};

const ensureHealthConnectPackageQuery = (manifest) => {
    manifest.queries ??= [];
    const queries = manifest.queries[0] ?? {};
    queries.package ??= [];

    const exists = queries.package.some(
        (entry) => entry.$?.["android:name"] === "com.google.android.apps.healthdata"
    );

    if (!exists) {
        queries.package.push({
            $: { "android:name": "com.google.android.apps.healthdata" },
        });
    }

    manifest.queries[0] = queries;
};

const isHealthConnectRationaleFilter = (intentFilter) =>
    intentFilter.action?.some(
        (action) =>
            action.$?.["android:name"] ===
            "androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE"
    );

const ensureHealthConnectRationaleActivity = (manifest) => {
    const application = manifest.application?.[0];
    const mainActivity = application?.activity?.find(
        (activity) => activity.$?.["android:name"] === ".MainActivity"
    );

    if (!mainActivity) {
        return;
    }

    mainActivity["intent-filter"] = (
        mainActivity["intent-filter"] ?? []
    ).filter((intentFilter) => !isHealthConnectRationaleFilter(intentFilter));

    mainActivity["intent-filter"].push({
        action: [
            {
                $: {
                    "android:name":
                        "androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE",
                },
            },
        ],
        category: [
            {
                $: {
                    "android:name": "android.intent.category.DEFAULT",
                },
            },
        ],
    });
};

const isHealthConnectPermissionUsageAlias = (alias) =>
    alias.$?.["android:name"] === "ViewPermissionUsageActivity";

const ensureHealthConnectPermissionUsageAlias = (manifest) => {
    const application = manifest.application?.[0];

    if (!application) {
        return;
    }

    application["activity-alias"] = (application["activity-alias"] ?? []).filter(
        (alias) => !isHealthConnectPermissionUsageAlias(alias)
    );

    application["activity-alias"].push({
        $: {
            "android:name": "ViewPermissionUsageActivity",
            "android:exported": "true",
            "android:targetActivity": ".MainActivity",
            "android:permission": "android.permission.START_VIEW_PERMISSION_USAGE",
        },
        "intent-filter": [
            {
                action: [
                    {
                        $: {
                            "android:name":
                                "android.intent.action.VIEW_PERMISSION_USAGE",
                        },
                    },
                ],
                category: [
                    {
                        $: {
                            "android:name":
                                "android.intent.category.HEALTH_PERMISSIONS",
                        },
                    },
                ],
            },
        ],
    });
};

const withHealthConnectManifest = (config) =>
    withAndroidManifest(config, (config) => {
        const manifest = config.modResults.manifest;

        ensureUsesPermission(manifest, "android.permission.ACTIVITY_RECOGNITION");
        ensureUsesPermission(manifest, "com.google.android.gms.permission.AD_ID");
        ensureUsesPermission(manifest, "android.permission.health.READ_STEPS");
        ensureUsesPermission(manifest, "android.health.permission.READ_STEPS");
        removeUsesPermission(manifest, "android.permission.RECORD_AUDIO");
        removeUsesPermission(manifest, "android.permission.READ_EXTERNAL_STORAGE");
        removeUsesPermission(manifest, "android.permission.WRITE_EXTERNAL_STORAGE");
        removeUsesPermission(manifest, "android.permission.SYSTEM_ALERT_WINDOW");
        removeUsesPermission(manifest, "android.permission.health.READ_DISTANCE");
        removeUsesPermission(manifest, "android.health.permission.READ_DISTANCE");
        removeUsesPermission(manifest, "android.permission.health.READ_ACTIVE_CALORIES_BURNED");
        removeUsesPermission(manifest, "android.health.permission.READ_ACTIVE_CALORIES_BURNED");
        removeUsesPermission(manifest, "android.permission.health.READ_TOTAL_CALORIES_BURNED");
        removeUsesPermission(manifest, "android.health.permission.READ_TOTAL_CALORIES_BURNED");
        ensureHealthConnectPackageQuery(manifest);
        ensureHealthConnectRationaleActivity(manifest);
        ensureHealthConnectPermissionUsageAlias(manifest);

        return config;
    });


const withHealthConnectPermissionDelegate = (config) =>
    withMainActivity(config, (config) => {
        if (config.modResults.language !== "kt") {
            return config;
        }

        let contents = config.modResults.contents;
        if (!contents.includes("dev.matinzd.healthconnect.permissions.HealthConnectPermissionDelegate")) {
            contents = contents.replace(
                "import expo.modules.ReactActivityDelegateWrapper\n",
                "import expo.modules.ReactActivityDelegateWrapper\nimport dev.matinzd.healthconnect.permissions.HealthConnectPermissionDelegate\n"
            );
        }

        if (!contents.includes("HealthConnectPermissionDelegate.setPermissionDelegate(this)")) {
            contents = contents.replace(
                "super.onCreate(null)",
                "super.onCreate(null)\n    HealthConnectPermissionDelegate.setPermissionDelegate(this)"
            );
        }

        config.modResults.contents = contents;
        return config;
    });

const withAndroidFontScaleClamp = (config) =>
    withMainActivity(config, (config) => {
        if (config.modResults.language !== "kt") {
            return config;
        }

        let contents = config.modResults.contents;
        if (!contents.includes("import android.content.Context")) {
            contents = contents.replace(
                "import android.os.Build\n",
                "import android.content.Context\nimport android.content.res.Configuration\nimport android.os.Build\n"
            );
        }

        if (!contents.includes("override fun attachBaseContext(newBase: Context)")) {
            contents = contents.replace(
                "class MainActivity : ReactActivity() {",
                `class MainActivity : ReactActivity() {
  override fun attachBaseContext(newBase: Context) {
    val configuration = Configuration(newBase.resources.configuration)
    configuration.fontScale = 1.0f
    super.attachBaseContext(newBase.createConfigurationContext(configuration))
  }
`
            );
        }

        config.modResults.contents = contents;
        return config;
    });
const readAdMobAppId = (name, required) => {
    const value = process.env[name]?.trim() ?? "";

    if (!value) {
        if (required) {
            throw new Error(
                `${name} must be set to a real AdMob app id for production builds.`
            );
        }

        console.warn(
            `[app.config] ${name} is not set; using Google Mobile Ads test app id for this non-production build.`
        );
        return null;
    }

    if (!APP_ID_PATTERN.test(value)) {
        throw new Error(`${name} must be a valid AdMob app id.`);
    }

    return value;
};

const resolveAdMobAppId = (name, platform, required) => {
    const appId = readAdMobAppId(name, required);

    if (appId) {
        return appId;
    }

    return TEST_ADMOB_APP_IDS[platform];
};

const androidAppId = resolveAdMobAppId(
    "EXPO_PUBLIC_ADMOB_ANDROID_APP_ID",
    "android",
    isProductionBuild && (!buildPlatform || buildPlatform === "android")
);

const iosAppId = resolveAdMobAppId(
    "EXPO_PUBLIC_ADMOB_IOS_APP_ID",
    "ios",
    isProductionBuild && (!buildPlatform || buildPlatform === "ios")
);

const googleIosUrlScheme = process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME?.trim();
const googleSignInPlugin = googleIosUrlScheme
    ? [
          "@react-native-google-signin/google-signin",
          { iosUrlScheme: googleIosUrlScheme },
      ]
    : "@react-native-google-signin/google-signin";

if (isProductionBuild) {
    const googleWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() ?? "";

    if (!googleWebClientId.endsWith(".apps.googleusercontent.com")) {
        throw new Error(
            "EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID must be set for production Google sign-in builds."
        );
    }

    const missingAdUnits = [
        "EXPO_PUBLIC_ADMOB_BANNER_AD_UNIT_ID",
        "EXPO_PUBLIC_ADMOB_INTERSTITIAL_AD_UNIT_ID",
        "EXPO_PUBLIC_ADMOB_REWARDED_AD_UNIT_ID",
        "EXPO_PUBLIC_ADMOB_NATIVE_AD_UNIT_ID",
    ].filter((name) => !AD_UNIT_PATTERN.test(process.env[name]?.trim() ?? ""));

    if (missingAdUnits.length > 0) {
        throw new Error(
            `Production AdMob ad unit ids are missing or invalid: ${missingAdUnits.join(", ")}`
        );
    }
}

module.exports = ({ config }) => {
    const plugins = (config.plugins ?? []).filter((plugin) => {
        const name = Array.isArray(plugin) ? plugin[0] : plugin;
        return name !== "react-native-google-mobile-ads" && name !== "react-native-health-connect";
    });

    const resolvedPlugins = [...plugins];

    if (androidAppId || iosAppId) {
        resolvedPlugins.push([
            "react-native-google-mobile-ads",
            {
                ...(androidAppId ? { androidAppId } : {}),
                ...(iosAppId ? { iosAppId } : {}),
            },
        ]);
    }

    resolvedPlugins.push(googleSignInPlugin);
    resolvedPlugins.push("@react-native-firebase/app");

    return withHealthConnectManifest(withAndroidFontScaleClamp(withHealthConnectPermissionDelegate(withAndroidGradleMemory({
        ...config,
        plugins: resolvedPlugins,
    }))));
};
