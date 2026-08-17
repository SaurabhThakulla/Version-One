// Web stub for @react-native-firebase/analytics.
// analytics.ts returns null for Platform.OS === "web" before ever calling this;
// the no-op instance keeps a stray call from throwing mid-navigation.
const noopAnalytics = {
    logEvent: () => Promise.resolve(),
    logScreenView: () => Promise.resolve(),
    setUserId: () => Promise.resolve(),
    setUserProperties: () => Promise.resolve(),
    setUserProperty: () => Promise.resolve(),
    setAnalyticsCollectionEnabled: () => Promise.resolve(),
};

function analytics() {
    return noopAnalytics;
}

module.exports = {
    __esModule: true,
    default: analytics,
    firebase: { analytics },
};
