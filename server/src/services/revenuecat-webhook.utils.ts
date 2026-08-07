import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export const DEFAULT_REVENUECAT_STARTER_ENTITLEMENT_ID = "aurax_fit_starter";
export const DEFAULT_REVENUECAT_PREMIUM_ENTITLEMENT_ID = "aurax_fit_pro";

export type RevenueCatPlanId = "monthly" | "yearly";
export type RevenueCatTier = "starter" | "premium";
export type RevenueCatBillingPeriod = "monthly" | "yearly";

export type RevenueCatEntitlementConfig = {
    tier: RevenueCatTier;
    entitlementId: string;
};

export type RevenueCatProductMapping = RevenueCatEntitlementConfig & {
    period: RevenueCatBillingPeriod;
    planId: RevenueCatPlanId;
    identifiers: Set<string>;
};

export const REVENUECAT_LIFECYCLE_EVENT_TYPES = new Set([
    "INITIAL_PURCHASE",
    "RENEWAL",
    "CANCELLATION",
    "UNCANCELLATION",
    "NON_RENEWING_PURCHASE",
    "SUBSCRIPTION_PAUSED",
    "EXPIRATION",
    "BILLING_ISSUE",
    "PRODUCT_CHANGE",
    "SUBSCRIPTION_EXTENDED",
    "REFUND_REVERSED",
]);

const optionalString = z.string().trim().min(1).max(1_500).nullish();
const optionalStringArray = z.array(z.string().trim().min(1).max(1_500)).max(100).nullish();

const revenueCatEventSchema = z
    .object({
        id: z.string().trim().min(1).max(1_500),
        type: z.string().trim().min(1).max(100),
        event_timestamp_ms: z.number().int().nonnegative(),
        app_id: optionalString,
        app_user_id: optionalString,
        original_app_user_id: optionalString,
        aliases: optionalStringArray,
        entitlement_id: optionalString,
        entitlement_ids: optionalStringArray,
        product_id: optionalString,
        new_product_id: optionalString,
        transaction_id: optionalString,
        original_transaction_id: optionalString,
        purchased_at_ms: z.number().int().nonnegative().nullish(),
        expiration_at_ms: z.number().int().nonnegative().nullish(),
        grace_period_expiration_at_ms: z.number().int().nonnegative().nullish(),
        environment: optionalString,
        store: optionalString,
        cancel_reason: optionalString,
        expiration_reason: optionalString,
        transferred_from: optionalStringArray,
        transferred_to: optionalStringArray,
    })
    .passthrough();

const revenueCatWebhookSchema = z
    .object({
        api_version: z.string().trim().min(1).max(20),
        event: revenueCatEventSchema,
    })
    .passthrough();

export type RevenueCatWebhookPayload = z.infer<typeof revenueCatWebhookSchema>;
export type RevenueCatWebhookEvent = RevenueCatWebhookPayload["event"];

export class RevenueCatWebhookError extends Error {
    constructor(
        message: string,
        readonly statusCode: number,
        readonly code:
            | "disabled"
            | "configuration"
            | "authentication"
            | "signature"
            | "payload"
            | "processing"
    ) {
        super(message);
    }
}

const revenueCatEnvironments = new Set(["SANDBOX", "PRODUCTION"]);

export const parseRevenueCatAllowedEnvironments = (
    value: string | undefined,
    isProduction: boolean
) => {
    const configured = (
        value === undefined
            ? isProduction
                ? ["PRODUCTION"]
                : ["SANDBOX"]
            : value.split(",")
    )
        .map((item) => item.trim().toUpperCase())
        .filter(Boolean);

    const invalid = configured.filter(
        (environment) => !revenueCatEnvironments.has(environment)
    );
    if (configured.length === 0 || invalid.length > 0) {
        throw new RevenueCatWebhookError(
            "REVENUECAT_ALLOWED_ENVIRONMENTS must contain only SANDBOX and/or PRODUCTION",
            503,
            "configuration"
        );
    }

    const allowed = new Set(configured);
    if (allowed.size !== 1) {
        throw new RevenueCatWebhookError(
            "REVENUECAT_ALLOWED_ENVIRONMENTS must select exactly one isolated environment",
            503,
            "configuration"
        );
    }
    if (
        isProduction &&
        !allowed.has("PRODUCTION")
    ) {
        throw new RevenueCatWebhookError(
            "Production servers must set REVENUECAT_ALLOWED_ENVIRONMENTS=PRODUCTION",
            503,
            "configuration"
        );
    }
    if (!isProduction && !allowed.has("SANDBOX")) {
        throw new RevenueCatWebhookError(
            "Non-production servers must set REVENUECAT_ALLOWED_ENVIRONMENTS=SANDBOX",
            503,
            "configuration"
        );
    }

    return allowed;
};

