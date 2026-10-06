-- Mistral joins the meal-scan fallback chain (see meal-scan.service.ts).
ALTER TYPE "public"."meal_scan_provider" ADD VALUE IF NOT EXISTS 'mistral';
