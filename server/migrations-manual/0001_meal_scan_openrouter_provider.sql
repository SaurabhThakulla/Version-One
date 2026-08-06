-- Adds 'openrouter' to the meal_scan_provider enum.
--
-- Needed by the OpenRouter image-scan fallback in
-- src/services/meal-scan.service.ts: on a successful scan it writes
-- meal_scans.ai_provider = 'openrouter', which fails unless the enum knows
-- that value.
--
-- Run this by hand in the target database (pgAdmin / Supabase SQL editor).
-- IF NOT EXISTS makes it safe to run more than once. Requires PostgreSQL 12+
-- (ADD VALUE inside a transaction). Your local database already has this value.

ALTER TYPE "meal_scan_provider" ADD VALUE IF NOT EXISTS 'openrouter';