export const isRevenueCatEnvironmentAllowed = (
    environment: string | null | undefined,
    allowedEnvironments: ReadonlySet<string>
) =>
    typeof environment === "string" &&
    allowedEnvironments.has(environment.trim().toUpperCase());

const normalizedHeader = (value: string | string[] | undefined) =>
    Array.isArray(value) ? value[0] : value;

const secureEquals = (left: string, right: string) => {
    const leftHash = createHash("sha256").update(left, "utf8").digest();
    const rightHash = createHash("sha256").update(right, "utf8").digest();
    return timingSafeEqual(leftHash, rightHash);
};

export const verifyRevenueCatAuthorization = (
    provided: string | string[] | undefined,
    expected: string
) => {
    const value = normalizedHeader(provided)?.trim() ?? "";
    return value.length > 0 && secureEquals(value, expected.trim());
};

const parseSignatureHeader = (header: string) => {
    let timestamp: number | null = null;
    const signatures: string[] = [];

    for (const part of header.split(",")) {
        const [rawKey, ...rawValueParts] = part.trim().split("=");
        const value = rawValueParts.join("=").trim();

        if (rawKey === "t" && /^\d+$/.test(value)) {
            timestamp = Number(value);
        } else if (rawKey === "v1" && /^[a-f\d]{64}$/i.test(value)) {
            signatures.push(value.toLowerCase());
        }
    }

    return { timestamp, signatures };
};

export const verifyRevenueCatHmacSignature = (input: {
    rawBody: Buffer;
    signatureHeader: string | string[] | undefined;
    signingSecret: string;
    nowMs?: number;
    toleranceSeconds?: number;
}) => {
    const header = normalizedHeader(input.signatureHeader)?.trim();
    if (!header) return false;

    const { timestamp, signatures } = parseSignatureHeader(header);
    if (timestamp === null || signatures.length === 0) return false;

    const toleranceSeconds = input.toleranceSeconds ?? 300;
    const nowSeconds = Math.floor((input.nowMs ?? Date.now()) / 1_000);
    if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) return false;

    const expected = createHmac("sha256", input.signingSecret)
        .update(`${timestamp}.`, "utf8")
        .update(input.rawBody)
        .digest("hex");

    return signatures.some((signature) => secureEquals(signature, expected));
};

export const parseRevenueCatWebhookPayload = (rawBody: Buffer) => {
    let value: unknown;
    try {
        value = JSON.parse(rawBody.toString("utf8"));
    } catch {
        throw new RevenueCatWebhookError(
            "RevenueCat webhook body is not valid JSON",
            400,
            "payload"
        );
    }

    const parsed = revenueCatWebhookSchema.safeParse(value);
    if (!parsed.success) {
        throw new RevenueCatWebhookError(
            "RevenueCat webhook payload is invalid",
            400,
            "payload"
        );
    }

    return parsed.data;
};

const readCsv = (value: string | undefined, fallback: readonly string[]) => {
    const configured = value
        ?.split(",")
        .map((item) => item.trim())
        .filter(Boolean);
    return new Set(configured && configured.length > 0 ? configured : fallback);
};

const readEntitlementId = (value: string | undefined, fallback: string) =>
    value?.trim() || fallback;

export const getRevenueCatEntitlementConfigs =
    (): readonly RevenueCatEntitlementConfig[] => {
        const configs: readonly RevenueCatEntitlementConfig[] = [
            {
                tier: "starter",
                entitlementId: readEntitlementId(
                    process.env.REVENUECAT_STARTER_ENTITLEMENT_ID,
                    DEFAULT_REVENUECAT_STARTER_ENTITLEMENT_ID
                ),
            },
            {
                tier: "premium",
                entitlementId: readEntitlementId(
                    process.env.REVENUECAT_PREMIUM_ENTITLEMENT_ID ??
                        process.env.REVENUECAT_ENTITLEMENT_ID,
                    DEFAULT_REVENUECAT_PREMIUM_ENTITLEMENT_ID
                ),
            },
        ];

        if (configs[0]!.entitlementId === configs[1]!.entitlementId) {
            throw new RevenueCatWebhookError(
                "RevenueCat Starter and Premium entitlement identifiers must be different",
                503,
                "configuration"
            );
        }

        return configs;
    };

