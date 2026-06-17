import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { Client } from "pg";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "..", ".env") });

function readArg(name) {
    const index = process.argv.indexOf(`--${name}`);
    if (index === -1) return null;
    return process.argv[index + 1] ?? null;
}

function readArgs(name) {
    const values = [];
    process.argv.forEach((arg, index) => {
        if (arg === `--${name}` && process.argv[index + 1]) {
            values.push(process.argv[index + 1]);
        }
    });
    return values;
}

function slugify(value) {
    return value
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

function parseTargets(values) {
    return values.map((value) => {
        const [slug, percentageText] = value.split("=");
        const percentage = Number(percentageText);

        if (!slug || !Number.isInteger(percentage) || percentage <= 0 || percentage > 100) {
            throw new Error(`Invalid target "${value}". Use muscle-slug=percentage, for example chest=70.`);
        }

        return {
            muscleSlug: slug.trim().toLowerCase(),
            percentage,
        };
    });
}

const name = readArg("name")?.trim();
const slug = readArg("slug")?.trim() || (name ? slugify(name) : "");
const equipment = readArg("equipment")?.trim() ?? "";
const description = readArg("description")?.trim() ?? "";
const instructions = readArgs("step").map((step) => step.trim()).filter(Boolean);
const targets = parseTargets(readArgs("target"));

if (!name || !slug || targets.length === 0) {
    console.error([
        "Usage:",
        "node scripts/add-workout-catalog-entry.mjs --name \"Dumbbell Fly\" --equipment \"Dumbbells\" --description \"A chest isolation movement.\" --step \"Set cables or dumbbells at chest height.\" --step \"Bring hands together with soft elbows.\" --target chest-muscle=80 --target front-delts=20",
        "",
        "Targets must use existing muscle slugs and should add up to 100.",
    ].join("\n"));
    process.exit(1);
}

const targetTotal = targets.reduce((sum, target) => sum + target.percentage, 0);
if (targetTotal !== 100) {
    throw new Error(`Target percentages must add up to 100. Current total: ${targetTotal}.`);
}

const client = new Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

try {
    await client.query("begin");

    const exerciseResult = await client.query(
        `
            insert into exercise_catalog (name, slug, equipment, description, instructions, created_by)
            values ($1, $2, $3, $4, $5::jsonb, null)
            on conflict (slug) do update set
                name = excluded.name,
                equipment = excluded.equipment,
                description = $4,
                instructions = $5::jsonb,
                updated_at = now()
            returning exercise_catalog_id, name, slug, equipment
        `,
        [name, slug, equipment, description, JSON.stringify(instructions)]
    );

    const exercise = exerciseResult.rows[0];
    await client.query(
        "delete from exercise_muscle_targets where exercise_id = $1",
        [exercise.exercise_catalog_id]
    );

    for (const target of targets) {
        const muscleResult = await client.query(
            "select muscle_group_id, name from muscle_groups where slug = $1 limit 1",
            [target.muscleSlug]
        );
        const muscle = muscleResult.rows[0];

        if (!muscle) {
            throw new Error(`Muscle slug not found: ${target.muscleSlug}`);
        }

        await client.query(
            `
                insert into exercise_muscle_targets (exercise_id, muscle_group_id, percentage)
                values ($1, $2, $3)
            `,
            [exercise.exercise_catalog_id, muscle.muscle_group_id, target.percentage]
        );
    }

    await client.query("commit");

    console.log(`Saved workout catalog exercise: ${exercise.name} (${exercise.slug})`);
    console.log(`Equipment: ${exercise.equipment || "None"}`);
    console.log(`Targets: ${targets.map((target) => `${target.muscleSlug}=${target.percentage}`).join(", ")}`);
} catch (error) {
    await client.query("rollback");
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
} finally {
    await client.end();
}
