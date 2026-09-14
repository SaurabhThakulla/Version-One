import { sql } from "drizzle-orm";
import {
    check,
    date,
    index,
    integer,
    pgEnum,
    pgTable,
    text,
    timestamp,
    uuid,
} from "drizzle-orm/pg-core";

import { users } from "./schema.js";
import { coinTransactions } from "./shop.schema.js";

/**
 * The daily-capped food-logging features a user can buy extra uses of.
 *
 * Kept as an enum rather than free text because the price table, the quota
 * checks and the ledger all key off it -- a typo in any one of them would sell
 * an unlock that no quota check ever reads.
 */
export const aiUsageFeature = pgEnum("ai_usage_feature", [
    "meal_scan",
    "text_scan",
    "barcode_scan",
]);

/**
 * One purchased extra use of a daily-capped feature.
 *
 * Each row raises that user's limit for that feature on that UTC day by one.
 * Adding to the limit rather than marking the row consumed is deliberate: a
 * failed scan already does not count towards `used`, so an unlock bought for a
 * scan that then failed stays spendable for the rest of the day without any
 * extra bookkeeping.
 *
 * Rows are never deleted -- they are the user-facing half of a coin debit, and
 * the matching `coin_transactions` row is immutable.
 */
export const aiUsageUnlocks = pgTable(
    "ai_usage_unlocks",
    {
        id: uuid("unlock_id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        feature: aiUsageFeature("feature").notNull(),
        /**
         * The UTC day the extra use belongs to, matching the window every quota
         * check uses. Stored rather than derived from `createdAt` so a change to
         * the window can never retroactively move an already-sold unlock.
         */
        dayKey: date("day_key").notNull(),
        coinsSpent: integer("coins_spent").notNull(),
        transactionId: uuid("transaction_id")
            .references(() => coinTransactions.id, { onDelete: "restrict" })
            .notNull(),
        createdAt: timestamp("created_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    },
    (table) => [
        index("ai_usage_unlocks_user_day_feature_idx").on(
            table.userId,
            table.dayKey,
            table.feature
        ),
        check("ai_usage_unlocks_coins_positive", sql`${table.coinsSpent} > 0`),
    ]
);

/**
 * One row per barcode lookup, so barcode scanning can be counted per day the
 * way photo and text scans already are.
 *
 * Photo and text scans each had a table to count already; barcode did not,
 * because it had no cap. `source` is recorded because a local-catalogue hit
 * costs nothing while an Open Food Facts round trip does, and separating them
 * later should not need a backfill.
 */
export const barcodeLookups = pgTable(
    "barcode_lookups",
    {
        id: uuid("lookup_id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        barcode: text("barcode").notNull(),
        /** "local" | "open_food_facts" | "miss" */
        source: text("source").notNull(),
        createdAt: timestamp("created_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    },
    (table) => [
        index("barcode_lookups_user_created_idx").on(
            table.userId,
            table.createdAt
        ),
    ]
);