const readProductIds = (
    primaryName: string,
    legacyName: string | null,
    fallback: readonly string[]
) => {
    const configured = [
        process.env[primaryName],
        legacyName ? process.env[legacyName] : undefined,
    ]
        .filter((value): value is string => Boolean(value?.trim()))
        .join(",");
    return readCsv(configured || undefined, fallback);
};

export const getRevenueCatProductMappings = () => {
    const [starter, premium] = getRevenueCatEntitlementConfigs();
    const groups: RevenueCatProductMapping[] = [
        {
            ...starter!,
            period: "monthly",
            identifiers: readProductIds(
                "REVENUECAT_STARTER_MONTHLY_PRODUCT_IDS",
                null,
                ["starter_monthly"]
            ),
            planId: "monthly",
        },
        {
            ...starter!,
            period: "yearly",
            identifiers: readProductIds(
                "REVENUECAT_STARTER_YEARLY_PRODUCT_IDS",
                null,
                ["starter_yearly"]
            ),
            planId: "yearly",
        },
        {
            ...premium!,
            period: "monthly",
            identifiers: readProductIds(
                "REVENUECAT_PREMIUM_MONTHLY_PRODUCT_IDS",
                "REVENUECAT_MONTHLY_PRODUCT_IDS",
                ["premium_monthly"]
            ),
            planId: "monthly",
        },
        {
            ...premium!,
            period: "yearly",
            identifiers: readProductIds(
                "REVENUECAT_PREMIUM_YEARLY_PRODUCT_IDS",
                "REVENUECAT_YEARLY_PRODUCT_IDS",
                ["premium_yearly"]
            ),
            planId: "yearly",
        },
    ];

    const seen = new Set<string>();
    for (const group of groups) {
        for (const identifier of group.identifiers) {
            if (seen.has(identifier)) {
                throw new RevenueCatWebhookError(
                    `RevenueCat product identifier is mapped more than once: ${identifier}`,
                    503,
                    "configuration"
                );
            }
            seen.add(identifier);
        }
    }

    return groups;
};

export const resolveRevenueCatProductMapping = (
    productId: string,
    groups = getRevenueCatProductMappings()
): RevenueCatProductMapping | null =>
    groups.find((group) => group.identifiers.has(productId)) ?? null;

export const resolveRevenueCatPlanId = (
    productId: string,
    groups = getRevenueCatProductMappings()
): RevenueCatPlanId | null =>
    resolveRevenueCatProductMapping(productId, groups)?.planId ?? null;

export const getRevenueCatTierForEntitlement = (
    entitlementId: string,
    configs = getRevenueCatEntitlementConfigs()
) =>
    configs.find((config) => config.entitlementId === entitlementId)?.tier ?? null;

export const shouldPersistRevenueCatEntitlementSnapshot = (input: {
    hasExistingRow: boolean;
    status: "active" | "expired";
    productId: string | null;
}) =>
    input.hasExistingRow ||
    input.status === "active" ||
    input.productId !== null;

const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const uniqueUuidCandidates = (values: Array<string | null | undefined>) =>
    [...new Set(values.filter((value): value is string => Boolean(value && uuidPattern.test(value))))];

export const getRevenueCatUserCandidates = (event: RevenueCatWebhookEvent) =>
    uniqueUuidCandidates([
        event.app_user_id,
        event.original_app_user_id,
        ...(event.aliases ?? []),
    ]);

export const getRevenueCatTransferCandidates = (event: RevenueCatWebhookEvent) => ({
    from: uniqueUuidCandidates(event.transferred_from ?? []),
    to: uniqueUuidCandidates(event.transferred_to ?? []),
});

export const eventIncludesEntitlement = (
    event: RevenueCatWebhookEvent,
    entitlementId: string
) =>
    event.entitlement_ids?.includes(entitlementId) === true ||
    event.entitlement_id === entitlementId;

