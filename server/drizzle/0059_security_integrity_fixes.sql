ALTER TABLE "users" ADD COLUMN "token_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "password_reset_otps" ADD COLUMN "attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "signup_otps" ADD COLUMN "attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "image_public_id" text;--> statement-breakpoint
ALTER TABLE "user_profile" ADD COLUMN "avatar_public_id" text;--> statement-breakpoint
ALTER TABLE "user_profile" ADD COLUMN "banner_public_id" text;--> statement-breakpoint

CREATE TABLE "password_reset_grants" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "user_id" uuid NOT NULL,
    "token_hash" text NOT NULL,
    "expires_at" timestamp NOT NULL,
    "consumed_at" timestamp,
    "created_at" timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "password_reset_grants_token_hash_unique" UNIQUE("token_hash")
);--> statement-breakpoint

CREATE TABLE "oauth_login_codes" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "user_id" uuid NOT NULL,
    "code_hash" text NOT NULL,
    "expires_at" timestamp NOT NULL,
    "consumed_at" timestamp,
    "created_at" timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "oauth_login_codes_code_hash_unique" UNIQUE("code_hash")
);--> statement-breakpoint

ALTER TABLE "password_reset_grants" ADD CONSTRAINT "password_reset_grants_user_id_users_id_fk"
    FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_login_codes" ADD CONSTRAINT "oauth_login_codes_user_id_users_id_fk"
    FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint

CREATE INDEX "password_reset_grants_user_idx" ON "password_reset_grants" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "password_reset_grants_expires_idx" ON "password_reset_grants" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "oauth_login_codes_user_idx" ON "oauth_login_codes" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "oauth_login_codes_expires_idx" ON "oauth_login_codes" USING btree ("expires_at");--> statement-breakpoint

WITH ranked_votes AS (
    SELECT "id", row_number() OVER (
        PARTITION BY "post_id", "user_id"
        ORDER BY "created_at", "id"
    ) AS duplicate_number
    FROM "post_votes"
)
DELETE FROM "post_votes"
WHERE "id" IN (
    SELECT "id" FROM ranked_votes WHERE duplicate_number > 1
);--> statement-breakpoint

UPDATE "posts" AS post
SET "votes" = vote_count.total
FROM (
    SELECT post_row."id", count(vote."id")::integer AS total
    FROM "posts" AS post_row
    LEFT JOIN "post_votes" AS vote ON vote."post_id" = post_row."id"
    GROUP BY post_row."id"
) AS vote_count
WHERE post."id" = vote_count."id";--> statement-breakpoint

CREATE UNIQUE INDEX "post_votes_post_user_unique" ON "post_votes" USING btree ("post_id", "user_id");--> statement-breakpoint
CREATE INDEX "post_votes_user_idx" ON "post_votes" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_votes_nonnegative" CHECK ("posts"."votes" >= 0);--> statement-breakpoint

ALTER TABLE public.password_reset_grants ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.oauth_login_codes ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL PRIVILEGES ON TABLE public.password_reset_grants FROM PUBLIC;--> statement-breakpoint
REVOKE ALL PRIVILEGES ON TABLE public.oauth_login_codes FROM PUBLIC;
