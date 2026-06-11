ALTER TYPE "public"."source" ADD VALUE 'open_food_facts';--> statement-breakpoint
CREATE TABLE "food_serving_options" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"food_id" uuid NOT NULL,
	"label" text NOT NULL,
	"quantity" numeric NOT NULL,
	"unit" "serving_unit" NOT NULL,
	"gram_weight" numeric NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "food_storage" ADD COLUMN "img_url" text;--> statement-breakpoint
ALTER TABLE "food_storage" ADD COLUMN "verification_rewarded_at" timestamp;--> statement-breakpoint
ALTER TABLE "food_storage" ADD COLUMN "verification_reward_xp" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "custom_meal_items" ADD COLUMN "serving_option_id" uuid;--> statement-breakpoint
ALTER TABLE "custom_meal_items" ADD COLUMN "calculated_grams" numeric;--> statement-breakpoint
ALTER TABLE "food_diary" ADD COLUMN "serving_option_id" uuid;--> statement-breakpoint
ALTER TABLE "food_diary" ADD COLUMN "calculated_grams" numeric;--> statement-breakpoint
ALTER TABLE "food_serving_options" ADD CONSTRAINT "food_serving_options_food_id_food_storage_food_id_fk" FOREIGN KEY ("food_id") REFERENCES "public"."food_storage"("food_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "foodservingoptions_foodid_idx" ON "food_serving_options" USING btree ("food_id");--> statement-breakpoint
INSERT INTO "food_serving_options" (
	"food_id",
	"label",
	"quantity",
	"unit",
	"gram_weight",
	"is_default"
)
SELECT
	"food_id",
	concat("serving_size", ' ', "serving_unit"::text),
	"serving_size",
	"serving_unit",
	CASE "serving_unit"
		WHEN 'g' THEN "serving_size"
		WHEN 'kg' THEN "serving_size" * 1000
		WHEN 'oz' THEN "serving_size" * 28.349523125
		WHEN 'lb' THEN "serving_size" * 453.59237
	END,
	true
FROM "food_storage"
WHERE "serving_unit" IN ('g', 'kg', 'oz', 'lb');
--> statement-breakpoint
INSERT INTO "food_serving_options" (
	"food_id",
	"label",
	"quantity",
	"unit",
	"gram_weight",
	"is_default"
)
SELECT
	"food_id",
	'100 g',
	100,
	'g',
	100,
	false
FROM "food_storage"
WHERE "serving_unit" IN ('g', 'kg', 'oz', 'lb')
	AND NOT ("serving_unit" = 'g' AND "serving_size" = 100);
--> statement-breakpoint
UPDATE "food_diary"
SET "calculated_grams" = CASE "unit"
	WHEN 'g' THEN "quantity"
	WHEN 'kg' THEN "quantity" * 1000
	WHEN 'oz' THEN "quantity" * 28.349523125
	WHEN 'lb' THEN "quantity" * 453.59237
END
WHERE "unit" IN ('g', 'kg', 'oz', 'lb');
--> statement-breakpoint
UPDATE "custom_meal_items"
SET "calculated_grams" = CASE "unit"
	WHEN 'g' THEN "quantity"
	WHEN 'kg' THEN "quantity" * 1000
	WHEN 'oz' THEN "quantity" * 28.349523125
	WHEN 'lb' THEN "quantity" * 453.59237
END
WHERE "unit" IN ('g', 'kg', 'oz', 'lb');
--> statement-breakpoint
ALTER TABLE "custom_meal_items" ADD CONSTRAINT "custom_meal_items_serving_option_id_food_serving_options_id_fk" FOREIGN KEY ("serving_option_id") REFERENCES "public"."food_serving_options"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_diary" ADD CONSTRAINT "food_diary_serving_option_id_food_serving_options_id_fk" FOREIGN KEY ("serving_option_id") REFERENCES "public"."food_serving_options"("id") ON DELETE set null ON UPDATE no action;
