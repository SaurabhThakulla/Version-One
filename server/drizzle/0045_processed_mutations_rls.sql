ALTER TABLE public.processed_mutations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL PRIVILEGES ON TABLE public.processed_mutations FROM anon, authenticated, PUBLIC;
