import { Platform } from "react-native";

const runtimeEnvironment =
    process.env.EXPO_PUBLIC_APP_ENV?.trim().toLowerCase() ?? "";
const testApiKey =
    process.env.EXPO_PUBLIC_REVENUECAT_TEST_API_KEY?.trim() ?? "";
const iosApiKey =
    process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY?.trim() ?? "";
const androidApiKey =
    process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY?.trim() ?? "";

export const REVENUECAT_ENTITLEMENT_IDENTIFIERS = {
    starter:
        process.env.EXPO_PUBLIC_REVENUECAT_STARTER_ENTITLEMENT_ID?.trim() ||
        "aurax_fit_starter",
    premium:
        process.env.EXPO_PUBLIC_REVENUECAT_PREMIUM_ENTITLEMENT_ID?.trim() ||
        // Keep the original variable as a migration fallback for existing builds.
        process.env.EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID?.trim() ||
        "aurax_fit_pro",
} as const;

export const REVENUECAT_ENTITLEMENT_DISPLAY_NAMES = {
    starter: "Aurax Fit Starter Pack",
    premium: "Aurax Fit Premium",
} as const;

// Backwards-compatible aliases. Pro always means the Premium tier.
export const REVENUECAT_ENTITLEMENT_IDENTIFIER =
    REVENUECAT_ENTITLEMENT_IDENTIFIERS.premium;
export const REVENUECAT_ENTITLEMENT_DISPLAY_NAME =
    REVENUECAT_ENTITLEMENT_DISPLAY_NAMES.premium;

export const REVENUECAT_OFFERING_IDENTIFIER =
    process.env.EXPO_PUBLIC_REVENUECAT_OFFERING_ID?.trim() || "default";

export const REVENUECAT_PACKAGE_IDENTIFIERS = {
    starter: {
        monthly: "starter_monthly",
        yearly: "starter_yearly",
    },
    premium: {
        monthly: "premium_monthly",
        yearly: "premium_yearly",
    },
} as const;

export const REVENUECAT_LAUNCH_PERIODS = ["monthly", "yearly"] as const;
export type RevenueCatLaunchPeriod =
    (typeof REVENUECAT_LAUNCH_PERIODS)[number];

export const REVENUECAT_LAUNCH_PACKAGE_IDENTIFIERS = [
    REVENUECAT_PACKAGE_IDENTIFIERS.starter.monthly,
    REVENUECAT_PACKAGE_IDENTIFIERS.starter.yearly,
    REVENUECAT_PACKAGE_IDENTIFIERS.premium.monthly,
    REVENUECAT_PACKAGE_IDENTIFIERS.premium.yearly,
] as const;

// Test Store product IDs intentionally match these package IDs. Runtime
// selection still uses PurchasesPackage.identifier so store-specific product
// identifiers can change without changing the purchase API.
export const REVENUECAT_PRODUCT_IDENTIFIERS =
    REVENUECAT_PACKAGE_IDENTIFIERS;

export type RevenueCatTier = keyof typeof REVENUECAT_PACKAGE_IDENTIFIERS;
export type RevenueCatPeriod =
    keyof (typeof REVENUECAT_PACKAGE_IDENTIFIERS)[RevenueCatTier];
export type RevenueCatPlan = {
    tier: RevenueCatTier;
    period: RevenueCatPeriod;
};

// A release binary fails closed unless it is an explicitly configured preview
// build. Production EAS profiles separately reject preview/development envs.
export const isRevenueCatProduction =
    runtimeEnvironment === "production" ||
    (!__DEV__ && runtimeEnvironment !== "preview");

// Android sells memberships through Paddle web checkout instead (see
// usePaddleMembershipCheckout): RevenueCat on Android requires Google Play
// Billing, which is unavailable to merchants without a supported Play
// Console country.
export const isRevenueCatNativePlatform = Platform.OS === "ios";

function isPlaceholder(value: string) {
    return /replace[_-]?me|your[_-]|placeholder|x{4,}/i.test(value);
}

export function getRevenueCatApiKey(): string | null {
    if (!isRevenueCatNativePlatform) {
        return null;
    }

    if (!isRevenueCatProduction) {
        return testApiKey.startsWith("test_") && !isPlaceholder(testApiKey)
            ? testApiKey
            : null;
    }

    const key = Platform.OS === "ios" ? iosApiKey : androidApiKey;
    const expectedPrefix = Platform.OS === "ios" ? "appl_" : "goog_";

    if (!key.startsWith(expectedPrefix) || isPlaceholder(key)) {
        return null;
    }

    return key;
}

export function getRevenueCatConfigurationIssue(): string | null {
    if (!isRevenueCatNativePlatform) {
        return "RevenueCat subscriptions are available only on iOS.";
    }

    if (
        REVENUECAT_ENTITLEMENT_IDENTIFIERS.starter ===
        REVENUECAT_ENTITLEMENT_IDENTIFIERS.premium
    ) {
        return "RevenueCat Starter and Premium entitlement identifiers must be different.";
    }

    if (getRevenueCatApiKey()) {
        return null;
    }

    if (!isRevenueCatProduction) {
        return "RevenueCat Test Store is not configured. Set EXPO_PUBLIC_REVENUECAT_TEST_API_KEY to a test_ public SDK key.";
    }

    const variable = Platform.OS === "ios"
        ? "EXPO_PUBLIC_REVENUECAT_IOS_API_KEY"
        : "EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY";

    return `RevenueCat is not configured for this production build. Set ${variable} to a production public SDK key.`;
}
