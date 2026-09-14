// Web stub for react-native-purchases.
//
// RevenueCat has no web SDK behind this package name, and every caller gates on
// isRevenueCatNativePlatform() before touching it. Methods resolve to inert
// values so a stray call degrades to "no entitlements" instead of throwing.
const LOG_LEVEL = {
    VERBOSE: "VERBOSE",
    DEBUG: "DEBUG",
    INFO: "INFO",
    WARN: "WARN",
    ERROR: "ERROR",
};

const PURCHASES_ERROR_CODE = {
    UNKNOWN_ERROR: "0",
    PURCHASE_CANCELLED_ERROR: "1",
    STORE_PROBLEM_ERROR: "2",
    PURCHASE_NOT_ALLOWED_ERROR: "3",
    PURCHASE_INVALID_ERROR: "4",
    PRODUCT_NOT_AVAILABLE_FOR_PURCHASE_ERROR: "5",
    PRODUCT_ALREADY_PURCHASED_ERROR: "6",
    RECEIPT_ALREADY_IN_USE_ERROR: "7",
    INVALID_RECEIPT_ERROR: "8",
    MISSING_RECEIPT_FILE_ERROR: "9",
    NETWORK_ERROR: "10",
    INVALID_CREDENTIALS_ERROR: "11",
    UNEXPECTED_BACKEND_RESPONSE_ERROR: "12",
    INVALID_APP_USER_ID_ERROR: "14",
    OPERATION_ALREADY_IN_PROGRESS_ERROR: "15",
    UNKNOWN_BACKEND_ERROR: "16",
    INVALID_APPLE_SUBSCRIPTION_KEY_ERROR: "17",
    INELIGIBLE_ERROR: "18",
    INSUFFICIENT_PERMISSIONS_ERROR: "19",
    PAYMENT_PENDING_ERROR: "20",
    INVALID_SUBSCRIBER_ATTRIBUTES_ERROR: "21",
    LOG_OUT_ANONYMOUS_USER_ERROR: "22",
    CONFIGURATION_ERROR: "23",
    UNSUPPORTED_ERROR: "24",
    EMPTY_SUBSCRIBER_ATTRIBUTES_ERROR: "25",
    PRODUCT_DISCOUNT_MISSING_IDENTIFIER_ERROR: "26",
    PRODUCT_DISCOUNT_MISSING_SUBSCRIPTION_GROUP_IDENTIFIER_ERROR: "28",
    CUSTOMER_INFO_ERROR: "29",
    SYSTEM_INFO_ERROR: "30",
    BEGIN_REFUND_REQUEST_ERROR: "31",
    PRODUCT_REQUEST_TIMED_OUT_ERROR: "32",
    API_ENDPOINT_BLOCKED: "33",
    INVALID_PROMOTIONAL_OFFER_ERROR: "34",
    OFFLINE_CONNECTION_ERROR: "35",
    TEST_STORE_SIMULATED_PURCHASE_ERROR: "36",
};

const emptyCustomerInfo = {
    entitlements: { active: {}, all: {} },
    activeSubscriptions: [],
    allPurchasedProductIdentifiers: [],
    nonSubscriptionTransactions: [],
    managementURL: null,
    originalAppUserId: "web-stub",
    requestDate: new Date().toISOString(),
};

const Purchases = {
    addCustomerInfoUpdateListener() {
        return function removeListener() {};
    },
    removeCustomerInfoUpdateListener() {},
    configure() {},
    isConfigured() {
        return Promise.resolve(false);
    },
    isAnonymous() {
        return Promise.resolve(true);
    },
    getAppUserID() {
        return Promise.resolve("web-stub");
    },
    getCustomerInfo() {
        return Promise.resolve(emptyCustomerInfo);
    },
    getOfferings() {
        return Promise.resolve({ current: null, all: {} });
    },
    logIn() {
        return Promise.resolve({ customerInfo: emptyCustomerInfo, created: false });
    },
    logOut() {
        return Promise.resolve(emptyCustomerInfo);
    },
    purchasePackage() {
        return Promise.reject(new Error("Purchases are unavailable on web."));
    },
    restorePurchases() {
        return Promise.resolve(emptyCustomerInfo);
    },
    setDisplayName() {},
    setEmail() {},
    setLogLevel() {},
    syncAttributesAndOfferingsIfNeeded() {
        return Promise.resolve();
    },
};

module.exports = {
    __esModule: true,
    default: Purchases,
    LOG_LEVEL,
    PURCHASES_ERROR_CODE,
};
