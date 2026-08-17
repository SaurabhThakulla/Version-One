import Constants, { ExecutionEnvironment } from "expo-constants";
import Purchases, {
    LOG_LEVEL,
    PURCHASES_ERROR_CODE,
    type CustomerInfo,
    type CustomerInfoUpdateListener,
    type MakePurchaseResult,
    type PurchasesError,
    type PurchasesOffering,
    type PurchasesOfferings,
    type PurchasesPackage,
} from "react-native-purchases";
import RevenueCatUI, { PAYWALL_RESULT } from "react-native-purchases-ui";

import {
    getRevenueCatApiKey,
    getRevenueCatConfigurationIssue,
    isRevenueCatNativePlatform,
    REVENUECAT_ENTITLEMENT_DISPLAY_NAMES,
    REVENUECAT_ENTITLEMENT_IDENTIFIERS,
    REVENUECAT_ENTITLEMENT_IDENTIFIER,
    REVENUECAT_LAUNCH_PACKAGE_IDENTIFIERS,
    REVENUECAT_OFFERING_IDENTIFIER,
    REVENUECAT_PACKAGE_IDENTIFIERS,
    type RevenueCatPeriod,
    type RevenueCatPlan,
    type RevenueCatTier,
} from "../config/revenueCat";

export { PAYWALL_RESULT };
export type {
    CustomerInfo,
    PurchasesOffering,
    PurchasesOfferings,
    RevenueCatPeriod,
    RevenueCatPlan,
    RevenueCatTier,
};

export type RevenueCatErrorKind =
    | "busy"
    | "cancelled"
    | "configuration"
    | "network"
    | "payment_pending"
    | "product_unavailable"
    | "store"
    | "unsupported"
    | "unknown";

export class RevenueCatOperationError extends Error {
    readonly kind: RevenueCatErrorKind;
    readonly code?: string;
    readonly originalError?: unknown;

    constructor(
        message: string,
        kind: RevenueCatErrorKind = "unknown",
        options: { code?: string; originalError?: unknown } = {}
    ) {
        super(message);
        this.name = "RevenueCatOperationError";
        this.kind = kind;
        this.code = options.code;
        this.originalError = options.originalError;
    }
}

function getErrorCode(error: unknown): string | undefined {
    if (!error || typeof error !== "object" || !("code" in error)) {
        return undefined;
    }

    const code = (error as Partial<PurchasesError>).code;
    return typeof code === "string" ? code : undefined;
}

function getErrorMessage(error: unknown): string | undefined {
    if (!error || typeof error !== "object" || !("message" in error)) {
        return undefined;
    }

    const message = (error as { message?: unknown }).message;
    return typeof message === "string" && message.trim() ? message.trim() : undefined;
}

