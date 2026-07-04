import { sql } from "drizzle-orm";

import { db } from "../db/index.js";

const PADDLE_COIN_SCHEMA_STATEMENTS = [
    `ALTER TYPE "coin_transaction_type" ADD VALUE IF NOT EXISTS 'coin_purchase'`,
    `DO $$ BEGIN
        CREATE TYPE "paddle_coin_order_status" AS ENUM ('pending', 'paid', 'failed', 'cancelled');
    EXCEPTION
        WHEN duplicate_object THEN null;
    END $$`,
    `CREATE TABLE IF NOT EXISTS "paddle_coin_orders" (
        "order_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "user_id" uuid NOT NULL,
        "coin_pack_id" text NOT NULL,
        "coins" integer NOT NULL,
        "amount_minor" integer NOT NULL,
        "currency" text DEFAULT 'USD' NOT NULL,
        "status" "paddle_coin_order_status" DEFAULT 'pending' NOT NULL,
        "idempotency_key" text NOT NULL,
        "provider_transaction_id" text,
        "checkout_url" text,
        "paid_at" timestamp,
        "created_at" timestamp DEFAULT now() NOT NULL,
        "updated_at" timestamp DEFAULT now() NOT NULL,
        CONSTRAINT "paddle_coin_orders_coins_positive" CHECK ("coins" > 0),
        CONSTRAINT "paddle_coin_orders_amount_nonnegative" CHECK ("amount_minor" >= 0),
        CONSTRAINT "paddle_coin_orders_currency_valid" CHECK ("currency" ~ '^[A-Z]{3}$')
    )`,
    `ALTER TABLE "membership_plans" ADD COLUMN IF NOT EXISTS "paddle_price_id" text`,
    `ALTER TABLE "membership_plans" DROP CONSTRAINT IF EXISTS "membership_plans_currency_valid"`,
    `DO $$ BEGIN
        ALTER TABLE "membership_plans"
        ADD CONSTRAINT "membership_plans_currency_valid"
        CHECK ("currency" = 'COIN' OR "currency" ~ '^[A-Z]{3}$');
    EXCEPTION
        WHEN duplicate_object THEN null;
    END $$`,
    `ALTER TABLE "membership_orders" DROP CONSTRAINT IF EXISTS "membership_orders_currency_valid"`,
    `DO $$ BEGIN
        ALTER TABLE "membership_orders"
        ADD CONSTRAINT "membership_orders_currency_valid"
        CHECK ("currency" = 'COIN' OR "currency" ~ '^[A-Z]{3}$');
    EXCEPTION
        WHEN duplicate_object THEN null;
    END $$`,
    `ALTER TABLE "paddle_coin_orders" DROP CONSTRAINT IF EXISTS "paddle_coin_orders_currency_valid"`,
    `DO $$ BEGIN
        ALTER TABLE "paddle_coin_orders"
        ADD CONSTRAINT "paddle_coin_orders_currency_valid"
        CHECK ("currency" ~ '^[A-Z]{3}$');
    EXCEPTION
        WHEN duplicate_object THEN null;
    END $$`,
    `DO $$ BEGIN
        ALTER TABLE "paddle_coin_orders"
        ADD CONSTRAINT "paddle_coin_orders_user_id_users_id_fk"
        FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
    EXCEPTION
        WHEN duplicate_object THEN null;
    END $$`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "paddle_coin_orders_user_idempotency_idx" ON "paddle_coin_orders" USING btree ("user_id", "idempotency_key")`,
    `CREATE UNIQUE INDEX IF NOT EXISTS "paddle_coin_orders_provider_transaction_idx" ON "paddle_coin_orders" USING btree ("provider_transaction_id") WHERE "provider_transaction_id" is not null`,
    `CREATE INDEX IF NOT EXISTS "paddle_coin_orders_user_created_idx" ON "paddle_coin_orders" USING btree ("user_id", "created_at")`,
];

let setupPromise: Promise<void> | null = null;

export const ensurePaddleCoinSchema = () => {
    setupPromise ??= (async () => {
        for (const statement of PADDLE_COIN_SCHEMA_STATEMENTS) {
            await db.execute(sql.raw(statement));
        }
    })();

    return setupPromise;
};
