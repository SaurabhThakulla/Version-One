import "dotenv/config";
import { Pool } from "pg";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function exportCatalog() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set");
  }

  const pool = new Pool({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  try {
    console.log("Fetching exercise catalog from PostgreSQL...");
    const { rows: exercises } = await pool.query(
      "SELECT * FROM exercise_catalog ORDER BY name ASC"
    );

    console.log(`Found ${exercises.length} exercises. Fetching muscle targets...`);
    const { rows: targets } = await pool.query(`
      SELECT 
        t.exercise_muscle_target_id AS id,
        t.exercise_id AS "exerciseId",
        t.muscle_group_id AS "muscleGroupId",
        t.percentage,
        m.muscle_group_id AS "mg_id",
        m.name AS "mg_name",
        m.slug AS "mg_slug",
        m.parent_slug AS "mg_parentSlug",
        m.level AS "mg_level"
      FROM exercise_muscle_targets t
      JOIN muscle_groups m ON t.muscle_group_id = m.muscle_group_id
      ORDER BY t.percentage ASC
    `);

    const targetsByExerciseId = new Map();
    for (const t of targets) {
      if (!targetsByExerciseId.has(t.exerciseId)) {
        targetsByExerciseId.set(t.exerciseId, []);
      }
      targetsByExerciseId.get(t.exerciseId).push({
        id: t.id,
        exerciseId: t.exerciseId,
        muscleGroupId: t.muscleGroupId,
        percentage: t.percentage,
        muscleGroup: {
          id: t.mg_id,
          name: t.mg_name,
          slug: t.mg_slug,
          parentSlug: t.mg_parentSlug,
          level: t.mg_level,
        },
      });
    }

    let latestUpdatedAt = null;
    const formattedExercises = exercises.map((ex) => {
      const updatedAtDate = new Date(ex.updated_at);
      if (!latestUpdatedAt || updatedAtDate > latestUpdatedAt) {
        latestUpdatedAt = updatedAtDate;
      }
      return {
        id: ex.exercise_catalog_id,
        name: ex.name,
        slug: ex.slug,
        equipment: ex.equipment || "",
        trackingType: ex.tracking_type || "strength",
        description: ex.description || "",
        instructions: Array.isArray(ex.instructions) ? ex.instructions : [],
        workoutGif: ex.workout_gif || null,
        createdBy: ex.created_by || null,
        createdAt: new Date(ex.created_at).toISOString(),
        updatedAt: updatedAtDate.toISOString(),
        targets: targetsByExerciseId.get(ex.exercise_catalog_id) || [],
      };
    });

    const catalogPayload = {
      version: `${latestUpdatedAt ? latestUpdatedAt.getTime() : 0}-${formattedExercises.length}`,
      itemCount: formattedExercises.length,
      syncedThrough: latestUpdatedAt ? latestUpdatedAt.toISOString() : null,
      exercises: formattedExercises,
    };

    const targetDir = path.resolve(__dirname, "../../client-mobile/src/data");
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    const targetPath = path.join(targetDir, "bundledCatalog.json");
    fs.writeFileSync(targetPath, JSON.stringify(catalogPayload, null, 2), "utf8");

    console.log(`Successfully exported bundled catalog to: ${targetPath}`);
    console.log(`Version: ${catalogPayload.version}`);
    console.log(`Item count: ${catalogPayload.itemCount}`);
    console.log(`File size: ${(fs.statSync(targetPath).size / 1024).toFixed(1)} KB`);
  } finally {
    await pool.end();
  }
}

exportCatalog().catch((err) => {
  console.error("Failed to export catalog bundle:", err);
  process.exit(1);
});
