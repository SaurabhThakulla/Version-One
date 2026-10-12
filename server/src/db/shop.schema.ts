import {
    boolean,
    check,
    date,
    index,
    integer,
    jsonb,
    pgEnum,
    pgTable,
    text,
    timestamp,
    uniqueIndex,
    uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

import { users } from "./schema.js";

export const coinTransactionType = pgEnum("coin_transaction_type", [
    "ad_reward",
    "banner_purchase",
    "frame_purchase",
    "membership_purchase",
    "coin_purchase",
    "refund",
    "admin_adjustment",
    // Buying one extra use of a daily-capped feature once the day's free
    // allowance is spent. See usage-credits.service.ts.
    "scan_unlock",
    // Retired with GPS runs and rides; nothing writes it any more. Kept because
    // Postgres cannot drop a value from an enum in place.
    "activity_start",
]);

export const membershipOrderStatus = pgEnum("membership_order_status", [
    "pending",
    "paid",
    "failed",
    "cancelled",
]);

export const subscriptionStatus = pgEnum("subscription_status", [
    "active",
    "expired",
    "cancelled",
]);

export const paddleCoinOrderStatus = pgEnum("paddle_coin_order_status", [
    "pending",
    "paid",
    "failed",
    "cancelled",
]);

export const userWallets = pgTable(
    "user_wallets",
    {
        userId: uuid("user_id")
            .primaryKey()
            .references(() => users.id, { onDelete: "cascade" }),
        balance: integer("balance").notNull().default(0),
        createdAt: timestamp("created_at").notNull().defaultNow(),
        updatedAt: timestamp("updated_at").notNull().defaultNow(),
    },
    (table) => [
        check("user_wallets_balance_nonnegative", sql`${table.balance} >= 0`),
    ]
);

export const membershipPlans = pgTable(
    "membership_plans",
    {
        id: text("plan_id").primaryKey(),
        title: text("title").notNull(),
        tier: text("tier").notNull().default("premium"),
        priceMinor: integer("price_minor").notNull(),
        currency: text("currency").notNull().default("INR"),
        paddlePriceId: text("paddle_price_id"),
        priceCoins: integer("price_coins").notNull().default(0),
        durationDays: integer("duration_days").notNull(),
        benefits: jsonb("benefits").$type<string[]>().notNull(),
        badge: text("badge"),
        active: boolean("active").notNull().default(true),
        sortOrder: integer("sort_order").notNull().default(0),
        createdAt: timestamp("created_at").notNull().defaultNow(),
        updatedAt: timestamp("updated_at").notNull().defaultNow(),
    },
    (table) => [
        check("membership_plans_price_minor_nonnegative", sql`${table.priceMinor} >= 0`),
        check("membership_plans_price_coins_nonnegative", sql`${table.priceCoins} >= 0`),
        check("membership_plans_duration_positive", sql`${table.durationDays} > 0`),
        check(
            "membership_plans_currency_valid",
            sql`${table.currency} = 'COIN' or ${table.currency} ~ '^[A-Z]{3}$'`
        ),
        check(
            "membership_plans_tier_valid",
            sql`${table.tier} in ('starter', 'premium')`
        ),
    ]
);

export const shopBanners = pgTable(
    "shop_banners",
    {
        id: text("banner_id").primaryKey(),
        title: text("title").notNull(),
        subtitle: text("subtitle").notNull(),
        priceCoins: integer("price_coins").notNull(),
        assetKey: text("asset_key"),
        imageUrl: text("image_url"),
        active: boolean("active").notNull().default(true),
        sortOrder: integer("sort_order").notNull().default(0),
        createdAt: timestamp("created_at").notNull().defaultNow(),
        updatedAt: timestamp("updated_at").notNull().defaultNow(),
    },
    (table) => [
        check("shop_banners_price_positive", sql`${table.priceCoins} > 0`),
    ]
);

export const coinTransactions = pgTable(
    "coin_transactions",
    {
        id: uuid("transaction_id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        type: coinTransactionType("type").notNull(),
        amount: integer("amount").notNull(),
        balanceAfter: integer("balance_after").notNull(),
        referenceId: text("reference_id"),
        idempotencyKey: text("idempotency_key").notNull(),
        createdAt: timestamp("created_at").notNull().defaultNow(),
    },
    (table) => [
        uniqueIndex("coin_transactions_user_idempotency_idx").on(
            table.userId,
            table.idempotencyKey
        ),
        index("coin_transactions_user_created_idx").on(table.userId, table.createdAt),
        check("coin_transactions_amount_nonzero", sql`${table.amount} <> 0`),
        check("coin_transactions_balance_nonnegative", sql`${table.balanceAfter} >= 0`),
    ]
);
export const paddleCoinOrders = pgTable(
    "paddle_coin_orders",
    {
        id: uuid("order_id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        coinPackId: text("coin_pack_id").notNull(),
        coins: integer("coins").notNull(),
        amountMinor: integer("amount_minor").notNull(),
        currency: text("currency").notNull().default("USD"),
        status: paddleCoinOrderStatus("status").notNull().default("pending"),
        idempotencyKey: text("idempotency_key").notNull(),
        providerTransactionId: text("provider_transaction_id"),
        checkoutUrl: text("checkout_url"),
        paidAt: timestamp("paid_at"),
        createdAt: timestamp("created_at").notNull().defaultNow(),
        updatedAt: timestamp("updated_at").notNull().defaultNow(),
    },
    (table) => [
        uniqueIndex("paddle_coin_orders_user_idempotency_idx").on(
            table.userId,
            table.idempotencyKey
        ),
        uniqueIndex("paddle_coin_orders_provider_transaction_idx")
            .on(table.providerTransactionId)
            .where(sql`${table.providerTransactionId} is not null`),
        index("paddle_coin_orders_user_created_idx").on(table.userId, table.createdAt),
        check("paddle_coin_orders_coins_positive", sql`${table.coins} > 0`),
        check("paddle_coin_orders_amount_nonnegative", sql`${table.amountMinor} >= 0`),
        check("paddle_coin_orders_currency_valid", sql`${table.currency} ~ '^[A-Z]{3}$'`),
    ]
);


export const adRewardClaims = pgTable(
    "ad_reward_claims",
    {
        id: uuid("claim_id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        claimDate: date("claim_date").notNull(),
        rewardCoins: integer("reward_coins").notNull(),
        idempotencyKey: text("idempotency_key").notNull(),
        providerTransactionId: text("provider_transaction_id"),
        createdAt: timestamp("created_at").notNull().defaultNow(),
    },
    (table) => [
        uniqueIndex("ad_reward_claims_user_idempotency_idx").on(
            table.userId,
            table.idempotencyKey
        ),
        uniqueIndex("ad_reward_claims_provider_transaction_idx")
            .on(table.providerTransactionId)
            .where(sql`${table.providerTransactionId} is not null`),
        index("ad_reward_claims_user_date_idx").on(table.userId, table.claimDate),
        check("ad_reward_claims_reward_positive", sql`${table.rewardCoins} > 0`),
    ]
);

export const userBanners = pgTable(
    "user_banners",
    {
        id: uuid("user_banner_id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        bannerId: text("banner_id")
            .references(() => shopBanners.id, { onDelete: "restrict" })
            .notNull(),
        purchaseTransactionId: uuid("purchase_transaction_id")
            .references(() => coinTransactions.id, { onDelete: "restrict" })
            .notNull(),
        acquiredAt: timestamp("acquired_at").notNull().defaultNow(),
    },
    (table) => [
        uniqueIndex("user_banners_user_banner_idx").on(table.userId, table.bannerId),
        index("user_banners_user_idx").on(table.userId),
    ]
);

export const membershipOrders = pgTable(
    "membership_orders",
    {
        id: uuid("order_id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        planId: text("plan_id")
            .references(() => membershipPlans.id, { onDelete: "restrict" })
            .notNull(),
        status: membershipOrderStatus("status").notNull().default("pending"),
        amountMinor: integer("amount_minor").notNull(),
        currency: text("currency").notNull(),
        idempotencyKey: text("idempotency_key").notNull(),
        provider: text("provider"),
        providerOrderId: text("provider_order_id"),
        providerPaymentId: text("provider_payment_id"),
        /** Set on orders that came from a recurring Paddle subscription, including
         *  every renewal. Null for one-time and coin-purchased passes. */
        paddleSubscriptionId: text("paddle_subscription_id"),
        createdAt: timestamp("created_at").notNull().defaultNow(),
        updatedAt: timestamp("updated_at").notNull().defaultNow(),
    },
    (table) => [
        uniqueIndex("membership_orders_user_idempotency_idx").on(
            table.userId,
            table.idempotencyKey
        ),
        uniqueIndex("membership_orders_provider_order_idx").on(table.providerOrderId),
        index("membership_orders_user_created_idx").on(table.userId, table.createdAt),
        index("membership_orders_paddle_subscription_idx").on(table.paddleSubscriptionId),
        check("membership_orders_amount_nonnegative", sql`${table.amountMinor} >= 0`),
        check(
            "membership_orders_currency_valid",
            sql`${table.currency} = 'COIN' or ${table.currency} ~ '^[A-Z]{3}$'`
        ),
    ]
);

export const userSubscriptions = pgTable(
    "user_subscriptions",
    {
        id: uuid("subscription_id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        planId: text("plan_id")
            .references(() => membershipPlans.id, { onDelete: "restrict" })
            .notNull(),
        orderId: uuid("order_id")
            .references(() => membershipOrders.id, { onDelete: "restrict" })
            .notNull(),
        status: subscriptionStatus("status").notNull().default("active"),
        startsAt: timestamp("starts_at").notNull(),
        endsAt: timestamp("ends_at").notNull(),
        autoRenew: boolean("auto_renew").notNull().default(false),
        /** The Paddle subscription this access period was bought by, so cancel and
         *  pause events can find it. Null for one-time and coin passes. */
        paddleSubscriptionId: text("paddle_subscription_id"),
        createdAt: timestamp("created_at").notNull().defaultNow(),
        updatedAt: timestamp("updated_at").notNull().defaultNow(),
    },
    (table) => [
        uniqueIndex("user_subscriptions_order_idx").on(table.orderId),
        index("user_subscriptions_user_status_idx").on(table.userId, table.status),
        index("user_subscriptions_paddle_subscription_idx").on(table.paddleSubscriptionId),
        index("user_subscriptions_user_status_ends_idx").on(
            table.userId,
            table.status,
            table.endsAt
        ),
        check("user_subscriptions_dates_valid", sql`${table.endsAt} > ${table.startsAt}`),
    ]
);
