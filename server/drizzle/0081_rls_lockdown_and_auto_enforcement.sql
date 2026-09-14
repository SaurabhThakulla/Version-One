-- Row-level security lockdown, plus automatic enforcement for future tables.
--
-- Why this exists at all: migration 0069 already enabled RLS on the subscription
-- tables and revoked anon/authenticated, yet a live audit found RLS *off* and
-- anon holding INSERT/UPDATE/DELETE on revenuecat_entitlements,
-- revenuecat_webhook_events, free_access_codes and free_access_code_redemptions.
-- Two more tables (ai_text_scans, app_version_requirements) never had RLS at all
-- because they were created by hand from migrations-manual/, which the auto
-- migrator never sees.
--
-- The common thread is that RLS is not part of the schema drizzle diffs, so it
-- silently drifts: a restore from a pre-0069 dump, a table created outside the
-- migrator, or a `CREATE TABLE` in any future migration all leave a public table
-- readable with nothing but the project's anon key. A migration that sets the
-- flag once cannot hold that line. So this file does three things:
--
--   1. installs a re-runnable lockdown routine,
--   2. sweeps every existing table in `public` with it,
--   3. installs an event trigger so every table created from now on is locked
--      down at the moment it is created.
--
-- Safety: this changes no data and no application behaviour. The API connects as
-- `postgres`, which owns all of these tables and has BYPASSRLS, so RLS never
-- applies to it. There is no supabase-js client and no anon key anywhere in this
-- repository -- Supabase is used purely as a Postgres host -- so revoking
-- anon/authenticated removes access that only an attacker was using.
--
-- Deliberately no policies are created. RLS enabled with zero policies denies
-- every non-owner role, which is exactly the intent: these tables are
-- server-only.

-- Locks down a single table: RLS on, and every privilege revoked from the
-- Supabase-managed roles and from PUBLIC.
--
-- Role existence is checked rather than assumed. `anon` and `authenticated` are
-- Supabase's, and a plain local Postgres used for development does not have
-- them; 0069 revoked from them unguarded, which is why it cannot run outside
-- Supabase at all.
CREATE OR REPLACE FUNCTION public.aurax_lock_down_table(target regclass)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    managed_role text;
BEGIN
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', target::text);

    FOREACH managed_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = managed_role) THEN
            EXECUTE format(
                'REVOKE ALL PRIVILEGES ON TABLE %s FROM %I',
                target::text,
                managed_role
            );
        END IF;
    END LOOP;

    EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE %s FROM PUBLIC', target::text);
END;
$$;--> statement-breakpoint

COMMENT ON FUNCTION public.aurax_lock_down_table(regclass) IS
    'Enables RLS on one table and revokes all privileges from anon, authenticated and PUBLIC. Safe to run repeatedly.';--> statement-breakpoint

-- Sweeps every ordinary and partitioned table in `public`.
--
-- Returns the number of tables it touched, so it doubles as the verification
-- step: run it after any manual schema change and it reports what it found.
-- Extension-owned tables are skipped -- an extension's own reference tables are
-- its business, and enabling RLS on them can break the extension.
CREATE OR REPLACE FUNCTION public.aurax_apply_rls_lockdown()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    target regclass;
    locked integer := 0;
BEGIN
    FOR target IN
        SELECT c.oid::regclass
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind IN ('r', 'p')
          AND NOT EXISTS (
              SELECT 1
              FROM pg_depend d
              WHERE d.classid = 'pg_class'::regclass
                AND d.objid = c.oid
                AND d.deptype = 'e'
          )
    LOOP
        PERFORM public.aurax_lock_down_table(target);
        locked := locked + 1;
    END LOOP;

    RETURN locked;
END;
$$;--> statement-breakpoint

COMMENT ON FUNCTION public.aurax_apply_rls_lockdown() IS
    'Locks down every non-extension table in the public schema. Returns how many were processed.';--> statement-breakpoint

-- Fires after any CREATE TABLE and locks the new table down immediately.
--
-- Failures raise a warning rather than an error on purpose: an event trigger
-- that throws blocks the DDL that fired it, so a bug here would break every
-- future migration and every table creation. A warning keeps the database
-- usable, and aurax_apply_rls_lockdown() is the backstop that catches anything
-- this missed.
CREATE OR REPLACE FUNCTION public.aurax_enforce_rls_on_create()
RETURNS event_trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    ddl_command record;
BEGIN
    FOR ddl_command IN SELECT * FROM pg_event_trigger_ddl_commands() LOOP
        CONTINUE WHEN ddl_command.object_type <> 'table';
        CONTINUE WHEN ddl_command.schema_name IS DISTINCT FROM 'public';
        -- An object created as part of CREATE EXTENSION belongs to the
        -- extension, not to us.
        CONTINUE WHEN EXISTS (
            SELECT 1
            FROM pg_depend d
            WHERE d.classid = 'pg_class'::regclass
              AND d.objid = ddl_command.objid
              AND d.deptype = 'e'
        );

        BEGIN
            PERFORM public.aurax_lock_down_table(ddl_command.objid::regclass);
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING 'aurax auto-RLS could not lock down %: %',
                ddl_command.object_identity, SQLERRM;
        END;
    END LOOP;
END;
$$;--> statement-breakpoint

COMMENT ON FUNCTION public.aurax_enforce_rls_on_create() IS
    'Event trigger body: locks down every table created in the public schema.';--> statement-breakpoint

DROP EVENT TRIGGER IF EXISTS aurax_auto_rls;--> statement-breakpoint

CREATE EVENT TRIGGER aurax_auto_rls
    ON ddl_command_end
    WHEN TAG IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
    EXECUTE FUNCTION public.aurax_enforce_rls_on_create();--> statement-breakpoint

-- Bring every table that already exists up to the same standard. This is the
-- statement that actually closes the hole the audit found.
SELECT public.aurax_apply_rls_lockdown();