export function normalizeRevenueCatError(
    error: unknown,
    fallbackMessage = "The subscription service is unavailable. Please try again."
): RevenueCatOperationError {
    if (error instanceof RevenueCatOperationError) {
        return error;
    }

    const code = getErrorCode(error);

    switch (code) {
        case PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR:
            return new RevenueCatOperationError("Purchase cancelled.", "cancelled", {
                code,
                originalError: error,
            });
        case PURCHASES_ERROR_CODE.NETWORK_ERROR:
        case PURCHASES_ERROR_CODE.OFFLINE_CONNECTION_ERROR:
        case PURCHASES_ERROR_CODE.PRODUCT_REQUEST_TIMED_OUT_ERROR:
            return new RevenueCatOperationError(
                "Could not reach the subscription service. Check your connection and try again.",
                "network",
                { code, originalError: error }
            );
        case PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR:
            return new RevenueCatOperationError(
                "This purchase is pending approval. Access will update after the store confirms it.",
                "payment_pending",
                { code, originalError: error }
            );
        case PURCHASES_ERROR_CODE.OPERATION_ALREADY_IN_PROGRESS_ERROR:
            return new RevenueCatOperationError(
                'Another subscription operation is already in progress.',
                'busy',
                { code, originalError: error }
            );
        case PURCHASES_ERROR_CODE.PRODUCT_NOT_AVAILABLE_FOR_PURCHASE_ERROR:
            return new RevenueCatOperationError(
                "This subscription plan is not available for purchase right now.",
                "product_unavailable",
                { code, originalError: error }
            );
        case PURCHASES_ERROR_CODE.CONFIGURATION_ERROR:
        case PURCHASES_ERROR_CODE.INVALID_CREDENTIALS_ERROR:
        case PURCHASES_ERROR_CODE.INVALID_APPLE_SUBSCRIPTION_KEY_ERROR:
            return new RevenueCatOperationError(
                "Subscriptions are not configured correctly for this app build.",
                "configuration",
                { code, originalError: error }
            );
        case PURCHASES_ERROR_CODE.PURCHASE_NOT_ALLOWED_ERROR:
        case PURCHASES_ERROR_CODE.STORE_PROBLEM_ERROR:
        case PURCHASES_ERROR_CODE.INSUFFICIENT_PERMISSIONS_ERROR:
            return new RevenueCatOperationError(
                "The app store could not complete this request. Check your store account and try again.",
                "store",
                { code, originalError: error }
            );
        case PURCHASES_ERROR_CODE.TEST_STORE_SIMULATED_PURCHASE_ERROR:
            return new RevenueCatOperationError(
                getErrorMessage(error) ??
                    'The RevenueCat Test Store simulated a purchase failure.',
                'store',
                { code, originalError: error }
            );
        case PURCHASES_ERROR_CODE.UNSUPPORTED_ERROR:
            return new RevenueCatOperationError(
                "Subscriptions are not supported on this device or build.",
                "unsupported",
                { code, originalError: error }
            );
        default:
            return new RevenueCatOperationError(
                getErrorMessage(error) ?? fallbackMessage,
                "unknown",
                { code, originalError: error }
            );
    }
}

let configurationPromise: Promise<void> | null = null;
let nativeOperationQueue: Promise<unknown> = Promise.resolve();
let interactiveOperationToken: symbol | null = null;

function beginRevenueCatInteractiveOperation(message: string) {
    if (interactiveOperationToken) {
        throw new RevenueCatOperationError(message, "busy");
    }

    const token = Symbol("RevenueCat interactive operation");
    interactiveOperationToken = token;
    return token;
}

function endRevenueCatInteractiveOperation(token: symbol) {
    if (interactiveOperationToken === token) {
        interactiveOperationToken = null;
    }
}

function enqueueRevenueCatOperation<T>(operation: () => Promise<T>): Promise<T> {
    // Keep identity changes behind an open native billing screen. RevenueCat's
    // imperative Paywall and Customer Center APIs do not expose a dismiss API;
    // pinning the SDK identity prevents a screen opened for user A from ever
    // charging or restoring against user B. JS state is cleared immediately,
    // and stale results are rejected by the hook's identity revision guard.
    const queuedOperation = nativeOperationQueue
        .catch(() => undefined)
        .then(operation);
    nativeOperationQueue = queuedOperation;
    return queuedOperation;
}

async function assertRevenueCatAppUserID(
    expectedAppUserID?: string
): Promise<void> {
    if (!expectedAppUserID) {
        return;
    }

    const currentAppUserID = await Purchases.getAppUserID();
    if (currentAppUserID !== expectedAppUserID) {
        throw new RevenueCatOperationError(
            'Your subscription account is still switching. Please wait a moment and try again.',
            'busy'
        );
    }
}

type RevenueCatOperationValidator = () => boolean;

function assertRevenueCatOperationIsCurrent(
    operationIsCurrent?: RevenueCatOperationValidator
) {
    if (operationIsCurrent && !operationIsCurrent()) {
        throw new RevenueCatOperationError(
            "The signed-in account changed before this subscription operation started.",
            "busy"
        );
    }
}

async function prepareRevenueCatOperation(
    expectedAppUserID?: string,
    operationIsCurrent?: RevenueCatOperationValidator
) {
    assertRevenueCatOperationIsCurrent(operationIsCurrent);
    await ensureRevenueCatConfigured(expectedAppUserID);
    await assertRevenueCatAppUserID(expectedAppUserID);
    assertRevenueCatOperationIsCurrent(operationIsCurrent);
}

