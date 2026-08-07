import { and, eq, inArray, lte } from "drizzle-orm";
import { z } from "zod";

import { db } from "../db/index.js";
import {
    membershipPlans,
    revenueCatEntitlements,
    revenueCatWebhookEvents,
    users,
} from "../db/schema.js";
import { syncUserMembershipRoleWithDatabase } from "./membership.service.js";
import {
    canApplyRevenueCatTransfer,
    canApplyRevenueCatProjection,
    getRevenueCatEntitlementConfigs,
    getRevenueCatEffectiveEventProductId,
    getRevenueCatProductMappings,
    getRevenueCatTransferCandidates,
    getRevenueCatUserCandidates,
    isRevenueCatEnvironmentAllowed,
    parseRevenueCatAllowedEnvironments,
    REVENUECAT_LIFECYCLE_EVENT_TYPES,
    resolveRevenueCatEventLifecycle,
    resolveRevenueCatProductMapping,
    resolveRevenueCatSubscriberLifecycle,
    RevenueCatWebhookError,
    shouldPersistRevenueCatEntitlementSnapshot,
    validateRevenueCatLifecycleProductMappings,
    type RevenueCatEntitlementConfig,
    type RevenueCatPlanId,
    type RevenueCatLifecycleStatus,
    type RevenueCatWebhookEvent,
    type RevenueCatWebhookPayload,
} from "./revenuecat-webhook.utils.js";

type RevenueCatEntitlementSnapshot = {
    status: "active" | "expired";
    subscriptionStatus: RevenueCatLifecycleStatus;
    productId: string | null;
    planId: RevenueCatPlanId | null;
    willRenew: boolean;
    purchasedAt: Date | null;
    expiresAt: Date | null;
    store: string | null;
    environment: string | null;
    originalAppUserId: string | null;
};

type RevenueCatEntitlementUpdate = {
    entitlementId: string;
    snapshot: RevenueCatEntitlementSnapshot;
    observedAt: Date;
};

export type RevenueCatWebhookOutcome =
    | "processed"
    | "duplicate"
    | "ignored_event"
    | "ignored_app"
    | "ignored_environment"
    | "ignored_entitlement"
    | "unknown_user";

const entitlementSchema = z
    .object({
        expires_date: z.string().datetime({ offset: true }).nullable(),
        grace_period_expires_date: z.string().datetime({ offset: true }).nullish(),
        product_identifier: z.string().trim().min(1),
        purchase_date: z.string().datetime({ offset: true }),
    })
    .passthrough();

const subscriptionSchema = z
    .object({
        billing_issues_detected_at: z.string().datetime({ offset: true }).nullable().optional(),
        expires_date: z.string().datetime({ offset: true }).nullable(),
        grace_period_expires_date: z.string().datetime({ offset: true }).nullish(),
        is_sandbox: z.boolean(),
        original_purchase_date: z.string().datetime({ offset: true }).nullish(),
        purchase_date: z.string().datetime({ offset: true }).nullish(),
        store: z.string().trim().min(1),
        unsubscribe_detected_at: z.string().datetime({ offset: true }).nullable().optional(),
    })
    .passthrough();

const customerInfoSchema = z
    .object({
        request_date_ms: z.number().int().nonnegative(),
        subscriber: z.object({
            original_app_user_id: z.string().trim().min(1).nullish(),
            entitlements: z.record(z.string(), entitlementSchema),
            subscriptions: z.record(z.string(), subscriptionSchema),
        }),
    })
    .passthrough();

const readPositiveIntEnv = (name: string, fallback: number) => {
    const parsed = Number(process.env[name]);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

export const isRevenueCatWebhookEnabled = () =>
    process.env.REVENUECAT_WEBHOOK_ENABLED?.trim().toLowerCase() === "true";

export const getRevenueCatWebhookAuthorization = () =>
    process.env.REVENUECAT_WEBHOOK_AUTHORIZATION?.trim() ?? "";

export const getRevenueCatWebhookSigningSecret = () =>
    process.env.REVENUECAT_WEBHOOK_SIGNING_SECRET?.trim() ?? "";

export const getRevenueCatSignatureToleranceSeconds = () =>
    readPositiveIntEnv("REVENUECAT_WEBHOOK_SIGNATURE_TOLERANCE_SECONDS", 300);

const getRevenueCatRestApiKey = () =>
    process.env.REVENUECAT_REST_API_KEY?.trim().replace(/^Bearer\s+/i, "") ?? "";

const getAllowedAppIds = () =>
    new Set(
        (process.env.REVENUECAT_APP_IDS ?? "")
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean)
    );

