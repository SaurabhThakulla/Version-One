-- CodeCraft becomes the primary meal-scan provider (see meal-scan.service.ts).
ALTER TYPE "public"."meal_scan_provider" ADD VALUE IF NOT EXISTS 'codecraft';
