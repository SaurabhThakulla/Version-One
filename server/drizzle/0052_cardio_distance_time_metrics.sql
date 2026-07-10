ALTER TABLE "exercise_catalog"
ADD COLUMN IF NOT EXISTS "tracking_type" text DEFAULT 'strength' NOT NULL;
--> statement-breakpoint
ALTER TABLE "workout_sets"
ADD COLUMN IF NOT EXISTS "distance_km" numeric(8, 2) DEFAULT '0' NOT NULL;
--> statement-breakpoint
ALTER TABLE "workout_sets"
ADD COLUMN IF NOT EXISTS "duration_minutes" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "workout_session_sets"
ADD COLUMN IF NOT EXISTS "distance_km" numeric(8, 2) DEFAULT '0' NOT NULL;
--> statement-breakpoint
ALTER TABLE "workout_session_sets"
ADD COLUMN IF NOT EXISTS "duration_minutes" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
UPDATE "exercise_catalog"
SET "tracking_type" = 'cardio',
    "updated_at" = now()
WHERE "slug" IN (
    'treadmill-run',
    'outdoor-run',
    'treadmill-walk',
    'incline-treadmill-walk',
    'power-walk',
    'stationary-bike',
    'spin-bike-sprint',
    'recumbent-bike',
    'elliptical-trainer',
    'stair-climber',
    'rowing-machine',
    'skierg',
    'assault-bike',
    'battle-rope-waves',
    'battle-rope-slams',
    'jump-rope',
    'high-knees',
    'butt-kicks',
    'jumping-jacks',
    'seal-jacks',
    'skater-hops',
    'burpee',
    'squat-thrust',
    'fast-feet',
    'lateral-shuffle',
    'shuttle-run',
    'agility-ladder-run',
    'box-step-overs',
    'step-mill-intervals',
    'cycling-hill-climb',
    'air-bike-intervals',
    'shadow-boxing',
    'heavy-bag-rounds',
    'kickboxing-combos',
    'swimming-freestyle',
    'swimming-breaststroke',
    'water-jogging',
    'hiking',
    'trail-run',
    'rucking',
    'dance-cardio',
    'zumba-cardio',
    'aerobic-step-up',
    'low-impact-march',
    'plyo-jacks',
    'frogger-hops',
    'lateral-bounds',
    'speed-skaters',
    'bear-crawl',
    'treadmill-sprint-intervals'
);
--> statement-breakpoint
UPDATE "exercise_catalog"
SET "tracking_type" = 'strength',
    "updated_at" = now()
WHERE "tracking_type" NOT IN ('strength', 'cardio');