const getAllowedEnvironments = () =>
    parseRevenueCatAllowedEnvironments(
        process.env.REVENUECAT_ALLOWED_ENVIRONMENTS,
        process.env.NODE_ENV === "production"
    );

const restrictUpdatesToAllowedEnvironments = (
    updates: RevenueCatEntitlementUpdate[]
) => {
    const allowedEnvironments = getAllowedEnvironments();
    return updates.map((update) => {
        if (
            isRevenueCatEnvironmentAllowed(
                update.snapshot.environment,
                allowedEnvironments
            )
        ) {
            return update;
        }

        return {
            ...update,
            snapshot: {
                ...update.snapshot,
                status: "expired" as const,
                subscriptionStatus: "expired" as const,
                willRenew: false,
            },
        };
    });
};

export const validateRevenueCatWebhookConfigOnStartup = () => {
    if (!isRevenueCatWebhookEnabled()) return;

    const authorization = getRevenueCatWebhookAuthorization();
    if (
        !authorization ||
        authorization.length < 24 ||
        /replace/i.test(authorization)
    ) {
        throw new Error(
            "REVENUECAT_WEBHOOK_AUTHORIZATION must be a strong, random value of at least 24 characters when RevenueCat webhooks are enabled"
        );
    }

    const productionRestApiKey = getRevenueCatRestApiKey();
    if (
        process.env.NODE_ENV === 'production' &&
        (
            !productionRestApiKey ||
            !productionRestApiKey.startsWith('sk_') ||
            /replace/i.test(productionRestApiKey)
        )
    ) {
        throw new Error(
            'REVENUECAT_REST_API_KEY must be a non-placeholder sk_ secret key for authoritative RevenueCat reconciliation in production'
        );
    }

    // Validate tier IDs and all product mappings, including duplicates.
    getRevenueCatEntitlementConfigs();
    getRevenueCatProductMappings();

    const allowedAppIds = [...getAllowedAppIds()];
    if (allowedAppIds.length === 0) {
        throw new Error(
            "REVENUECAT_APP_IDS must contain this isolated RevenueCat app ID when webhooks are enabled"
        );
    }
    if (allowedAppIds.some((appId) => /replace/i.test(appId))) {
        throw new Error(
            "REVENUECAT_APP_IDS contains a placeholder; configure real app IDs or leave it empty"
        );
    }

    // Fails closed on blank/unknown values and forbids sandbox grants in production.
    getAllowedEnvironments();

    if (process.env.NODE_ENV === "production" && !getRevenueCatRestApiKey()) {
        throw new Error(
            "REVENUECAT_REST_API_KEY is required for authoritative RevenueCat reconciliation in production"
        );
    }
};

const findKnownUserIds = async (candidates: string[]) => {
    if (candidates.length === 0) return [];

    const rows = await db
        .select({ id: users.id })
        .from(users)
        .where(inArray(users.id, candidates));
    const known = new Set(rows.map((row) => row.id));
    return candidates.filter((candidate) => known.has(candidate));
};

const toDate = (value: string | null | undefined) =>
    value ? new Date(value) : null;

const laterDate = (left: Date | null, right: Date | null) => {
    if (!left) return right;
    if (!right) return left;
    return left > right ? left : right;
};

