# Manual migrations

SQL that is applied **by hand** (pgAdmin, Supabase SQL editor, or `psql`) rather
than by the automatic migrator at server boot.

Why: the auto-migrator in `src/db/migrate.ts` runs every listed drizzle migration
against whatever `DATABASE_URL` points to, at every boot. For changes we want to
control per-environment — e.g. apply to a local database now but decide about
Supabase separately — keeping the SQL here, out of `drizzle/` and the journal,
means it never runs automatically anywhere.

Each file is written to be idempotent (safe to run more than once).

| File | What it does |
| ---- | ------------ |
| `0001_meal_scan_openrouter_provider.sql` | Adds `openrouter` to the `meal_scan_provider` enum, so the OpenRouter image-scan fallback can record its provider. |
| `0002_ai_text_scans.sql` | Creates the `ai_text_scans` table that backs the text food scan daily limit (freemium 2 / premium 5). |
| `0003_app_version_requirements.sql` | Creates the `app_version_requirements` table (force-update gate). Seeds both platforms at `1.0.2` (the current shipped version) so nothing is blocked until an admin raises it. |
