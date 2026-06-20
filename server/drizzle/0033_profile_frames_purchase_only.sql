DROP INDEX IF EXISTS "profile_frames_required_role_idx";--> statement-breakpoint
ALTER TABLE "profile_frames" DROP COLUMN IF EXISTS "required_role";--> statement-breakpoint
ALTER TABLE "user_profile" DROP CONSTRAINT IF EXISTS "user_profile_active_logo_id_profile_logos_id_fk";--> statement-breakpoint
ALTER TABLE "user_profile" DROP COLUMN IF EXISTS "active_logo_id";--> statement-breakpoint
DROP TABLE IF EXISTS "user_owned_logos";--> statement-breakpoint
DROP TABLE IF EXISTS "profile_logos";