export const isRevenueCatCustomerCenterSupported =
    isRevenueCatNativePlatform &&
    Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

export async function ensureRevenueCatConfigured(
    initialAppUserID?: string | null
): Promise<void> {
    if (!isRevenueCatNativePlatform) {
        return;
    }

    if (configurationPromise) {
        return configurationPromise;
    }

    configurationPromise = (async () => {
        const issue = getRevenueCatConfigurationIssue();
        const apiKey = getRevenueCatApiKey();

        if (issue || !apiKey) {
            throw new RevenueCatOperationError(
                issue ?? "RevenueCat is not configured for this build.",
                isRevenueCatNativePlatform ? "configuration" : "unsupported"
            );
        }

        const alreadyConfigured = await Purchases.isConfigured().catch(() => false);
        if (!alreadyConfigured) {
            try {
                Purchases.configure({
                    apiKey,
                    appUserID: initialAppUserID?.trim() || undefined,
                });
            } catch (error) {
                throw normalizeRevenueCatError(
                    error,
                    "Could not initialize the subscription service."
                );
            }
        }

        if (__DEV__) {
            await Purchases.setLogLevel(LOG_LEVEL.DEBUG).catch(() => undefined);
        }
    })().catch((error) => {
        configurationPromise = null;
        throw normalizeRevenueCatError(error, "Could not initialize subscriptions.");
    });

    return configurationPromise;
}

async function performRevenueCatUserSync(
    appUserID: string | null
): Promise<CustomerInfo> {
    const normalizedUserID = appUserID?.trim() || null;
    await ensureRevenueCatConfigured(normalizedUserID);

    if (normalizedUserID) {
        const currentAppUserID = await Purchases.getAppUserID();
        if (currentAppUserID !== normalizedUserID) {
            const customerInfo = (await Purchases.logIn(normalizedUserID)).customerInfo;
            await assertRevenueCatAppUserID(normalizedUserID);
            return customerInfo;
        }

        return Purchases.getCustomerInfo();
    }

    const isAnonymous = await Purchases.isAnonymous();
    if (isAnonymous) {
        return Purchases.getCustomerInfo();
    }

    try {
        return await Purchases.logOut();
    } catch (error) {
        if (getErrorCode(error) === PURCHASES_ERROR_CODE.LOG_OUT_ANONYMOUS_USER_ERROR) {
            return Purchases.getCustomerInfo();
        }

        throw error;
    }
}

export function synchronizeRevenueCatUser(
    appUserID: string | null
): Promise<CustomerInfo> {
    return enqueueRevenueCatOperation(() => performRevenueCatUserSync(appUserID))
        .catch((error) => {
            throw normalizeRevenueCatError(error, "Could not update the subscription account.");
        });
}

export function subscribeToRevenueCatCustomerInfo(
    listener: CustomerInfoUpdateListener
): () => void {
    Purchases.addCustomerInfoUpdateListener(listener);
    return () => {
        Purchases.removeCustomerInfoUpdateListener(listener);
    };
}

export async function setRevenueCatCustomerAttributes(
    {
        email,
        displayName,
    }: {
        email?: string | null;
        displayName?: string | null;
    },
    expectedAppUserID?: string
): Promise<PurchasesOfferings> {
    try {
        return await enqueueRevenueCatOperation(async () => {
            await prepareRevenueCatOperation(expectedAppUserID);
            await Promise.all([
                Purchases.setEmail(email?.trim() || null),
                Purchases.setDisplayName(displayName?.trim() || null),
            ]);
            return Purchases.syncAttributesAndOfferingsIfNeeded();
        });
    } catch (error) {
        throw normalizeRevenueCatError(
            error,
            'Could not update subscription customer details.'
        );
    }
}

