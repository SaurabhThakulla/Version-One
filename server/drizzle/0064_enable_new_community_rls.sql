ALTER TABLE public.post_comments ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.content_reports ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL PRIVILEGES ON TABLE public.post_comments FROM anon, authenticated, PUBLIC;
--> statement-breakpoint
REVOKE ALL PRIVILEGES ON TABLE public.content_reports FROM anon, authenticated, PUBLIC;
--> statement-breakpoint
REVOKE ALL PRIVILEGES ON TABLE public.user_blocks FROM anon, authenticated, PUBLIC;