const fetchRevenueCatEntitlementUpdates = async (
    appUserId: string,
    entitlementConfigs: readonly RevenueCatEntitlementConfig[],
    apiKey: string
): Promise<RevenueCatEntitlementUpdate[]> => {
    const timeoutMs = readPositiveIntEnv("REVENUECAT_REST_TIMEOUT_MS", 8_000);
    let response: Response;

    try {
        response = await fetch(
            `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(appUserId)}`,
            {
                headers: {
                    Accept: "application/json",
                    Authorization: `Bearer ${apiKey}`,
                },
                signal: AbortSignal.timeout(timeoutMs),
            }
        );
    } catch (error) {
        throw new RevenueCatWebhookError(
            error instanceof Error && error.name === "TimeoutError"
                ? "RevenueCat customer lookup timed out"
                : "RevenueCat customer lookup failed",
            503,
            "processing"
        );
    }

    if (!response.ok) {
        throw new RevenueCatWebhookError(
            `RevenueCat customer lookup returned HTTP ${response.status}`,
            response.status === 401 || response.status === 403 ? 503 : 502,
            response.status === 401 || response.status === 403
                ? "configuration"
                : "processing"
        );
    }

    const parsed = customerInfoSchema.safeParse(await response.json());
    if (!parsed.success) {
        throw new RevenueCatWebhookError(
            "RevenueCat customer response was invalid",
            502,
            "processing"
        );
    }

    const observedAt = new Date(parsed.data.request_date_ms);

    return entitlementConfigs.map((config) => {
        const entitlement =
            parsed.data.subscriber.entitlements[config.entitlementId];
        if (!entitlement) {
            return {
                entitlementId: config.entitlementId,
                observedAt,
                snapshot: {
                    status: "expired",
                    subscriptionStatus: "expired",
                    productId: null,
                    planId: null,
                    willRenew: false,
                    purchasedAt: null,
                    expiresAt: null,
                    store: null,
                    environment: null,
                    originalAppUserId:
                        parsed.data.subscriber.original_app_user_id ?? null,
                },
            };
        }

        const productMapping = resolveRevenueCatProductMapping(
            entitlement.product_identifier
        );
        if (!productMapping) {
            throw new RevenueCatWebhookError(
                `RevenueCat entitlement uses an unmapped product: ${entitlement.product_identifier}`,
                503,
                "configuration"
            );
        }
        if (productMapping.entitlementId !== config.entitlementId) {
            throw new RevenueCatWebhookError(
                `RevenueCat product ${entitlement.product_identifier} is attached to the wrong entitlement`,
                503,
                "configuration"
            );
        }

        const subscription =
            parsed.data.subscriber.subscriptions[
                entitlement.product_identifier
            ];
        const baseExpiresAt = laterDate(
            toDate(entitlement.expires_date),
            toDate(subscription?.expires_date)
        );
        if (!baseExpiresAt) {
            throw new RevenueCatWebhookError(
                `RevenueCat entitlement ${config.entitlementId} uses a non-expiring product`,
                503,
                "configuration"
            );
        }

        const gracePeriodExpiresAt = laterDate(
            toDate(entitlement.grace_period_expires_date),
            toDate(subscription?.grace_period_expires_date)
        );
        const lifecycle = resolveRevenueCatSubscriberLifecycle({
            observedAtMs: parsed.data.request_date_ms,
            expiresAtMs: baseExpiresAt.getTime(),
            gracePeriodExpiresAtMs:
                gracePeriodExpiresAt?.getTime() ?? null,
            billingIssueDetectedAt:
                subscription?.billing_issues_detected_at ?? null,
            unsubscribeDetectedAt:
                subscription?.unsubscribe_detected_at ?? null,
        });
        const expiresAt = new Date(lifecycle.effectiveExpiresAtMs);

        return {
            entitlementId: config.entitlementId,
            observedAt,
            snapshot: {
                status: lifecycle.status,
                subscriptionStatus: lifecycle.subscriptionStatus,
                productId: entitlement.product_identifier,
                planId: productMapping.planId,
                willRenew: lifecycle.willRenew ?? false,
                purchasedAt: toDate(
                    subscription?.original_purchase_date ??
                        subscription?.purchase_date ??
                        entitlement.purchase_date
                ),
                expiresAt,
                store: subscription?.store?.toUpperCase() ?? null,
                environment: subscription
                    ? subscription.is_sandbox
                        ? "SANDBOX"
                        : "PRODUCTION"
                    : null,
                originalAppUserId:
                    parsed.data.subscriber.original_app_user_id ?? null,
            },
        };
    });
};

const buildEventEntitlementUpdate = (
    event: RevenueCatWebhookEvent,
    existing: {
        willRenew: boolean;
        expiresAt: Date | null;
        subscriptionStatus: RevenueCatLifecycleStatus;
    } | null
): RevenueCatEntitlementUpdate => {
    const productId = getRevenueCatEffectiveEventProductId(event);
    if (!productId) {
        throw new RevenueCatWebhookError(
            "RevenueCat subscription event did not include a product identifier",
            400,
            "payload"
        );
    }

    const productMapping = resolveRevenueCatProductMapping(productId);
    if (!productMapping) {
        throw new RevenueCatWebhookError(
            `RevenueCat webhook uses an unmapped product: ${productId}`,
            503,
            "configuration"
        );
    }

    let effectiveExpirationMs = Math.max(
        event.expiration_at_ms ?? 0,
        event.grace_period_expiration_at_ms ?? 0
    );
    if (
        event.type === "CANCELLATION" &&
        event.cancel_reason === "BILLING_ERROR" &&
        (existing?.expiresAt?.getTime() ?? 0) > Date.now()
    ) {
        effectiveExpirationMs = Math.max(
            effectiveExpirationMs,
            existing!.expiresAt!.getTime()
        );
    }
    const expiresAt =
        effectiveExpirationMs > 0
            ? new Date(effectiveExpirationMs)
            : null;
    if (!expiresAt) {
        throw new RevenueCatWebhookError(
            "RevenueCat subscription webhook did not include an expiration",
            400,
            "payload"
        );
    }

    const lifecycle = resolveRevenueCatEventLifecycle(
        event,
        Date.now(),
        existing
            ? {
                  expiresAtMs: existing.expiresAt?.getTime() ?? null,
                  subscriptionStatus: existing.subscriptionStatus,
              }
            : undefined
    );
    return {
        entitlementId: productMapping.entitlementId,
        observedAt: new Date(event.event_timestamp_ms),
        snapshot: {
            status: lifecycle.status,
            subscriptionStatus: lifecycle.subscriptionStatus,
            productId,
            planId: productMapping.planId,
            willRenew:
                lifecycle.willRenew ??
                existing?.willRenew ??
                false,
            purchasedAt:
                typeof event.purchased_at_ms === "number"
                    ? new Date(event.purchased_at_ms)
                    : null,
            expiresAt,
            store: event.store?.toUpperCase() ?? null,
            environment: event.environment?.toUpperCase() ?? null,
            originalAppUserId:
                event.original_app_user_id ?? event.app_user_id ?? null,
        },
    };
};