export async function getRevenueCatCustomerInfo(
    expectedAppUserID?: string
): Promise<CustomerInfo> {
    try {
        return await enqueueRevenueCatOperation(async () => {
            await prepareRevenueCatOperation(expectedAppUserID);
            return Purchases.getCustomerInfo();
        });
    } catch (error) {
        throw normalizeRevenueCatError(error, "Could not load subscription details.");
    }
}

export async function getRevenueCatOfferings(
    expectedAppUserID?: string
): Promise<PurchasesOfferings> {
    try {
        return await enqueueRevenueCatOperation(async () => {
            await prepareRevenueCatOperation(expectedAppUserID);
            return Purchases.getOfferings();
        });
    } catch (error) {
        throw normalizeRevenueCatError(error, "Could not load subscription plans.");
    }
}

export function getPreferredRevenueCatOffering(
    offerings: PurchasesOfferings | null
): PurchasesOffering | null {
    if (!offerings) {
        return null;
    }

    return offerings.current ?? offerings.all[REVENUECAT_OFFERING_IDENTIFIER] ?? null;
}

export function assertRevenueCatLaunchOffering(
    offering: PurchasesOffering
): void {
    const available = new Set(
        offering.availablePackages.map((pkg) => pkg.identifier)
    );
    const missing = REVENUECAT_LAUNCH_PACKAGE_IDENTIFIERS.filter(
        (identifier) => !available.has(identifier)
    );
    // Any package outside the monthly/yearly launch set — including a retired
    // weekly product left published in the dashboard — fails closed here.
    const allowed = new Set<string>(REVENUECAT_LAUNCH_PACKAGE_IDENTIFIERS);
    const unexpected = [...available].filter(
        (identifier) => !allowed.has(identifier)
    );

    if (missing.length || unexpected.length) {
        const details = [
            missing.length ? `missing ${missing.join(", ")}` : "",
            unexpected.length ? `unexpected ${unexpected.join(", ")}` : "",
        ]
            .filter(Boolean)
            .join("; ");
        throw new RevenueCatOperationError(
            `The ${offering.identifier} RevenueCat offering is not the four-package launch offering: ${details}.`,
            "configuration"
        );
    }
}

export function getRevenueCatPackageForPlan(
    offering: PurchasesOffering,
    tier: RevenueCatTier,
    period: RevenueCatPeriod
): PurchasesPackage {
    const packageIdentifier = REVENUECAT_PACKAGE_IDENTIFIERS[tier][period];
    const matchingPackage = offering.availablePackages.find(
        (candidate) => candidate.identifier === packageIdentifier
    );

    if (!matchingPackage) {
        throw new RevenueCatOperationError(
            `The ${tier} ${period} package (${packageIdentifier}) is missing from the ${offering.identifier} RevenueCat offering.`,
            "configuration"
        );
    }

    return matchingPackage;
}

export type RevenueCatPurchaseResult = MakePurchaseResult & {
    purchasedPackage: PurchasesPackage;
    plan: RevenueCatPlan;
    requestedTierIsActive: boolean;
    tierChangePending: boolean;
};

