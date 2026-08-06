-- Close the Supabase Advisor "RLS Disabled in Public" findings on the
-- subscription tables. Supabase exposes every public table through PostgREST to
-- the anon/authenticated roles, so without this a holder of the project's anon
-- key could read or write entitlement state directly and bypass the paywall
-- entirely -- for example by inserting an active premium row into
-- revenuecat_entitlements, or reading the access-code table.
--
-- This mirrors the pattern already applied in 0045, 0053, 0054, 0055 and 0064.
-- The application connects as the table owner, which bypasses RLS, so no
-- server query path changes. Access is intended to be server-only.
ALTER TABLE public.revenuecat_entitlements ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.revenuecat_webhook_events ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.free_access_codes ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.free_access_code_redemptions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.free_access_grants ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL PRIVILEGES ON TABLE public.revenuecat_entitlements FROM anon, authenticated, PUBLIC;
--> statement-breakpoint
REVOKE ALL PRIVILEGES ON TABLE public.revenuecat_webhook_events FROM anon, authenticated, PUBLIC;
--> statement-breakpoint
REVOKE ALL PRIVILEGES ON TABLE public.free_access_codes FROM anon, authenticated, PUBLIC;
--> statement-breakpoint
REVOKE ALL PRIVILEGES ON TABLE public.free_access_code_redemptions FROM anon, authenticated, PUBLIC;
--> statement-breakpoint
REVOKE ALL PRIVILEGES ON TABLE public.free_access_grants FROM anon, authenticated, PUBLIC;