const annotateAuthoritativeSnapshotWithLifecycleReason = (
    snapshot: RevenueCatEntitlementSnapshot,
    entitlementId: string,
    event: RevenueCatWebhookEvent,
    existingLastEventAt: Date | null | undefined
) => {
    const productMapping = event.product_id
        ? resolveRevenueCatProductMapping(event.product_id)
        : null;
    if (
        !productMapping ||
        productMapping.entitlementId !== entitlementId ||
        snapshot.status !== "expired" ||
        (
            existingLastEventAt &&
            event.event_timestamp_ms < existingLastEventAt.getTime()
        )
    ) {
        return snapshot;
    }

    const eventLifecycle = resolveRevenueCatEventLifecycle(event);
    if (
        eventLifecycle.status !== "expired" ||
        ![
            "account_hold",
            "paused",
            "refunded",
            "revoked",
        ].includes(eventLifecycle.subscriptionStatus)
    ) {
        return snapshot;
    }

    return {
        ...snapshot,
        subscriptionStatus: eventLifecycle.subscriptionStatus,
    };
};

const ensureMappedPlanExists = async (
    tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
    planId: RevenueCatPlanId
) => {
    const [plan] = await tx
        .select({ id: membershipPlans.id })
        .from(membershipPlans)
        .where(eq(membershipPlans.id, planId))
        .limit(1);

    if (!plan) {
        throw new RevenueCatWebhookError(
            `Mapped membership plan does not exist: ${planId}`,
            503,
            "configuration"
        );
    }
};

const claimWebhookEvent = async (
    tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
    event: RevenueCatWebhookEvent,
    appUserId: string | null
) => {
    const [claimed] = await tx
        .insert(revenueCatWebhookEvents)
        .values({
            eventId: event.id,
            eventType: event.type,
            appUserId,
            eventAt: new Date(event.event_timestamp_ms),
            outcome: "processing",
        })
        .onConflictDoNothing()
        .returning({ eventId: revenueCatWebhookEvents.eventId });

    return Boolean(claimed);
};

const completeWebhookEvent = async (
    tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
    eventId: string,
    outcome: "processed" | "ignored"
) => {
    await tx
        .update(revenueCatWebhookEvents)
        .set({ outcome, processedAt: new Date() })
        .where(eq(revenueCatWebhookEvents.eventId, eventId));
};

const recordIgnoredEvent = async (
    event: RevenueCatWebhookEvent,
    outcome: RevenueCatWebhookOutcome
) => {
    await db
        .insert(revenueCatWebhookEvents)
        .values({
            eventId: event.id,
            eventType: event.type,
            appUserId: event.app_user_id ?? null,
            eventAt: new Date(event.event_timestamp_ms),
            outcome: "ignored",
            processedAt: new Date(),
        })
        .onConflictDoNothing();

    return { outcome } as const;
};

