import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { Client } from "pg";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "..", ".env") });

const GROUP_LABELS = {
    chest: "Chest",
    back: "Back",
    legs: "Legs",
    shoulders: "Shoulders",
    arms: "Arms",
    core: "Core",
    "chest-muscle": "Chest",
    lats: "Lats",
    traps: "Traps",
    "lower-back": "Lower Back",
    quads: "Quads",
    hamstrings: "Hamstrings",
    glutes: "Glutes",
    calves: "Calves",
    "front-delts": "Front Delts",
    "side-delts": "Side Delts",
    biceps: "Biceps",
    triceps: "Triceps",
    abs: "Abs",
};

const EXERCISE_GROUPS = {
    chest: [
        ["Bench Press", "Barbell"],
        ["Push Up", "Bodyweight"],
        ["Incline Dumbbell Press", "Dumbbells"],
        ["Barbell Incline Bench Press", "Barbell"],
        ["Barbell Decline Bench Press", "Barbell"],
        ["Dumbbell Bench Press", "Dumbbells"],
        ["Dumbbell Fly", "Dumbbells"],
        ["Cable Fly", "Cable"],
        ["Pec Deck Fly", "Machine"],
        ["Machine Chest Press", "Machine"],
        ["Smith Machine Bench Press", "Smith Machine"],
        ["Smith Machine Incline Press", "Smith Machine"],
        ["Chest Dip", "Bodyweight"],
        ["Incline Cable Fly", "Cable"],
        ["Low Cable Fly", "Cable"],
        ["High Cable Fly", "Cable"],
        ["Dumbbell Pullover", "Dumbbell"],
        ["Landmine Chest Press", "Landmine"],
        ["Plate Press", "Plate"],
        ["Svend Press", "Plate"],
        ["Medicine Ball Push Up", "Medicine Ball"],
        ["Deficit Push Up", "Bodyweight"],
        ["Incline Push Up", "Bodyweight"],
        ["Decline Push Up", "Bodyweight"],
        ["Machine Incline Press", "Machine"],
        ["Single Arm Cable Press", "Cable"],
        ["Single Arm Dumbbell Press", "Dumbbell"],
        ["Floor Press", "Barbell"],
    ],
    back: [
        ["Pull Up", "Bodyweight"],
        ["Lat Pulldown", "Cable"],
        ["Barbell Row", "Barbell"],
        ["Deadlift", "Barbell"],
        ["Seated Cable Row", "Cable"],
        ["Dumbbell Row", "Dumbbell"],
        ["Single Arm Cable Row", "Cable"],
        ["Chest Supported Row", "Machine"],
        ["T Bar Row", "Machine"],
        ["Machine Row", "Machine"],
        ["Smith Machine Row", "Smith Machine"],
        ["Inverted Row", "Bodyweight"],
        ["Neutral Grip Pulldown", "Cable"],
        ["Close Grip Pulldown", "Cable"],
        ["Straight Arm Pulldown", "Cable"],
        ["Assisted Pull Up", "Machine"],
        ["Chin Up", "Bodyweight"],
        ["Wide Grip Pull Up", "Bodyweight"],
        ["Meadows Row", "Landmine"],
        ["Renegade Row", "Dumbbells"],
        ["Face Pull", "Cable"],
        ["Cable Rear Delt Row", "Cable"],
        ["Rack Pull", "Barbell"],
        ["Back Extension", "Machine"],
        ["Hyperextension", "Machine"],
        ["Good Morning", "Barbell"],
        ["Lat Prayer", "Cable"],
        ["Dumbbell Pullover Back", "Dumbbell"],
        ["Shrug", "Dumbbells"],
        ["Barbell Shrug", "Barbell"],
        ["Dumbbell Shrug", "Dumbbells"],
        ["Trap Bar Deadlift", "Trap Bar"],
        ["Cable Row", "Cable"],
        ["Machine Pullover", "Machine"],
    ],
    legs: [
        ["Back Squat", "Barbell"],
        ["Front Squat", "Barbell"],
        ["Romanian Deadlift", "Barbell"],
        ["Walking Lunge", "Dumbbells"],
        ["Leg Press", "Machine"],
        ["Hip Thrust", "Barbell"],
        ["Calf Raise", "Machine"],
        ["Leg Extension", "Machine"],
        ["Seated Leg Curl", "Machine"],
        ["Lying Leg Curl", "Machine"],
        ["Standing Leg Curl", "Machine"],
        ["Bulgarian Split Squat", "Dumbbells"],
        ["Hack Squat", "Machine"],
        ["Smith Machine Squat", "Smith Machine"],
        ["Goblet Squat", "Kettlebell"],
        ["Sumo Squat", "Dumbbell"],
        ["Box Squat", "Barbell"],
        ["Zercher Squat", "Barbell"],
        ["Split Squat", "Dumbbells"],
        ["Reverse Lunge", "Dumbbells"],
        ["Curtsy Lunge", "Dumbbells"],
        ["Step Up", "Dumbbells"],
        ["Dumbbell Step Up", "Dumbbells"],
        ["Glute Bridge", "Barbell"],
        ["Cable Kickback", "Cable"],
        ["Machine Hip Abduction", "Machine"],
        ["Machine Hip Adduction", "Machine"],
        ["Seated Calf Raise", "Machine"],
        ["Standing Calf Raise", "Machine"],
        ["Donkey Calf Raise", "Machine"],
        ["Single Leg Calf Raise", "Bodyweight"],
        ["Sled Push", "Sled"],
        ["Sled Pull", "Sled"],
        ["Trap Bar Deadlift Legs", "Trap Bar"],
        ["Kettlebell Swing", "Kettlebell"],
        ["Cable Pull Through", "Cable"],
        ["Nordic Hamstring Curl", "Bodyweight"],
        ["Glute Ham Raise", "Machine"],
        ["Single Leg Romanian Deadlift", "Dumbbell"],
        ["Belt Squat", "Machine"],
        ["Pendulum Squat", "Machine"],
        ["45 Degree Leg Press", "Machine"],
        ["Smith Machine Calf Raise", "Smith Machine"],
        ["Barbell Hip Thrust", "Barbell"],
    ],
    shoulders: [
        ["Shoulder Press", "Dumbbells"],
        ["Lateral Raise", "Dumbbells"],
        ["Overhead Press", "Barbell"],
        ["Seated Dumbbell Shoulder Press", "Dumbbells"],
        ["Arnold Press", "Dumbbells"],
        ["Machine Shoulder Press", "Machine"],
        ["Smith Machine Shoulder Press", "Smith Machine"],
        ["Landmine Press", "Landmine"],
        ["Push Press", "Barbell"],
        ["Dumbbell Front Raise", "Dumbbells"],
        ["Cable Front Raise", "Cable"],
        ["Plate Front Raise", "Plate"],
        ["Dumbbell Lateral Raise", "Dumbbells"],
        ["Cable Lateral Raise", "Cable"],
        ["Machine Lateral Raise", "Machine"],
        ["Leaning Cable Lateral Raise", "Cable"],
        ["Rear Delt Fly", "Dumbbells"],
        ["Reverse Pec Deck", "Machine"],
        ["Shoulder Face Pull", "Cable"],
        ["Upright Row", "Barbell"],
        ["Cuban Press", "Dumbbells"],
        ["Y Raise", "Dumbbells"],
        ["Scaption Raise", "Dumbbells"],
        ["Single Arm Landmine Press", "Landmine"],
        ["Bus Driver", "Plate"],
        ["Pike Push Up", "Bodyweight"],
    ],
    arms: [
        ["Bicep Curl", "Dumbbells"],
        ["Tricep Pushdown", "Cable"],
        ["Barbell Curl", "Barbell"],
        ["EZ Bar Curl", "EZ Bar"],
        ["Dumbbell Curl", "Dumbbells"],
        ["Alternating Dumbbell Curl", "Dumbbells"],
        ["Hammer Curl", "Dumbbells"],
        ["Incline Dumbbell Curl", "Dumbbells"],
        ["Preacher Curl", "EZ Bar"],
        ["Machine Preacher Curl", "Machine"],
        ["Cable Curl", "Cable"],
        ["Rope Cable Curl", "Cable"],
        ["Concentration Curl", "Dumbbell"],
        ["Spider Curl", "EZ Bar"],
        ["Reverse Curl", "EZ Bar"],
        ["Zottman Curl", "Dumbbells"],
        ["Bayesian Cable Curl", "Cable"],
        ["Drag Curl", "Barbell"],
        ["Close Grip Bench Press", "Barbell"],
        ["Skull Crusher", "EZ Bar"],
        ["EZ Bar Skull Crusher", "EZ Bar"],
        ["Overhead Tricep Extension", "Dumbbell"],
        ["Dumbbell Overhead Extension", "Dumbbell"],
        ["Rope Overhead Extension", "Cable"],
        ["Cable Tricep Extension", "Cable"],
        ["Single Arm Tricep Pushdown", "Cable"],
        ["Reverse Grip Tricep Pushdown", "Cable"],
        ["Bench Dip", "Bodyweight"],
        ["Assisted Dip", "Machine"],
        ["Tricep Kickback", "Dumbbell"],
        ["Machine Tricep Extension", "Machine"],
        ["JM Press", "Barbell"],
        ["Wrist Curl", "Dumbbells"],
        ["Reverse Wrist Curl", "Dumbbells"],
    ],
    core: [
        ["Plank", "Bodyweight"],
        ["Hanging Leg Raise", "Bodyweight"],
        ["Crunch", "Bodyweight"],
        ["Cable Crunch", "Cable"],
        ["Machine Crunch", "Machine"],
        ["Decline Sit Up", "Bench"],
        ["Reverse Crunch", "Bodyweight"],
        ["Bicycle Crunch", "Bodyweight"],
        ["Dead Bug", "Bodyweight"],
        ["Hollow Hold", "Bodyweight"],
        ["Ab Wheel Rollout", "Ab Wheel"],
        ["Stability Ball Rollout", "Stability Ball"],
        ["Russian Twist", "Medicine Ball"],
        ["Cable Woodchop", "Cable"],
        ["Pallof Press", "Cable"],
        ["Side Plank", "Bodyweight"],
        ["Mountain Climber", "Bodyweight"],
        ["Hanging Knee Raise", "Bodyweight"],
        ["Captain Chair Leg Raise", "Machine"],
        ["Toe Touch", "Bodyweight"],
        ["V Up", "Bodyweight"],
        ["Flutter Kick", "Bodyweight"],
        ["Lying Leg Raise", "Bodyweight"],
        ["Dragon Flag", "Bench"],
        ["Farmer Carry", "Dumbbells"],
        ["Suitcase Carry", "Dumbbell"],
        ["Bird Dog", "Bodyweight"],
        ["Plank Shoulder Tap", "Bodyweight"],
        ["Stir The Pot", "Stability Ball"],
        ["Medicine Ball Slam", "Medicine Ball"],
        ["Medicine Ball Sit Up", "Medicine Ball"],
        ["Cable Rotation", "Cable"],
        ["Landmine Rotation", "Landmine"],
        ["Weighted Plank", "Plate"],
    ],
};

