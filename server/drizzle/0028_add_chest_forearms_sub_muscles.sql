WITH child_muscles(name, slug, parent_slug) AS (
    VALUES
        ('Chest', 'chest-muscle', 'chest'),
        ('Forearms', 'forearms', 'arms')
)
INSERT INTO "muscle_groups" ("name", "slug", "parent_slug", "level")
SELECT name, slug, parent_slug, 'muscle'
FROM child_muscles
ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parent_slug" = EXCLUDED."parent_slug",
    "level" = 'muscle',
    "updated_at" = now();
--> statement-breakpoint
WITH chest_parent AS (
    SELECT "muscle_group_id"
    FROM "muscle_groups"
    WHERE "slug" = 'chest'
),
chest_child AS (
    SELECT "muscle_group_id"
    FROM "muscle_groups"
    WHERE "slug" = 'chest-muscle'
),
existing_chest_targets AS (
    SELECT
        "exercise_muscle_targets"."exercise_id",
        sum("exercise_muscle_targets"."percentage")::int AS "percentage"
    FROM "exercise_muscle_targets"
    INNER JOIN chest_parent
        ON chest_parent."muscle_group_id" = "exercise_muscle_targets"."muscle_group_id"
    GROUP BY "exercise_muscle_targets"."exercise_id"
)
INSERT INTO "exercise_muscle_targets" ("exercise_id", "muscle_group_id", "percentage")
SELECT
    existing_chest_targets."exercise_id",
    chest_child."muscle_group_id",
    existing_chest_targets."percentage"
FROM existing_chest_targets
CROSS JOIN chest_child
ON CONFLICT ("exercise_id", "muscle_group_id") DO UPDATE SET
    "percentage" = EXCLUDED."percentage",
    "updated_at" = now();
--> statement-breakpoint
DELETE FROM "exercise_muscle_targets"
USING "muscle_groups"
WHERE "exercise_muscle_targets"."muscle_group_id" = "muscle_groups"."muscle_group_id"
    AND "muscle_groups"."slug" = 'chest';