const reconcileLifecycleEvent = async (
    event: RevenueCatWebhookEvent,
    userId: string,
    restApiKey: string
) => {
    const entitlementConfigs = getRevenueCatEntitlementConfigs();
    const updatesFromApi = restApiKey
        ? restrictUpdatesToAllowedEnvironments(
              await fetchRevenueCatEntitlementUpdates(
                  userId,
                  entitlementConfigs,
                  restApiKey
              )
          )
        : null;

    return db.transaction(async (tx) => {
        if (!(await claimWebhookEvent(tx, event, userId))) {
            return { outcome: "duplicate" as const };
        }

        // Keep lock ordering consistent with Paddle/coin membership writes:
        // user first, then provider entitlement rows.
        await tx
            .select({ id: users.id })
            .from(users)
            .where(eq(users.id, userId))
            .for("update");

        const entitlementIds = entitlementConfigs.map(
            (config) => config.entitlementId
        );
        const existingRows = await tx
            .select()
            .from(revenueCatEntitlements)
            .where(
                and(
                    eq(revenueCatEntitlements.userId, userId),
                    inArray(
                        revenueCatEntitlements.entitlementId,
                        entitlementIds
                    )
                )
            )
            .orderBy(revenueCatEntitlements.entitlementId)
            .for("update");
        const existingByEntitlementId = new Map(
            existingRows.map((row) => [row.entitlementId, row])
        );

        const eventProductId = getRevenueCatEffectiveEventProductId(event);
        const eventProductMapping = eventProductId
            ? resolveRevenueCatProductMapping(eventProductId)
            : null;
        const fallbackExisting = eventProductMapping
            ? existingByEntitlementId.get(eventProductMapping.entitlementId)
            : undefined;
        const updates =
            updatesFromApi ?? [
                buildEventEntitlementUpdate(
                    event,
                    fallbackExisting
                        ? {
                              willRenew: fallbackExisting.willRenew,
                              expiresAt: fallbackExisting.expiresAt,
                              subscriptionStatus:
                                  fallbackExisting.subscriptionStatus,
                          }
                        : null
                ),
            ];

        let appliedCount = 0;
        for (const update of updates) {
            const existing = existingByEntitlementId.get(
                update.entitlementId
            );
            if (
                existing &&
                !canApplyRevenueCatProjection(
                    update.observedAt,
                    existing.lastEventAt
                )
            ) {
                continue;
            }

            const snapshot = updatesFromApi
                ? annotateAuthoritativeSnapshotWithLifecycleReason(
                      update.snapshot,
                      update.entitlementId,
                      event,
                      existing?.lastEventAt
                  )
                : update.snapshot;
            if (
                !shouldPersistRevenueCatEntitlementSnapshot({
                    hasExistingRow: Boolean(existing),
                    status: snapshot.status,
                    productId: snapshot.productId,
                })
            ) {
                continue;
            }
            if (snapshot.planId) {
                await ensureMappedPlanExists(tx, snapshot.planId);
            }

            const values = {
                productId: snapshot.productId ?? existing?.productId ?? null,
                planId: snapshot.planId ?? existing?.planId ?? null,
                status: snapshot.status,
                subscriptionStatus: snapshot.subscriptionStatus,
                willRenew: snapshot.willRenew,
                purchasedAt:
                    snapshot.purchasedAt ?? existing?.purchasedAt ?? null,
                expiresAt: snapshot.expiresAt ?? existing?.expiresAt ?? null,
                store: snapshot.store ?? existing?.store ?? null,
                environment:
                    snapshot.environment ?? existing?.environment ?? null,
                originalAppUserId:
                    snapshot.originalAppUserId ??
                    existing?.originalAppUserId ??
                    null,
                lastEventId: event.id,
                lastEventType: event.type,
                lastEventAt: update.observedAt,
                updatedAt: new Date(),
            };

            if (existing) {
                await tx
                    .update(revenueCatEntitlements)
                    .set(values)
                    .where(
                        and(
                            eq(revenueCatEntitlements.userId, userId),
                            eq(
                                revenueCatEntitlements.entitlementId,
                                update.entitlementId
                            ),
                            lte(
                                revenueCatEntitlements.lastEventAt,
                                update.observedAt
                            )
                        )
                    );
            } else {
                await tx.insert(revenueCatEntitlements).values({
                    userId,
                    entitlementId: update.entitlementId,
                    ...values,
                });
            }
            appliedCount += 1;
        }

        if (appliedCount === 0) {
            await completeWebhookEvent(tx, event.id, "ignored");
            return { outcome: "ignored_event" as const };
        }

        await syncUserMembershipRoleWithDatabase(tx, userId);
        await completeWebhookEvent(tx, event.id, "processed");

        return { outcome: "processed" as const };
    });
};

/**
 * Pulls RevenueCat directly after purchase, restore, or login so the app does
 * not have to wait for webhook delivery. This is still a cached projection:
 * the server fetches RevenueCat with its secret key and the client cannot
 * submit entitlement state. Callers should rate-limit the HTTP endpoint.
 */
