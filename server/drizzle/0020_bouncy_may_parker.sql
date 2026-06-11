UPDATE "food_diary"
SET "nutrients_snapshot" = "nutrients_snapshot" - 'image'
WHERE "nutrients_snapshot" ? 'image';
--> statement-breakpoint
ALTER TABLE "food_storage" DROP COLUMN "img_url";
