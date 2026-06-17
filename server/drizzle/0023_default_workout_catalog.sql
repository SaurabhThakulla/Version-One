WITH seed_muscles(name, slug, parent_slug, level) AS (
    VALUES
        ('Chest', 'chest', NULL, 'group'),
        ('Back', 'back', NULL, 'group'),
        ('Legs', 'legs', NULL, 'group'),
        ('Shoulders', 'shoulders', NULL, 'group'),
        ('Arms', 'arms', NULL, 'group'),
        ('Core', 'core', NULL, 'group'),
        ('Glutes', 'glutes', NULL, 'group'),
        ('Calves', 'calves', NULL, 'group'),
        ('Biceps', 'biceps', 'arms', 'muscle'),
        ('Triceps', 'triceps', 'arms', 'muscle'),
        ('Hamstrings', 'hamstrings', 'legs', 'muscle'),
        ('Quads', 'quads', 'legs', 'muscle')
)
INSERT INTO "muscle_groups" ("name", "slug", "parent_slug", "level")
SELECT name, slug, parent_slug, level
FROM seed_muscles
ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "parent_slug" = EXCLUDED."parent_slug",
    "level" = EXCLUDED."level",
    "updated_at" = now();
--> statement-breakpoint
WITH seed_exercises(name, slug, equipment) AS (
    VALUES
        ('Bench Press', 'bench-press', 'Barbell'),
        ('Push Up', 'push-up', 'Bodyweight'),
        ('Incline Dumbbell Press', 'incline-dumbbell-press', 'Dumbbells'),
        ('Pull Up', 'pull-up', 'Bodyweight'),
        ('Lat Pulldown', 'lat-pulldown', 'Cable'),
        ('Barbell Row', 'barbell-row', 'Barbell'),
        ('Deadlift', 'deadlift', 'Barbell'),
        ('Back Squat', 'back-squat', 'Barbell'),
        ('Front Squat', 'front-squat', 'Barbell'),
        ('Romanian Deadlift', 'romanian-deadlift', 'Barbell'),
        ('Walking Lunge', 'walking-lunge', 'Dumbbells'),
        ('Leg Press', 'leg-press', 'Machine'),
        ('Shoulder Press', 'shoulder-press', 'Dumbbells'),
        ('Lateral Raise', 'lateral-raise', 'Dumbbells'),
        ('Bicep Curl', 'bicep-curl', 'Dumbbells'),
        ('Tricep Pushdown', 'tricep-pushdown', 'Cable'),
        ('Plank', 'plank', 'Bodyweight'),
        ('Hanging Leg Raise', 'hanging-leg-raise', 'Bodyweight'),
        ('Hip Thrust', 'hip-thrust', 'Barbell'),
        ('Calf Raise', 'calf-raise', 'Machine')
)
INSERT INTO "exercise_catalog" ("name", "slug", "equipment", "created_by")
SELECT name, slug, equipment, NULL
FROM seed_exercises
ON CONFLICT ("slug") DO UPDATE SET
    "name" = EXCLUDED."name",
    "equipment" = EXCLUDED."equipment",
    "updated_at" = now();
--> statement-breakpoint
WITH seed_targets(exercise_slug, muscle_slug, percentage) AS (
    VALUES
        ('bench-press', 'chest', 70),
        ('bench-press', 'shoulders', 15),
        ('bench-press', 'triceps', 15),
        ('push-up', 'chest', 60),
        ('push-up', 'triceps', 25),
        ('push-up', 'shoulders', 15),
        ('incline-dumbbell-press', 'chest', 65),
        ('incline-dumbbell-press', 'shoulders', 25),
        ('incline-dumbbell-press', 'triceps', 10),
        ('pull-up', 'back', 70),
        ('pull-up', 'biceps', 30),
        ('lat-pulldown', 'back', 75),
        ('lat-pulldown', 'biceps', 25),
        ('barbell-row', 'back', 75),
        ('barbell-row', 'biceps', 15),
        ('barbell-row', 'shoulders', 10),
        ('deadlift', 'back', 35),
        ('deadlift', 'glutes', 25),
        ('deadlift', 'hamstrings', 25),
        ('deadlift', 'legs', 15),
        ('back-squat', 'legs', 65),
        ('back-squat', 'glutes', 25),
        ('back-squat', 'core', 10),
        ('front-squat', 'legs', 70),
        ('front-squat', 'core', 20),
        ('front-squat', 'glutes', 10),
        ('romanian-deadlift', 'hamstrings', 45),
        ('romanian-deadlift', 'glutes', 35),
        ('romanian-deadlift', 'back', 20),
        ('walking-lunge', 'legs', 50),
        ('walking-lunge', 'glutes', 30),
        ('walking-lunge', 'core', 20),
        ('leg-press', 'legs', 75),
        ('leg-press', 'glutes', 25),
        ('shoulder-press', 'shoulders', 70),
        ('shoulder-press', 'triceps', 20),
        ('shoulder-press', 'core', 10),
        ('lateral-raise', 'shoulders', 100),
        ('bicep-curl', 'biceps', 85),
        ('bicep-curl', 'arms', 15),
        ('tricep-pushdown', 'triceps', 85),
        ('tricep-pushdown', 'arms', 15),
        ('plank', 'core', 85),
        ('plank', 'shoulders', 15),
        ('hanging-leg-raise', 'core', 90),
        ('hanging-leg-raise', 'arms', 10),
        ('hip-thrust', 'glutes', 80),
        ('hip-thrust', 'hamstrings', 20),
        ('calf-raise', 'calves', 90),
        ('calf-raise', 'legs', 10)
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
