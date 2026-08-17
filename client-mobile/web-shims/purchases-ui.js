// Web stub for react-native-purchases-ui.
// The native paywall UI has no web equivalent; presenting it resolves to ERROR
// so callers take their existing failure branch instead of hanging.
const PAYWALL_RESULT = {
    NOT_PRESENTED: "NOT_PRESENTED",
    ERROR: "ERROR",
    CANCELLED: "CANCELLED",
    PURCHASED: "PURCHASED",
    RESTORED: "RESTORED",
};

const RevenueCatUI = {
    presentPaywall() {
        return Promise.resolve(PAYWALL_RESULT.ERROR);
    },
    presentPaywallIfNeeded() {
        return Promise.resolve(PAYWALL_RESULT.NOT_PRESENTED);
    },
    presentCustomerCenter() {
        return Promise.resolve();
    },
    Paywall() {
        return null;
    },
    PaywallFooterContainerView() {
        return null;
    },
};

module.exports = {
    __esModule: true,
    default: RevenueCatUI,
    PAYWALL_RESULT,
};