export const validateRevenueCatProductEntitlementMatch = (
    event: RevenueCatWebhookEvent,
    productId: string | null | undefined,
    configs = getRevenueCatEntitlementConfigs()
) => {
    const eventEntitlementIds = configs
        .filter((config) =>
            eventIncludesEntitlement(event, config.entitlementId)
        )
        .map((config) => config.entitlementId);
    const reportedEntitlementIds = [
        ...new Set([
            ...(event.entitlement_ids ?? []),
            ...(event.entitlement_id ? [event.entitlement_id] : []),
        ]),
    ];
    const productMapping = productId
        ? resolveRevenueCatProductMapping(productId)
        : null;

    // Each Aurax product must be attached to exactly one tier entitlement.
    // Accepting the other tier in addition to the expected one would let a
    // dashboard attachment mistake collapse Starter and Premium access.
    if (
        productMapping &&
        reportedEntitlementIds.length > 0 &&
        (
            reportedEntitlementIds.length !== 1 ||
            reportedEntitlementIds[0] !== productMapping.entitlementId
        )
    ) {
        throw new RevenueCatWebhookError(
            `RevenueCat product ${productId} does not match the webhook entitlement`,
            503,
            "configuration"
        );
    }

    return { eventEntitlementIds, productMapping };
};

export const validateRevenueCatLifecycleProductMappings = (
    event: RevenueCatWebhookEvent,
    configs = getRevenueCatEntitlementConfigs()
) => {
    // RevenueCat PRODUCT_CHANGE events describe the currently active product
    // and entitlement in product_id/entitlement_ids. new_product_id is the
    // scheduled replacement and must be validated independently.
    const current = validateRevenueCatProductEntitlementMatch(
        event,
        event.product_id,
        configs
    );

    if (event.type !== "PRODUCT_CHANGE") {
        return { ...current, nextProductMapping: null };
    }
    if (!event.new_product_id) {
        // RevenueCat omits this field for some immediate Google changes. The
        // authoritative subscriber refresh still reconciles both tiers; the
        // event-only fallback conservatively keeps the current product.
        return { ...current, nextProductMapping: null };
    }

    const nextProductMapping = resolveRevenueCatProductMapping(
        event.new_product_id
    );
    if (!nextProductMapping) {
        throw new RevenueCatWebhookError(
            `RevenueCat PRODUCT_CHANGE uses an unmapped new product: ${event.new_product_id}`,
            503,
            "configuration"
        );
    }

    return { ...current, nextProductMapping };
};

/** PRODUCT_CHANGE.new_product_id is scheduled replacement metadata. Until an
 * authoritative subscriber refresh shows it active, fallback reconciliation
 * must keep the currently effective product_id. */
export const getRevenueCatEffectiveEventProductId = (
    event: RevenueCatWebhookEvent
) => event.product_id;

export const getRevenueCatEventWillRenew = (event: RevenueCatWebhookEvent) => {
    switch (event.type) {
        case "INITIAL_PURCHASE":
        case "RENEWAL":
        case "UNCANCELLATION":
        case "REFUND_REVERSED":
            return true;
        case "CANCELLATION":
        case "NON_RENEWING_PURCHASE":
        case "SUBSCRIPTION_PAUSED":
        case "EXPIRATION":
            return false;
        default:
            return null;
    }
};

export type RevenueCatLifecycleStatus =
    | "active"
    | "cancelled"
    | "grace_period"
    | "billing_issue"
    | "account_hold"
    | "paused"
    | "expired"
    | "refunded"
    | "revoked";

export type RevenueCatLifecycleProjection = {
    status: "active" | "expired";
    subscriptionStatus: RevenueCatLifecycleStatus;
    willRenew: boolean | null;
};

export const resolveRevenueCatSubscriberLifecycle = (input: {
    observedAtMs: number;
    expiresAtMs: number;
    gracePeriodExpiresAtMs?: number | null;
    billingIssueDetectedAt?: string | null;
    unsubscribeDetectedAt?: string | null;
}): RevenueCatLifecycleProjection & { effectiveExpiresAtMs: number } => {
    const effectiveExpiresAtMs = Math.max(
        input.expiresAtMs,
        input.gracePeriodExpiresAtMs ?? 0
    );
    const hasAccess = effectiveExpiresAtMs > input.observedAtMs;

    if (!hasAccess) {
        return {
            status: "expired",
            subscriptionStatus: input.billingIssueDetectedAt
                ? "account_hold"
                : "expired",
            willRenew: false,
            effectiveExpiresAtMs,
        };
    }

    // RevenueCat documents a non-null future grace_period_expires_date as the
    // direct signal that the subscription is in grace. Some stores also fold
    // that extension into entitlement.expires_date, so comparing only the two
    // expiration values would mislabel grace as a generic billing issue.
    const isInGracePeriod =
        (input.gracePeriodExpiresAtMs ?? 0) > input.observedAtMs;
    return {
        status: "active",
        subscriptionStatus: isInGracePeriod
            ? "grace_period"
            : input.billingIssueDetectedAt
              ? "billing_issue"
              : input.unsubscribeDetectedAt
                ? "cancelled"
                : "active",
        willRenew: !input.unsubscribeDetectedAt,
        effectiveExpiresAtMs,
    };
};