export const refreshRevenueCatSubscriptionProjection = async (
    userId: string
) => {
    const apiKey = getRevenueCatRestApiKey();
    if (!apiKey) {
        throw new RevenueCatWebhookError(
            "REVENUECAT_REST_API_KEY is required for subscription refresh",
            503,
            "configuration"
        );
    }

    const entitlementConfigs = getRevenueCatEntitlementConfigs();
    const updates = restrictUpdatesToAllowedEnvironments(
        await fetchRevenueCatEntitlementUpdates(
            userId,
            entitlementConfigs,
            apiKey
        )
    );

    return db.transaction(async (tx) => {
        const [user] = await tx
            .select({ id: users.id })
            .from(users)
            .where(eq(users.id, userId))
            .for("update")
            .limit(1);
        if (!user) return null;

        const entitlementIds = entitlementConfigs.map(
            (config) => config.entitlementId
        );
        const existingRows = await tx
            .select()
            .from(revenueCatEntitlements)
            .where(
                and(
                    eq(revenueCatEntitlements.userId, userId),
                    inArray(
                        revenueCatEntitlements.entitlementId,
                        entitlementIds
                    )
                )
            )
            .orderBy(revenueCatEntitlements.entitlementId)
            .for("update");
        const existingByEntitlementId = new Map(
            existingRows.map((row) => [row.entitlementId, row])
        );
        let appliedCount = 0;

        for (const update of updates) {
            const existing = existingByEntitlementId.get(
                update.entitlementId
            );
            if (
                existing &&
                !canApplyRevenueCatProjection(
                    update.observedAt,
                    existing.lastEventAt
                )
            ) {
                continue;
            }
            if (
                !shouldPersistRevenueCatEntitlementSnapshot({
                    hasExistingRow: Boolean(existing),
                    status: update.snapshot.status,
                    productId: update.snapshot.productId,
                })
            ) {
                continue;
            }
            if (update.snapshot.planId) {
                await ensureMappedPlanExists(tx, update.snapshot.planId);
            }

            const marker = `authoritative-refresh:${update.observedAt.toISOString()}`;
            const values = {
                productId:
                    update.snapshot.productId ?? existing?.productId ?? null,
                planId: update.snapshot.planId ?? existing?.planId ?? null,
                status: update.snapshot.status,
                subscriptionStatus: update.snapshot.subscriptionStatus,
                willRenew: update.snapshot.willRenew,
                purchasedAt:
                    update.snapshot.purchasedAt ??
                    existing?.purchasedAt ??
                    null,
                expiresAt:
                    update.snapshot.expiresAt ?? existing?.expiresAt ?? null,
                store: update.snapshot.store ?? existing?.store ?? null,
                environment:
                    update.snapshot.environment ??
                    existing?.environment ??
                    null,
                originalAppUserId:
                    update.snapshot.originalAppUserId ??
                    existing?.originalAppUserId ??
                    null,
                lastEventId: marker,
                lastEventType: "AUTHORITATIVE_REFRESH",
                lastEventAt: update.observedAt,
                updatedAt: new Date(),
            };

            if (existing) {
                await tx
                    .update(revenueCatEntitlements)
                    .set(values)
                    .where(
                        and(
                            eq(revenueCatEntitlements.userId, userId),
                            eq(
                                revenueCatEntitlements.entitlementId,
                                update.entitlementId
                            ),
                            lte(
                                revenueCatEntitlements.lastEventAt,
                                update.observedAt
                            )
                        )
                    );
            } else {
                await tx.insert(revenueCatEntitlements).values({
                    userId,
                    entitlementId: update.entitlementId,
                    ...values,
                });
            }
            appliedCount += 1;
        }

        await syncUserMembershipRoleWithDatabase(tx, userId);
        return {
            appliedCount,
            observedAt:
                updates.reduce(
                    (latest, update) =>
                        update.observedAt > latest
                            ? update.observedAt
                            : latest,
                    new Date(0)
                ),
        };
    });
};

