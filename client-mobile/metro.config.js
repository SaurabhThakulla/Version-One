// Learn more: https://docs.expo.dev/guides/customizing-metro
// Wraps Expo's default Metro config with Sentry's serializer so JS source maps
// are generated for readable stack traces. (Added by Sentry SDK setup.)
const { getSentryExpoConfig } = require("@sentry/react-native/metro");

const config = getSentryExpoConfig(__dirname);

module.exports = config;