/**
 * Converts a webhook lifecycle event into the access state used only when an
 * authoritative subscriber refresh is unavailable. Production requires the
 * RevenueCat REST key, so webhook ordering and scheduled product changes are
 * normally resolved from RevenueCat's current CustomerInfo projection.
 */
export const resolveRevenueCatEventLifecycle = (
    event: RevenueCatWebhookEvent,
    nowMs = Date.now(),
    existing?: {
        expiresAtMs: number | null;
        subscriptionStatus: RevenueCatLifecycleStatus;
    }
): RevenueCatLifecycleProjection => {
    const normalExpirationMs = event.expiration_at_ms ?? 0;
    const graceExpirationMs = event.grace_period_expiration_at_ms ?? 0;
    const effectiveExpirationMs = Math.max(
        normalExpirationMs,
        graceExpirationMs
    );
    const hasAccessUntilExpiry = effectiveExpirationMs > nowMs;
    const isInGracePeriod = graceExpirationMs > nowMs;
    const willRenew = getRevenueCatEventWillRenew(event);

    if (event.type === "CANCELLATION") {
        if (event.cancel_reason === "CUSTOMER_SUPPORT") {
            return {
                status: "expired",
                subscriptionStatus: "refunded",
                willRenew: false,
            };
        }
        if (event.cancel_reason === "BILLING_ERROR") {
            const existingGraceStillActive =
                (existing?.expiresAtMs ?? 0) > nowMs;
            return {
                status:
                    hasAccessUntilExpiry || existingGraceStillActive
                        ? "active"
                        : "expired",
                subscriptionStatus:
                    hasAccessUntilExpiry || existingGraceStillActive
                    ? existing?.subscriptionStatus === "grace_period"
                        ? "grace_period"
                        : "billing_issue"
                    : "account_hold",
                willRenew: false,
            };
        }
        return {
            status: hasAccessUntilExpiry ? "active" : "expired",
            subscriptionStatus: hasAccessUntilExpiry
                ? "cancelled"
                : "expired",
            willRenew: false,
        };
    }

    if (event.type === "BILLING_ISSUE") {
        return {
            status: hasAccessUntilExpiry ? "active" : "expired",
            subscriptionStatus: hasAccessUntilExpiry
                ? isInGracePeriod
                    ? "grace_period"
                    : "billing_issue"
                : "account_hold",
            willRenew,
        };
    }

    if (event.type === "SUBSCRIPTION_PAUSED") {
        return {
            status: "expired",
            subscriptionStatus: "paused",
            willRenew: false,
        };
    }

    if (event.type === "EXPIRATION") {
        return {
            status: "expired",
            subscriptionStatus:
                event.expiration_reason === "CUSTOMER_SUPPORT"
                    ? "revoked"
                    : event.expiration_reason === "BILLING_ERROR"
                      ? "account_hold"
                      : "expired",
            willRenew: false,
        };
    }

    return {
        status: hasAccessUntilExpiry ? "active" : "expired",
        subscriptionStatus: hasAccessUntilExpiry ? "active" : "expired",
        willRenew,
    };
};

export const eventShouldGrantAccess = (
    event: RevenueCatWebhookEvent,
    nowMs = Date.now()
) => resolveRevenueCatEventLifecycle(event, nowMs).status === "active";
/**
 * Transfer deliveries can arrive after a later purchase/renewal event. A
 * transfer may mutate a row only when it is at least as new as that row.
 */
export const canApplyRevenueCatProjection = (
    eventAt: Date,
    rowLastEventAt: Date | null | undefined
) =>
    !rowLastEventAt ||
    eventAt.getTime() >= rowLastEventAt.getTime();

export const canApplyRevenueCatTransfer = canApplyRevenueCatProjection;