export async function purchaseRevenueCatPlan(
    tier: RevenueCatTier,
    period: RevenueCatPeriod,
    offering?: PurchasesOffering | null,
    expectedAppUserID?: string,
    operationIsCurrent?: RevenueCatOperationValidator
): Promise<RevenueCatPurchaseResult> {
    const interactiveToken = beginRevenueCatInteractiveOperation(
        "Another subscription operation is already in progress."
    );

    try {
        return await enqueueRevenueCatOperation(async () => {
            await prepareRevenueCatOperation(
                expectedAppUserID,
                operationIsCurrent
            );
            const selectedOffering = offering ?? getPreferredRevenueCatOffering(
                await Purchases.getOfferings()
            );

            if (!selectedOffering) {
                throw new RevenueCatOperationError(
                    "No RevenueCat offering is available. Publish the default offering before testing purchases.",
                    "configuration"
                );
            }

            const purchasedPackage = getRevenueCatPackageForPlan(
                selectedOffering,
                tier,
                period
            );
            const hadPremiumBeforePurchase =
                tier === "starter" &&
                hasActiveRevenueCatPremiumEntitlement(
                    await Purchases.getCustomerInfo()
                );
            assertRevenueCatOperationIsCurrent(operationIsCurrent);
            const result = await Purchases.purchasePackage(purchasedPackage);

            const requestedTierIsActive = hasActiveRevenueCatTierEntitlement(
                result.customerInfo,
                tier
            );
            // Store-managed Premium -> Starter downgrades can be deferred until
            // renewal. In that case the purchase succeeds while Premium remains
            // the active entitlement, so report a pending change instead of a
            // false configuration error. A first-time misattached Starter product
            // still fails closed because there was no active Premium beforehand.
            const tierChangePending =
                !requestedTierIsActive &&
                tier === "starter" &&
                hadPremiumBeforePurchase &&
                hasActiveRevenueCatPremiumEntitlement(result.customerInfo);

            if (!requestedTierIsActive && !tierChangePending) {
                throw new RevenueCatOperationError(
                    `The store completed the purchase, but the ${REVENUECAT_ENTITLEMENT_DISPLAY_NAMES[tier]} entitlement is not active. Check that this product is attached to the correct entitlement in RevenueCat.`,
                    "configuration"
                );
            }

            return {
                ...result,
                purchasedPackage,
                plan: { tier, period },
                requestedTierIsActive,
                tierChangePending,
            };
        });
    } catch (error) {
        throw normalizeRevenueCatError(
            error,
            `Could not purchase the ${tier} ${period} plan.`
        );
    } finally {
        endRevenueCatInteractiveOperation(interactiveToken);
    }
}

export const purchaseMonthlyRevenueCatPlan = (
    tier: RevenueCatTier,
    offering?: PurchasesOffering | null,
    expectedAppUserID?: string,
    operationIsCurrent?: RevenueCatOperationValidator
) =>
    purchaseRevenueCatPlan(
        tier,
        "monthly",
        offering,
        expectedAppUserID,
        operationIsCurrent
    );

export const purchaseYearlyRevenueCatPlan = (
    tier: RevenueCatTier,
    offering?: PurchasesOffering | null,
    expectedAppUserID?: string,
    operationIsCurrent?: RevenueCatOperationValidator
) =>
    purchaseRevenueCatPlan(
        tier,
        "yearly",
        offering,
        expectedAppUserID,
        operationIsCurrent
    );

export async function restoreRevenueCatPurchases(
    expectedAppUserID?: string,
    operationIsCurrent?: RevenueCatOperationValidator
): Promise<CustomerInfo> {
    const interactiveToken = beginRevenueCatInteractiveOperation(
        "Another subscription operation is already in progress."
    );

    try {
        return await enqueueRevenueCatOperation(async () => {
            await prepareRevenueCatOperation(
                expectedAppUserID,
                operationIsCurrent
            );
            return Purchases.restorePurchases();
        });
    } catch (error) {
        throw normalizeRevenueCatError(error, "Could not restore purchases.");
    } finally {
        endRevenueCatInteractiveOperation(interactiveToken);
    }
}

type PresentPaywallOptions = {
    offering?: PurchasesOffering | null;
    displayCloseButton?: boolean;
    onlyIfNeeded?: boolean;
    expectedAppUserID?: string;
    operationIsCurrent?: RevenueCatOperationValidator;
};

