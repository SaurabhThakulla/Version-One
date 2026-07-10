CREATE TABLE "user_follows" (
    "follower_id" uuid NOT NULL,
    "following_id" uuid NOT NULL,
    "created_at" timestamp DEFAULT now() NOT NULL,
    CONSTRAINT "user_follows_follower_id_following_id_pk" PRIMARY KEY("follower_id", "following_id"),
    CONSTRAINT "user_follows_not_self" CHECK ("user_follows"."follower_id" <> "user_follows"."following_id")
);
--> statement-breakpoint
ALTER TABLE "user_follows"
ADD CONSTRAINT "user_follows_follower_id_users_id_fk"
FOREIGN KEY ("follower_id") REFERENCES "public"."users"("id")
ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "user_follows"
ADD CONSTRAINT "user_follows_following_id_users_id_fk"
FOREIGN KEY ("following_id") REFERENCES "public"."users"("id")
ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "user_follows_follower_idx"
ON "user_follows" USING btree ("follower_id");
--> statement-breakpoint
CREATE INDEX "user_follows_following_idx"
ON "user_follows" USING btree ("following_id");
--> statement-breakpoint
ALTER TABLE public.user_follows ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL PRIVILEGES ON TABLE public.user_follows FROM anon, authenticated, PUBLIC;
