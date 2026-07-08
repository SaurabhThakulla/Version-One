WITH child_muscles(name, slug, parent_slug) AS (
    VALUES
        ('Adductors', 'adductors', 'legs'),
        ('Abductors', 'abductors', 'legs'),
        ('Hip Flexors', 'hip-flexors', 'legs')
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
WITH seed_targets(exercise_slug, muscle_slug, percentage) AS (
    VALUES
        ('high-knees', 'hip-flexors', 35),
        ('fast-feet', 'hip-flexors', 15),
        ('agility-ladder-run', 'hip-flexors', 20),
        ('lateral-shuffle', 'abductors', 25),
        ('lateral-shuffle', 'adductors', 15),
        ('skater-hops', 'abductors', 15),
        ('kickboxing-combos', 'hip-flexors', 20),
        ('swimming-breaststroke', 'adductors', 20),
        ('water-jogging', 'hip-flexors', 25),
        ('dance-cardio', 'hip-flexors', 15),
        ('zumba-cardio', 'hip-flexors', 15),
        ('low-impact-march', 'hip-flexors', 30),
        ('lateral-bounds', 'abductors', 15),
        ('lateral-bounds', 'adductors', 15),
        ('speed-skaters', 'abductors', 15),
        ('bear-crawl', 'hip-flexors', 5)
)
INSERT INTO "exercise_muscle_targets" ("exercise_id", "muscle_group_id", "percentage")
SELECT
    exercise_catalog."exercise_catalog_id",
    muscle_groups."muscle_group_id",
    seed_targets.percentage
FROM seed_targets
INNER JOIN "exercise_catalog" ON exercise_catalog."slug" = seed_targets.exercise_slug
INNER JOIN "muscle_groups" ON muscle_groups."slug" = seed_targets.muscle_slug
ON CONFLICT ("exercise_id", "muscle_group_id") DO UPDATE SET
    "percentage" = EXCLUDED."percentage",
    "updated_at" = now();
