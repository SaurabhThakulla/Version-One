CREATE TYPE "public"."membership_tier" AS ENUM('none', 'starter', 'premium');--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "membership_tier" "membership_tier" DEFAULT 'none' NOT NULL;--> statement-breakpoint
UPDATE "users" AS "u"
SET "membership_tier" = 'premium'
WHERE EXISTS (
    SELECT 1
    FROM "user_subscriptions" AS "s"
    WHERE "s"."user_id" = "u"."id"
      AND "s"."status" = 'active'
      AND "s"."starts_at" <= now()
      AND "s"."ends_at" > now()
)
OR EXISTS (
    SELECT 1
    FROM "revenuecat_entitlements" AS "r"
    WHERE "r"."user_id" = "u"."id"
      AND "r"."entitlement_id" = 'aurax_fit_pro'
      AND "r"."status" = 'active'
      AND "r"."environment" = 'PRODUCTION'
      AND ("r"."expires_at" IS NULL OR "r"."expires_at" > now())
);--> statement-breakpoint
UPDATE "users" AS "u"
SET "membership_tier" = 'starter'
WHERE "u"."membership_tier" = 'none'
  AND EXISTS (
      SELECT 1
      FROM "revenuecat_entitlements" AS "r"
      WHERE "r"."user_id" = "u"."id"
        AND "r"."entitlement_id" = 'aurax_fit_starter'
        AND "r"."status" = 'active'
        AND "r"."environment" = 'PRODUCTION'
        AND ("r"."expires_at" IS NULL OR "r"."expires_at" > now())
  );