const reconcileTransferEvent = async (
    event: RevenueCatWebhookEvent,
    restApiKey: string
) => {
    const entitlementConfigs = getRevenueCatEntitlementConfigs();
    const entitlementIds = entitlementConfigs.map(
        (config) => config.entitlementId
    );
    const candidates = getRevenueCatTransferCandidates(event);
    const [fromUserIds, toUserIds] = await Promise.all([
        findKnownUserIds(candidates.from),
        findKnownUserIds(candidates.to),
    ]);

    if (toUserIds.length !== 1) {
        return recordIgnoredEvent(event, "unknown_user");
    }

    const destinationUserId = toUserIds[0]!;
    const updatesFromApi = restApiKey
        ? restrictUpdatesToAllowedEnvironments(
              await fetchRevenueCatEntitlementUpdates(
                  destinationUserId,
                  entitlementConfigs,
                  restApiKey
              )
          )
        : null;

    return db.transaction(async (tx) => {
        if (!(await claimWebhookEvent(tx, event, destinationUserId))) {
            return { outcome: "duplicate" as const };
        }

        const eventAt = new Date(event.event_timestamp_ms);
        const sourceUserIds = fromUserIds.filter(
            (sourceUserId) => sourceUserId !== destinationUserId
        );
        const affectedUserIds = new Set([...sourceUserIds, destinationUserId]);
        const sortedAffectedUserIds = [...affectedUserIds].sort();
        await tx
            .select({ id: users.id })
            .from(users)
            .where(inArray(users.id, sortedAffectedUserIds))
            .orderBy(users.id)
            .for("update");

        // Lock all existing source/destination entitlement rows in user-id
        // order before making timestamp decisions. This matches the user lock
        // order above and prevents concurrent transfers from taking inverse
        // row locks.
        const affectedRows = await tx
            .select()
            .from(revenueCatEntitlements)
            .where(
                and(
                    inArray(revenueCatEntitlements.userId, sortedAffectedUserIds),
                    inArray(
                        revenueCatEntitlements.entitlementId,
                        entitlementIds
                    )
                )
            )
            .orderBy(
                revenueCatEntitlements.userId,
                revenueCatEntitlements.entitlementId
            )
            .for("update");
        const sourceUserIdSet = new Set(sourceUserIds);
        const sourceRows = affectedRows.filter((row) =>
            sourceUserIdSet.has(row.userId)
        );
        const applicableSourceRows = sourceRows.filter((row) =>
            canApplyRevenueCatTransfer(eventAt, row.lastEventAt)
        );
        const revocableSourceUserIds = applicableSourceRows.map(
            (row) => row.userId
        );

        if (revocableSourceUserIds.length > 0) {
            await tx
                .update(revenueCatEntitlements)
                .set({
                    status: "expired",
                    subscriptionStatus: "revoked",
                    willRenew: false,
                    lastEventId: event.id,
                    lastEventType: event.type,
                    lastEventAt: eventAt,
                    updatedAt: new Date(),
                })
                .where(
                    and(
                        inArray(
                            revenueCatEntitlements.userId,
                            revocableSourceUserIds
                        ),
                        inArray(
                            revenueCatEntitlements.entitlementId,
                            entitlementIds
                        ),
                        lte(revenueCatEntitlements.lastEventAt, eventAt)
                    )
                );
        }

        const fallbackUpdates: RevenueCatEntitlementUpdate[] =
            entitlementConfigs.flatMap((config) => {
                const fallbackSource = applicableSourceRows
                    .filter(
                        (row) =>
                            row.entitlementId === config.entitlementId &&
                            row.status === "active"
                    )
                    .sort(
                        (left, right) =>
                            (right.expiresAt?.getTime() ?? 0) -
                            (left.expiresAt?.getTime() ?? 0)
                    )[0];
                if (!fallbackSource) return [];

                return [
                    {
                        entitlementId: config.entitlementId,
                        observedAt: eventAt,
                        snapshot: {
                            status:
                                fallbackSource.expiresAt &&
                                fallbackSource.expiresAt.getTime() > Date.now()
                                    ? "active"
                                    : "expired",
                            subscriptionStatus:
                                fallbackSource.expiresAt &&
                                fallbackSource.expiresAt.getTime() > Date.now()
                                    ? fallbackSource.subscriptionStatus
                                    : "expired",
                            productId: fallbackSource.productId,
                            planId:
                                fallbackSource.planId as RevenueCatPlanId | null,
                            willRenew: fallbackSource.willRenew,
                            purchasedAt: fallbackSource.purchasedAt,
                            expiresAt: fallbackSource.expiresAt,
                            store: fallbackSource.store,
                            environment: fallbackSource.environment,
                            originalAppUserId:
                                fallbackSource.originalAppUserId,
                        },
                    },
                ];
            });
        const destinationRows = affectedRows.filter(
            (row) => row.userId === destinationUserId
        );
        const destinationByEntitlementId = new Map(
            destinationRows.map((row) => [row.entitlementId, row])
        );
        const destinationUpdates = updatesFromApi ?? fallbackUpdates;

        for (const update of destinationUpdates) {
            const existing = destinationByEntitlementId.get(
                update.entitlementId
            );
            if (
                existing &&
                !canApplyRevenueCatTransfer(
                    update.observedAt,
                    existing.lastEventAt
                )
            ) {
                continue;
            }

            const { snapshot } = update;
            if (
                !shouldPersistRevenueCatEntitlementSnapshot({
                    hasExistingRow: Boolean(existing),
                    status: snapshot.status,
                    productId: snapshot.productId,
                })
            ) {
                continue;
            }
            if (snapshot.planId) {
                await ensureMappedPlanExists(tx, snapshot.planId);
            }

            const values = {
                productId: snapshot.productId ?? existing?.productId ?? null,
                planId: snapshot.planId ?? existing?.planId ?? null,
                status: snapshot.status,
                subscriptionStatus: snapshot.subscriptionStatus,
                willRenew: snapshot.willRenew,
                purchasedAt:
                    snapshot.purchasedAt ?? existing?.purchasedAt ?? null,
                expiresAt: snapshot.expiresAt ?? existing?.expiresAt ?? null,
                store: snapshot.store ?? existing?.store ?? null,
                environment:
                    snapshot.environment ?? existing?.environment ?? null,
                originalAppUserId:
                    snapshot.originalAppUserId ??
                    existing?.originalAppUserId ??
                    null,
                lastEventId: event.id,
                lastEventType: event.type,
                lastEventAt: update.observedAt,
                updatedAt: new Date(),
            };

            if (existing) {
                await tx
                    .update(revenueCatEntitlements)
                    .set(values)
                    .where(
                        and(
                            eq(
                                revenueCatEntitlements.userId,
                                destinationUserId
                            ),
                            eq(
                                revenueCatEntitlements.entitlementId,
                                update.entitlementId
                            ),
                            lte(
                                revenueCatEntitlements.lastEventAt,
                                update.observedAt
                            )
                        )
                    );
            } else {
                await tx.insert(revenueCatEntitlements).values({
                    userId: destinationUserId,
                    entitlementId: update.entitlementId,
                    ...values,
                });
            }
        }

        for (const affectedUserId of sortedAffectedUserIds) {
            await syncUserMembershipRoleWithDatabase(tx, affectedUserId);
        }

        await completeWebhookEvent(tx, event.id, "processed");
        return { outcome: "processed" as const };
    });
};

