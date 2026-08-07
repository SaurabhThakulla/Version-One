import { sql } from "drizzle-orm";
import {
    boolean,
    check,
    index,
    integer,
    pgEnum,
    pgTable,
    text,
    timestamp,
    uniqueIndex,
    uuid,
} from "drizzle-orm/pg-core";

import { users } from "./schema.js";

export const freeAccessTier = pgEnum("free_access_tier", [
    "starter",
    "premium",
]);
export const accessOverrideEnvironment = pgEnum(
    "access_override_environment",
    ["SANDBOX", "PRODUCTION"]
);
export const freeAccessGrantSource = pgEnum("free_access_grant_source", [
    "access_code",
    "admin_override",
]);

export const freeAccessCodes = pgTable(
    "free_access_codes",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        codeHash: text("code_hash").notNull(),
        codePrefix: text("code_prefix").notNull(),
        tier: freeAccessTier("tier").notNull(),
        environment: accessOverrideEnvironment("environment").notNull(),
        expiresAt: timestamp("expires_at", { withTimezone: true }),
        maxUses: integer("max_uses"),
        usedCount: integer("used_count").notNull().default(0),
        active: boolean("active").notNull().default(true),
        createdByUserId: uuid("created_by_user_id").references(
            () => users.id,
            { onDelete: "set null" }
        ),
        disabledAt: timestamp("disabled_at", { withTimezone: true }),
        disabledByUserId: uuid("disabled_by_user_id").references(
            () => users.id,
            { onDelete: "set null" }
        ),
        createdAt: timestamp("created_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
        updatedAt: timestamp("updated_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    },
    (table) => [
        uniqueIndex("free_access_codes_environment_hash_unique").on(
            table.environment,
            table.codeHash
        ),
        index("free_access_codes_environment_active_expires_idx").on(
            table.environment,
            table.active,
            table.expiresAt
        ),
        index("free_access_codes_created_at_idx").on(table.createdAt),
        check(
            "free_access_codes_max_uses_positive",
            sql`${table.maxUses} is null or ${table.maxUses} > 0`
        ),
        check(
            "free_access_codes_used_count_valid",
            sql`${table.usedCount} >= 0 and (${table.maxUses} is null or ${table.usedCount} <= ${table.maxUses})`
        ),
        check(
            "free_access_codes_expiry_after_creation",
            sql`${table.expiresAt} is null or ${table.expiresAt} > ${table.createdAt}`
        ),
    ]
);

export const freeAccessCodeRedemptions = pgTable(
    "free_access_code_redemptions",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        codeId: uuid("code_id")
            .references(() => freeAccessCodes.id, { onDelete: "restrict" })
            .notNull(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        environment: accessOverrideEnvironment("environment").notNull(),
        redeemedAt: timestamp("redeemed_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    },
    (table) => [
        uniqueIndex("free_access_redemptions_code_user_unique").on(
            table.codeId,
            table.userId
        ),
        index("free_access_redemptions_user_redeemed_idx").on(
            table.userId,
            table.redeemedAt
        ),
        index("free_access_redemptions_code_redeemed_idx").on(
            table.codeId,
            table.redeemedAt
        ),
    ]
);

export const freeAccessGrants = pgTable(
    "free_access_grants",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        tier: freeAccessTier("tier").notNull(),
        environment: accessOverrideEnvironment("environment").notNull(),
        source: freeAccessGrantSource("source").notNull(),
        sourceCodeId: uuid("source_code_id").references(
            () => freeAccessCodes.id,
            { onDelete: "restrict" }
        ),
        sourceRedemptionId: uuid("source_redemption_id").references(
            () => freeAccessCodeRedemptions.id,
            { onDelete: "restrict" }
        ),
        grantedByUserId: uuid("granted_by_user_id").references(
            () => users.id,
            { onDelete: "set null" }
        ),
        startsAt: timestamp("starts_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
        expiresAt: timestamp("expires_at", { withTimezone: true }),
        active: boolean("active").notNull().default(true),
        revokedAt: timestamp("revoked_at", { withTimezone: true }),
        revokedByUserId: uuid("revoked_by_user_id").references(
            () => users.id,
            { onDelete: "set null" }
        ),
        revocationReason: text("revocation_reason"),
        createdAt: timestamp("created_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
        updatedAt: timestamp("updated_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    },
    (table) => [
        uniqueIndex("free_access_grants_redemption_unique")
            .on(table.sourceRedemptionId)
            .where(sql`${table.sourceRedemptionId} is not null`),
        index("free_access_grants_user_active_expires_idx").on(
            table.userId,
            table.environment,
            table.active,
            table.expiresAt
        ),
        index("free_access_grants_code_idx").on(table.sourceCodeId),
        index("free_access_grants_created_at_idx").on(table.createdAt),
        check(
            "free_access_grants_dates_valid",
            sql`(${table.expiresAt} is null or ${table.expiresAt} > ${table.startsAt}) and (${table.revokedAt} is null or ${table.revokedAt} >= ${table.startsAt})`
        ),
        check(
            "free_access_grants_revocation_state_valid",
            sql`${table.active} or ${table.revokedAt} is not null`
        ),
        check(
            "free_access_grants_source_valid",
            sql`(${table.source} = 'access_code' and ${table.sourceCodeId} is not null and ${table.sourceRedemptionId} is not null) or (${table.source} = 'admin_override' and ${table.sourceCodeId} is null and ${table.sourceRedemptionId} is null)`
        ),
    ]
);
