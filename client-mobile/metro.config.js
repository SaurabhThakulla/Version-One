// Learn more: https://docs.expo.dev/guides/customizing-metro
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// Native-only packages that cannot be bundled for web. These are only used for
// local web previews (screenshots, layout checks) — native builds are untouched
// because the swap is gated on platform === "web".
const webShims = {
    "react-native-google-mobile-ads": "./web-shims/google-mobile-ads.js",
    "react-native-purchases": "./web-shims/purchases.js",
    "react-native-purchases-ui": "./web-shims/purchases-ui.js",
    "react-native-health-connect": "./web-shims/health-connect.js",
    "@react-native-firebase/analytics": "./web-shims/firebase-analytics.js",
    "@react-native-google-signin/google-signin": "./web-shims/google-signin.js",
};

const defaultResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
    const shim = platform === "web" ? webShims[moduleName] : undefined;

    if (shim) {
        return {
            type: "sourceFile",
            filePath: path.resolve(__dirname, shim),
        };
    }

    return defaultResolveRequest
        ? defaultResolveRequest(context, moduleName, platform)
        : context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
