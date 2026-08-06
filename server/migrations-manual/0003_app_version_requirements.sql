-- Force-update gate: one row per platform, holding the minimum app version
-- allowed to launch. Read by GET /app-version/check (public, no auth) and
-- written by the admin CRUD at PATCH /admin/app-version/:platform.
--
-- Run this by hand in the target database (pgAdmin / Supabase SQL editor).
-- IF NOT EXISTS makes it safe to run more than once.

DO $$
BEGIN
    CREATE TYPE "app_platform" AS ENUM ('ios', 'android');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END
$$;

CREATE TABLE IF NOT EXISTS "app_version_requirements" (
    "platform" "app_platform" PRIMARY KEY NOT NULL,
    "minimum_version" text NOT NULL,
    "update_url" text,
    "message" text,
    "updated_at" timestamptz DEFAULT now() NOT NULL
);

-- Seeded at the current shipped version (app.json) so the gate starts
-- permissive - nothing is blocked until an admin raises minimumVersion above
-- what is actually in the stores.
INSERT INTO "app_version_requirements" ("platform", "minimum_version")
VALUES ('ios', '1.0.2'), ('android', '1.0.2')
ON CONFLICT ("platform") DO NOTHING;