function slugify(value) {
    return value
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

function targetEntries(targets) {
    return Object.entries(targets).map(([muscleSlug, percentage]) => ({
        muscleSlug,
        percentage,
    }));
}

function targetsFor(group, name) {
    const normalized = name.toLowerCase();

    if (group === "chest") {
        if (normalized.includes("fly")) return targetEntries({ "chest-muscle": 90, "front-delts": 10 });
        if (normalized.includes("dip") || normalized.includes("push")) {
            return targetEntries({ "chest-muscle": 60, triceps: 25, "front-delts": 15 });
        }
        return targetEntries({ "chest-muscle": 70, "front-delts": 15, triceps: 15 });
    }

    if (group === "back") {
        if (normalized.includes("shrug")) return targetEntries({ traps: 100 });
        if (
            normalized.includes("deadlift") ||
            normalized.includes("rack pull") ||
            normalized.includes("good morning") ||
            normalized.includes("extension") ||
            normalized.includes("hyperextension")
        ) {
            return targetEntries({ "lower-back": 45, glutes: 25, hamstrings: 20, traps: 10 });
        }
        if (normalized.includes("pull") || normalized.includes("chin")) {
            return targetEntries({ lats: 75, biceps: 25 });
        }
        if (normalized.includes("face") || normalized.includes("rear delt")) {
            return targetEntries({ "side-delts": 70, traps: 30 });
        }
        return targetEntries({ lats: 50, traps: 30, biceps: 20 });
    }

    if (group === "legs") {
        if (normalized.includes("calf")) return targetEntries({ calves: 100 });
        if (normalized.includes("extension")) return targetEntries({ quads: 100 });
        if (
            normalized.includes("curl") ||
            normalized.includes("nordic") ||
            normalized.includes("romanian") ||
            normalized.includes("glute ham")
        ) {
            return targetEntries({ hamstrings: 70, glutes: 30 });
        }
        if (
            normalized.includes("hip thrust") ||
            normalized.includes("glute") ||
            normalized.includes("kickback") ||
            normalized.includes("bridge")
        ) {
            return targetEntries({ glutes: 80, hamstrings: 20 });
        }
        if (normalized.includes("adduction") || normalized.includes("abduction")) {
            if (normalized.includes("abduction")) return targetEntries({ glutes: 80, quads: 20 });
            return targetEntries({ quads: 70, glutes: 30 });
        }
        if (normalized.includes("sled")) return targetEntries({ quads: 60, glutes: 25, calves: 15 });
        if (normalized.includes("deadlift") || normalized.includes("swing") || normalized.includes("pull through")) {
            return targetEntries({ hamstrings: 45, glutes: 35, "lower-back": 20 });
        }
        return targetEntries({ quads: 55, glutes: 30, hamstrings: 15 });
    }

    if (group === "shoulders") {
        if (normalized.includes("lateral") || normalized.includes("scaption")) {
            return targetEntries({ "side-delts": 90, traps: 10 });
        }
        if (normalized.includes("front") || normalized.includes("bus driver")) {
            return targetEntries({ "front-delts": 100 });
        }
        if (normalized.includes("rear") || normalized.includes("reverse") || normalized.includes("face pull")) {
            return targetEntries({ "side-delts": 75, traps: 25 });
        }
        if (normalized.includes("upright row")) return targetEntries({ "side-delts": 55, traps: 45 });
        return targetEntries({ "front-delts": 65, triceps: 25, "side-delts": 10 });
    }

    if (group === "arms") {
        if (
            normalized.includes("tricep") ||
            normalized.includes("skull") ||
            normalized.includes("dip") ||
            normalized.includes("jm press") ||
            normalized.includes("close grip")
        ) {
            return targetEntries({ triceps: 100 });
        }
        if (normalized.includes("wrist")) return targetEntries({ forearms: 100 });
        if (normalized.includes("reverse curl")) return targetEntries({ forearms: 70, biceps: 30 });
        if (normalized.includes("hammer") || normalized.includes("zottman")) {
            return targetEntries({ biceps: 65, forearms: 35 });
        }
        return targetEntries({ biceps: 100 });
    }

    if (group === "core") {
        if (
            normalized.includes("twist") ||
            normalized.includes("woodchop") ||
            normalized.includes("rotation") ||
            normalized.includes("side") ||
            normalized.includes("pallof") ||
            normalized.includes("suitcase")
        ) {
            return targetEntries({ abs: 100 });
        }
        if (normalized.includes("carry") || normalized.includes("slam")) {
            return targetEntries({ abs: 100 });
        }
        return targetEntries({ abs: 100 });
    }

    return targetEntries({ [group]: 100 });
}

function descriptionFor(name, group, equipment, targets) {
    const muscles = targets
        .slice(0, 3)
        .map((target) => GROUP_LABELS[target.muscleSlug] ?? target.muscleSlug)
        .join(", ");
    const groupLabel = GROUP_LABELS[group] ?? "Gym";
    return `${name} is a common ${equipment.toLowerCase()} exercise for ${groupLabel.toLowerCase()} training, emphasizing ${muscles}.`;
}

function instructionsFor(group, name, equipment) {
    const normalized = name.toLowerCase();
    const loadCue = equipment === "Bodyweight"
        ? "Set your body position and brace before the first rep."
        : `Set up the ${equipment.toLowerCase()} and choose a load you can control.`;

    if (group === "chest") {
        return [
            loadCue,
            "Set your shoulders down and back with a stable torso.",
            "Press or bring the handles together through a controlled range.",
            "Lower slowly and keep tension on the chest before the next rep.",
        ];
    }

    if (group === "back") {
        return [
            loadCue,
            "Brace your torso and start each rep with your shoulders controlled.",
            "Pull with your elbows while squeezing your back.",
            "Return slowly until the target muscles are stretched.",
        ];
    }

    if (group === "legs") {
        return [
            loadCue,
            "Brace your core and keep your feet planted through the movement.",
            "Move through a comfortable range with knees tracking your toes.",
            "Drive back to the start without bouncing or losing posture.",
        ];
    }

    if (group === "shoulders") {
        return [
            loadCue,
            "Brace your ribs down and keep your neck relaxed.",
            normalized.includes("raise")
                ? "Raise the weight to shoulder height without swinging."
                : "Press or lift the weight with control through the shoulder.",
            "Lower slowly and keep the shoulder muscles under tension.",
        ];
    }

    if (group === "arms") {
        return [
            loadCue,
            "Keep your upper arms controlled and avoid using momentum.",
            "Move through the full comfortable elbow range.",
            "Squeeze at the top, then lower slowly.",
        ];
    }

    return [
        loadCue,
        "Brace your abs and keep breathing controlled.",
        "Move slowly without letting your lower back collapse.",
        "Finish the rep or hold with clean posture.",
    ];
}

const exercises = Object.entries(EXERCISE_GROUPS).flatMap(([group, rows]) =>
    rows.map(([name, equipment]) => {
        const targets = targetsFor(group, name);
        return {
            name,
            slug: slugify(name),
            equipment,
            group,
            targets,
            description: descriptionFor(name, group, equipment, targets),
            instructions: instructionsFor(group, name, equipment),
        };
    })
);

const uniqueSlugs = new Set(exercises.map((exercise) => exercise.slug));
if (exercises.length !== 200 || uniqueSlugs.size !== exercises.length) {
    throw new Error(`Expected 200 unique exercises, got ${exercises.length} rows and ${uniqueSlugs.size} unique slugs.`);
}

for (const exercise of exercises) {
    const total = exercise.targets.reduce((sum, target) => sum + target.percentage, 0);
    if (total !== 100) {
        throw new Error(`${exercise.name} targets total ${total}, expected 100.`);
    }
}

const client = new Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

try {
    await client.query("begin");

    const muscleRows = await client.query("select muscle_group_id, slug from muscle_groups");
    const muscleIdBySlug = new Map(muscleRows.rows.map((row) => [row.slug, row.muscle_group_id]));

    for (const exercise of exercises) {
        const [missingTarget] = exercise.targets.filter((target) => !muscleIdBySlug.has(target.muscleSlug));
        if (missingTarget) {
            throw new Error(`Missing muscle slug "${missingTarget.muscleSlug}" for ${exercise.name}.`);
        }

        const result = await client.query(
            `
                insert into exercise_catalog (name, slug, equipment, description, instructions, created_by)
                values ($1, $2, $3, $4, $5::jsonb, null)
                on conflict (slug) do update set
                    name = excluded.name,
                    equipment = excluded.equipment,
                    description = excluded.description,
                    instructions = excluded.instructions,
                    updated_at = now()
                returning exercise_catalog_id
            `,
            [
                exercise.name,
                exercise.slug,
                exercise.equipment,
                exercise.description,
                JSON.stringify(exercise.instructions),
            ]
        );
        const exerciseId = result.rows[0].exercise_catalog_id;

        await client.query("delete from exercise_muscle_targets where exercise_id = $1", [exerciseId]);

        for (const target of exercise.targets) {
            await client.query(
                `
                    insert into exercise_muscle_targets (exercise_id, muscle_group_id, percentage)
                    values ($1, $2, $3)
                `,
                [exerciseId, muscleIdBySlug.get(target.muscleSlug), target.percentage]
            );
        }
    }

    await client.query("commit");
    console.log(`Seeded ${exercises.length} common workout catalog exercises.`);
} catch (error) {
    await client.query("rollback");
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
} finally {
    await client.end();
}
