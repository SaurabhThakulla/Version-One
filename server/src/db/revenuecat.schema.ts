import { sql } from "drizzle-orm";
import {
    boolean,
    check,
    index,
    pgEnum,
    pgTable,
    primaryKey,
    text,
    timestamp,
    uuid,
} from "drizzle-orm/pg-core";

import { membershipPlans } from "./shop.schema.js";
import { users } from "./schema.js";

export type RevenueCatSubscriptionStatus =
    | "active"
    | "cancelled"
    | "grace_period"
    | "billing_issue"
    | "account_hold"
    | "paused"
    | "expired"
    | "refunded"
    | "revoked";

export const revenueCatEntitlementStatus = pgEnum(
    "revenuecat_entitlement_status",
    ["active", "expired"]
);

/**
 * The latest authoritative RevenueCat state for one user + entitlement.
 *
 * This deliberately remains separate from `user_subscriptions`: those rows are
 * owned by Paddle and coin purchases. Keeping provider state isolated means an
 * expiration from RevenueCat can never cancel access granted by another source.
 */
export const revenueCatEntitlements = pgTable(
    "revenuecat_entitlements",
    {
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        entitlementId: text("entitlement_id").notNull(),
        productId: text("product_id"),
        planId: text("plan_id").references(() => membershipPlans.id, {
            onDelete: "restrict",
        }),
        status: revenueCatEntitlementStatus("status")
            .notNull()
            .default("expired"),
        subscriptionStatus: text("subscription_status")
            .$type<RevenueCatSubscriptionStatus>()
            .notNull()
            .default("expired"),
        willRenew: boolean("will_renew").notNull().default(false),
        purchasedAt: timestamp("purchased_at"),
        expiresAt: timestamp("expires_at"),
        store: text("store"),
        environment: text("environment"),
        originalAppUserId: text("original_app_user_id"),
        lastEventId: text("last_event_id").notNull(),
        lastEventType: text("last_event_type").notNull(),
        lastEventAt: timestamp("last_event_at").notNull(),
        createdAt: timestamp("created_at").notNull().defaultNow(),
        updatedAt: timestamp("updated_at").notNull().defaultNow(),
    },
    (table) => [
        primaryKey({ columns: [table.userId, table.entitlementId] }),
        index("revenuecat_entitlements_user_status_expires_idx").on(
            table.userId,
            table.status,
            table.expiresAt
        ),
        check(
            "revenuecat_entitlements_dates_valid",
            sql`${table.purchasedAt} is null or ${table.expiresAt} is null or ${table.expiresAt} > ${table.purchasedAt}`
        ),
        check(
            "revenuecat_entitlements_subscription_status_valid",
            sql`${table.subscriptionStatus} in ('active', 'cancelled', 'grace_period', 'billing_issue', 'account_hold', 'paused', 'expired', 'refunded', 'revoked')`
        ),
    ]
);

/** Durable delivery idempotency. Failed transactions roll this insert back so
 * RevenueCat's retry can process the event again. */
export const revenueCatWebhookEvents = pgTable(
    "revenuecat_webhook_events",
    {
        eventId: text("event_id").primaryKey(),
        eventType: text("event_type").notNull(),
        appUserId: text("app_user_id"),
        eventAt: timestamp("event_at").notNull(),
        outcome: text("outcome").notNull(),
        receivedAt: timestamp("received_at").notNull().defaultNow(),
        processedAt: timestamp("processed_at"),
    },
    (table) => [
        index("revenuecat_webhook_events_received_idx").on(table.receivedAt),
        check(
            "revenuecat_webhook_events_outcome_valid",
            sql`${table.outcome} in ('processing', 'processed', 'ignored')`
        ),
    ]
);