export async function presentRevenueCatPaywall({
    offering,
    displayCloseButton = true,
    onlyIfNeeded = false,
    expectedAppUserID,
    operationIsCurrent,
}: PresentPaywallOptions = {}): Promise<PAYWALL_RESULT> {
    const interactiveToken = beginRevenueCatInteractiveOperation(
        "Another subscription screen or purchase is already open."
    );

    try {
        return await enqueueRevenueCatOperation(async () => {
            await prepareRevenueCatOperation(
                expectedAppUserID,
                operationIsCurrent
            );
            const selectedOffering = offering ?? getPreferredRevenueCatOffering(
                await Purchases.getOfferings()
            );

            if (!selectedOffering) {
                throw new RevenueCatOperationError(
                    "No RevenueCat offering is available. Publish the default offering and attach a paywall.",
                    "configuration"
                );
            }

            assertRevenueCatLaunchOffering(selectedOffering);
            assertRevenueCatOperationIsCurrent(operationIsCurrent);
            const result = onlyIfNeeded
                ? await RevenueCatUI.presentPaywallIfNeeded({
                      requiredEntitlementIdentifier:
                          REVENUECAT_ENTITLEMENT_IDENTIFIER,
                      offering: selectedOffering,
                      displayCloseButton,
                  })
                : await RevenueCatUI.presentPaywall({
                      offering: selectedOffering,
                      displayCloseButton,
                  });

            if (result === PAYWALL_RESULT.ERROR) {
                throw new RevenueCatOperationError(
                    "The subscription screen could not complete the request. Please try again.",
                    "store"
                );
            }

            return result;
        });
    } catch (error) {
        throw normalizeRevenueCatError(error, "Could not open the subscription screen.");
    } finally {
        endRevenueCatInteractiveOperation(interactiveToken);
    }
}

export const presentRevenueCatPaywallIfNeeded = (
    options: Omit<PresentPaywallOptions, "onlyIfNeeded"> = {}
) => presentRevenueCatPaywall({ ...options, onlyIfNeeded: true });

export async function presentRevenueCatCustomerCenter(
    expectedAppUserID?: string,
    operationIsCurrent?: RevenueCatOperationValidator
): Promise<void> {
    if (!isRevenueCatCustomerCenterSupported) {
        throw new RevenueCatOperationError(
            "Customer Center requires an iOS or Android development or production build.",
            "unsupported"
        );
    }

    const interactiveToken = beginRevenueCatInteractiveOperation(
        "Another subscription screen or purchase is already open."
    );

    try {
        await enqueueRevenueCatOperation(async () => {
            await prepareRevenueCatOperation(
                expectedAppUserID,
                operationIsCurrent
            );
            await RevenueCatUI.presentCustomerCenter();
        });
    } catch (error) {
        throw normalizeRevenueCatError(error, "Could not open Customer Center.");
    } finally {
        endRevenueCatInteractiveOperation(interactiveToken);
    }
}

export function hasActiveRevenueCatEntitlement(
    customerInfo: CustomerInfo | null | undefined
) {
    return hasActiveRevenueCatPremiumEntitlement(customerInfo);
}

export function hasActiveRevenueCatTierEntitlement(
    customerInfo: CustomerInfo | null | undefined,
    tier: RevenueCatTier
) {
    return Boolean(
        customerInfo?.entitlements.active[
            REVENUECAT_ENTITLEMENT_IDENTIFIERS[tier]
        ]?.isActive
    );
}

export function hasActiveRevenueCatStarterEntitlement(
    customerInfo: CustomerInfo | null | undefined
) {
    return hasActiveRevenueCatTierEntitlement(customerInfo, "starter");
}

export function hasActiveRevenueCatPremiumEntitlement(
    customerInfo: CustomerInfo | null | undefined
) {
    return hasActiveRevenueCatTierEntitlement(customerInfo, "premium");
}

export function hasRevenueCatStarterAccess(
    customerInfo: CustomerInfo | null | undefined
) {
    return (
        hasActiveRevenueCatStarterEntitlement(customerInfo) ||
        hasActiveRevenueCatPremiumEntitlement(customerInfo)
    );
}

export function hasActiveRevenueCatPaidEntitlement(
    customerInfo: CustomerInfo | null | undefined
) {
    return hasRevenueCatStarterAccess(customerInfo);
}

export function getActiveRevenueCatTier(
    customerInfo: CustomerInfo | null | undefined
): RevenueCatTier | null {
    if (hasActiveRevenueCatPremiumEntitlement(customerInfo)) {
        return "premium";
    }
    if (hasActiveRevenueCatStarterEntitlement(customerInfo)) {
        return "starter";
    }
    return null;
}

export function hasRevenueCatPurchaseHistory(
    customerInfo: CustomerInfo | null | undefined
) {
    return Boolean(customerInfo?.allPurchasedProductIdentifiers.length);
}
