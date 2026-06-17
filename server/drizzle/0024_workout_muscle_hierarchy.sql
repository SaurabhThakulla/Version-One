WITH parent_muscles(name, slug) AS (
    VALUES
        ('Chest', 'chest'),
        ('Back', 'back'),
        ('Legs', 'legs'),
        ('Arms', 'arms')
)
INSERT INTO "muscle_groups" ("name", "slug", "parent_slug", "level")
SELECT name, slug, NULL, 'group'
FROM parent_muscles
ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parent_slug" = NULL,
    "level" = 'group',
    "updated_at" = now();
--> statement-breakpoint
WITH child_muscles(name, slug, parent_slug) AS (
    VALUES
        ('Pectorals', 'pectorals', 'chest'),
        ('Upper Chest', 'upper-chest', 'chest'),
        ('Lower Chest', 'lower-chest', 'chest'),
        ('Serratus Anterior', 'serratus-anterior', 'chest'),
        ('Abs', 'abs', 'chest'),
        ('Obliques', 'obliques', 'chest'),
        ('Lats', 'lats', 'back'),
        ('Traps', 'traps', 'back'),
        ('Rhomboids', 'rhomboids', 'back'),
        ('Rear Delts', 'rear-delts', 'back'),
        ('Lower Back', 'lower-back', 'back'),
        ('Quads', 'quads', 'legs'),
        ('Hamstrings', 'hamstrings', 'legs'),
        ('Glutes', 'glutes', 'legs'),
        ('Calves', 'calves', 'legs'),
        ('Adductors', 'adductors', 'legs'),
        ('Abductors', 'abductors', 'legs'),
        ('Hip Flexors', 'hip-flexors', 'legs'),
        ('Shoulders', 'shoulders', 'arms'),
        ('Front Delts', 'front-delts', 'arms'),
        ('Side Delts', 'side-delts', 'arms'),
        ('Biceps', 'biceps', 'arms'),
        ('Triceps', 'triceps', 'arms'),
        ('Forearms', 'forearms', 'arms'),
        ('Core', 'core', 'chest')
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
UPDATE "workout_exercises"
SET "target_muscle" = ''
WHERE "target_muscle" = 'Full Body';
--> statement-breakpoint
WITH seeded_exercises(slug) AS (
    VALUES
        ('bench-press'),
        ('push-up'),
        ('incline-dumbbell-press'),
        ('pull-up'),
        ('lat-pulldown'),
        ('barbell-row'),
        ('deadlift'),
        ('back-squat'),
        ('front-squat'),
        ('romanian-deadlift'),
        ('walking-lunge'),
        ('leg-press'),
        ('shoulder-press'),
        ('lateral-raise'),
        ('bicep-curl'),
        ('tricep-pushdown'),
        ('plank'),
        ('hanging-leg-raise'),
        ('hip-thrust'),
        ('calf-raise')
)
DELETE FROM "exercise_muscle_targets"
USING "exercise_catalog", seeded_exercises
WHERE "exercise_muscle_targets"."exercise_id" = "exercise_catalog"."exercise_catalog_id"
    AND "exercise_catalog"."slug" = seeded_exercises.slug;
--> statement-breakpoint
WITH seed_targets(exercise_slug, muscle_slug, percentage) AS (
    VALUES
        ('bench-press', 'pectorals', 70),
        ('bench-press', 'front-delts', 15),
        ('bench-press', 'triceps', 15),
        ('push-up', 'pectorals', 60),
        ('push-up', 'triceps', 25),
        ('push-up', 'front-delts', 15),
        ('incline-dumbbell-press', 'upper-chest', 65),
        ('incline-dumbbell-press', 'front-delts', 25),
        ('incline-dumbbell-press', 'triceps', 10),
        ('pull-up', 'lats', 70),
        ('pull-up', 'biceps', 30),
        ('lat-pulldown', 'lats', 75),
        ('lat-pulldown', 'biceps', 25),
        ('barbell-row', 'lats', 45),
        ('barbell-row', 'rhomboids', 20),
        ('barbell-row', 'biceps', 15),
        ('barbell-row', 'rear-delts', 10),
        ('barbell-row', 'traps', 10),
        ('deadlift', 'lower-back', 35),
        ('deadlift', 'glutes', 25),
        ('deadlift', 'hamstrings', 25),
        ('deadlift', 'quads', 15),
        ('back-squat', 'quads', 55),
        ('back-squat', 'glutes', 30),
        ('back-squat', 'abs', 15),
        ('front-squat', 'quads', 65),
        ('front-squat', 'abs', 20),
        ('front-squat', 'glutes', 15),
        ('romanian-deadlift', 'hamstrings', 45),
        ('romanian-deadlift', 'glutes', 35),
        ('romanian-deadlift', 'lower-back', 20),
        ('walking-lunge', 'quads', 40),
        ('walking-lunge', 'glutes', 35),
        ('walking-lunge', 'hamstrings', 15),
        ('walking-lunge', 'abs', 10),
        ('leg-press', 'quads', 70),
        ('leg-press', 'glutes', 20),
        ('leg-press', 'hamstrings', 10),
        ('shoulder-press', 'shoulders', 60),
        ('shoulder-press', 'triceps', 25),
        ('shoulder-press', 'front-delts', 15),
        ('lateral-raise', 'side-delts', 85),
        ('lateral-raise', 'traps', 15),
        ('bicep-curl', 'biceps', 85),
        ('bicep-curl', 'forearms', 15),
        ('tricep-pushdown', 'triceps', 90),
        ('tricep-pushdown', 'forearms', 10),
        ('plank', 'abs', 70),
        ('plank', 'obliques', 15),
        ('plank', 'shoulders', 15),
        ('hanging-leg-raise', 'abs', 75),
        ('hanging-leg-raise', 'hip-flexors', 15),
        ('hanging-leg-raise', 'forearms', 10),
        ('hip-thrust', 'glutes', 80),
        ('hip-thrust', 'hamstrings', 20),
        ('calf-raise', 'calves', 100)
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