export const processRevenueCatWebhook = async (
    payload: RevenueCatWebhookPayload
): Promise<{ outcome: RevenueCatWebhookOutcome }> => {
    const event = payload.event;
    const allowedAppIds = getAllowedAppIds();
    if (
        allowedAppIds.size > 0 &&
        (!event.app_id || !allowedAppIds.has(event.app_id))
    ) {
        return recordIgnoredEvent(event, "ignored_app");
    }

    if (
        !isRevenueCatEnvironmentAllowed(
            event.environment,
            getAllowedEnvironments()
        )
    ) {
        return recordIgnoredEvent(event, "ignored_environment");
    }

    const entitlementConfigs = getRevenueCatEntitlementConfigs();
    const restApiKey = getRevenueCatRestApiKey();

    if (event.type === "TRANSFER") {
        return reconcileTransferEvent(event, restApiKey);
    }

    const canRefreshTemporaryGrant =
        event.type === "TEMPORARY_ENTITLEMENT_GRANT" && Boolean(restApiKey);
    if (
        !REVENUECAT_LIFECYCLE_EVENT_TYPES.has(event.type) &&
        !canRefreshTemporaryGrant
    ) {
        return recordIgnoredEvent(event, "ignored_event");
    }

    const {
        eventEntitlementIds,
        productMapping: eventProductMapping,
        nextProductMapping,
    } = validateRevenueCatLifecycleProductMappings(
        event,
        entitlementConfigs
    );

    if (
        !canRefreshTemporaryGrant &&
        eventEntitlementIds.length === 0 &&
        !eventProductMapping
    ) {
        return recordIgnoredEvent(event, "ignored_entitlement");
    }

    if (
        !restApiKey &&
        eventProductMapping &&
        !eventEntitlementIds.includes(eventProductMapping.entitlementId)
    ) {
        throw new RevenueCatWebhookError(
            `RevenueCat product ${event.product_id} is missing its configured entitlement`,
            503,
            "configuration"
        );
    }

    if (!restApiKey && event.type === "PRODUCT_CHANGE") {
        const previousTier =
            eventProductMapping?.tier ??
            entitlementConfigs.find((config) =>
                eventEntitlementIds.includes(config.entitlementId)
            )?.tier;
        if (
            previousTier &&
            nextProductMapping &&
            previousTier !== nextProductMapping.tier
        ) {
            throw new RevenueCatWebhookError(
                "Cross-tier RevenueCat product changes require REVENUECAT_REST_API_KEY",
                503,
                "configuration"
            );
        }
    }

    const knownUserIds = await findKnownUserIds(
        getRevenueCatUserCandidates(event)
    );
    if (knownUserIds.length === 0) {
        return recordIgnoredEvent(event, "unknown_user");
    }

    // app_user_id is preferred, followed by original_app_user_id and aliases.
    return reconcileLifecycleEvent(event, knownUserIds[0]!, restApiKey);
};
