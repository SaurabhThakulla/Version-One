import {
    pgTable,
    pgEnum,
    uuid,
    text,
    timestamp,
    integer,
    boolean,
    jsonb,
    uniqueIndex,
    index,
    numeric,
    date,
} from "drizzle-orm/pg-core";

import { users } from "./schema.js";

/* -------------------- ENUMS -------------------- */

export const workoutSessionStatus = pgEnum("workout_session_status", [
    "active",
    "completed",
    "cancelled",
]);

/* -------------------- MUSCLE TABLES -------------------- */

export const muscleGroups = pgTable("muscle_groups",{
        id: uuid("muscle_group_id").primaryKey().defaultRandom(),
        name: text("name").notNull(),
        slug: text("slug").notNull(),
        parentSlug: text("parent_slug"),
        // group = Chest, Back, Arms, Legs
        // muscle = Biceps, Triceps, Quads
        level: text("level").notNull().default("group"),
        createdAt: timestamp("created_at").notNull().defaultNow(),
        updatedAt: timestamp("updated_at").notNull().defaultNow(),
    },
    (table) => [
        uniqueIndex("muscle_groups_slug_unique").on(table.slug),
        index("muscle_groups_parent_slug_idx").on(table.parentSlug),
    ]
);

export const exerciseCatalog = pgTable( "exercise_catalog",{
        id: uuid("exercise_catalog_id").primaryKey().defaultRandom(),
        name: text("name").notNull(),
        slug: text("slug").notNull(),
        equipment: text("equipment").notNull().default(""),
        trackingType: text("tracking_type").notNull().default("strength"),
        description: text("description").notNull().default(""),
        instructions: jsonb("instructions").$type<string[]>().notNull().default([]),
        workoutGif: text("workout_gif"),
        createdBy: uuid("created_by").references(() => users.id, {
            onDelete: "set null",
        }),
        createdAt: timestamp("created_at").notNull().defaultNow(),
        updatedAt: timestamp("updated_at").notNull().defaultNow(),
    },
    (table) => [
        uniqueIndex("exercise_catalog_slug_unique").on(table.slug),
        index("exercise_catalog_name_idx").on(table.name),
        // Serves the mobile app's incremental catalog sync, which asks for
        // everything edited since the version it already holds.
        index("exercise_catalog_updated_at_idx").on(table.updatedAt),
    ]
);

export const exerciseMuscleTargets = pgTable("exercise_muscle_targets",{
        id: uuid("exercise_muscle_target_id").primaryKey().defaultRandom(),
        exerciseId: uuid("exercise_id")
            .references(() => exerciseCatalog.id, { onDelete: "cascade" })
            .notNull(),
        muscleGroupId: uuid("muscle_group_id")
            .references(() => muscleGroups.id, { onDelete: "cascade" })
            .notNull(),
        // Example:
        // Bench Press -> Chest 70
        // Bench Press -> Shoulders 15
        // Bench Press -> Triceps 15
        percentage: integer("percentage").notNull(),
        createdAt: timestamp("created_at").notNull().defaultNow(),
        updatedAt: timestamp("updated_at").notNull().defaultNow(),
    },
    (table) => [
        uniqueIndex("exercise_muscle_targets_unique").on(
            table.exerciseId,
            table.muscleGroupId
        ),
        index("exercise_muscle_targets_exercise_idx").on(table.exerciseId),
        index("exercise_muscle_targets_muscle_idx").on(table.muscleGroupId),
    ]
);

/* -------------------- USER WORKOUT PLAN TABLES -------------------- */

export const workoutSplits = pgTable("workout_splits", {
    id: uuid("workout_split_id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
        .references(() => users.id, { onDelete: "cascade" })
        .notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const workoutExercises = pgTable("workout_exercises", {
    id: uuid("workout_exercise_id").primaryKey().defaultRandom(),
    splitId: uuid("split_id")
        .references(() => workoutSplits.id, { onDelete: "cascade" })
        .notNull(),
    userId: uuid("user_id")
        .references(() => users.id, { onDelete: "cascade" })
        .notNull(),
    exerciseCatalogId: uuid("exercise_catalog_id").references(
        () => exerciseCatalog.id,
        { onDelete: "set null" }
    ),

    title: text("title").notNull(),
    // fallback for custom exercise
    targetMuscle: text("target_muscle").notNull().default(""),
    orderIndex: integer("order_index").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const workoutSets = pgTable("workout_sets", {
    id: uuid("workout_set_id").primaryKey().defaultRandom(),
    exerciseId: uuid("exercise_id")
        .references(() => workoutExercises.id, { onDelete: "cascade" })
        .notNull(),

    userId: uuid("user_id")
        .references(() => users.id, { onDelete: "cascade" })
        .notNull(),
    setNumber: integer("set_number").notNull(),
    reps: integer("reps").notNull(),
    weight: numeric("weight", {
        precision: 8,
        scale: 2,
    })
        .notNull()
        .default("0"),
    distanceKm: numeric("distance_km", {
        precision: 8,
        scale: 2,
    })
        .notNull()
        .default("0"),
    durationMinutes: integer("duration_minutes").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
});

/* -------------------- ACTUAL WORKOUT SESSION TABLES -------------------- */

export const workoutSessions = pgTable("workout_sessions", {
    id: uuid("workout_session_id").primaryKey().defaultRandom(),
    splitId: uuid("split_id").references(() => workoutSplits.id, {
        onDelete: "set null",
    }),
    userId: uuid("user_id")
        .references(() => users.id, { onDelete: "cascade" })
        .notNull(),
    status: workoutSessionStatus("status").notNull().default("active"),
    notes: text("notes").notNull().default(""),
    durationMinutes: integer("duration_minutes").notNull().default(0),
    caloriesBurned: numeric("calories_burned", {
        precision: 10,
        scale: 2,
    })
        .notNull()
        .default("0"),
    snapshot: jsonb("snapshot"),
    startedAt: timestamp("started_at").notNull().defaultNow(),
    finishedAt: timestamp("finished_at"),
    activityDate: date("activity_date"),
});

export const workoutSessionExercises = pgTable("workout_session_exercises", {
        id: uuid("workout_session_exercise_id").primaryKey().defaultRandom(),
        sessionId: uuid("session_id")
            .references(() => workoutSessions.id, { onDelete: "cascade" })
            .notNull(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        exerciseCatalogId: uuid("exercise_catalog_id").references(
            () => exerciseCatalog.id,
            { onDelete: "set null" }
        ),
        workoutExerciseId: uuid("workout_exercise_id").references(
            () => workoutExercises.id,
            { onDelete: "set null" }
        ),
        nameSnapshot: text("name_snapshot").notNull(),
        orderIndex: integer("order_index").notNull().default(0),
        createdAt: timestamp("created_at").notNull().defaultNow(),
    },
    (table) => [
        index("workout_session_exercises_session_idx").on(table.sessionId),
        index("workout_session_exercises_user_idx").on(table.userId),
    ]
);

export const workoutSessionSets = pgTable(
    "workout_session_sets",
    {
        id: uuid("workout_session_set_id").primaryKey().defaultRandom(),
        sessionExerciseId: uuid("session_exercise_id")
            .references(() => workoutSessionExercises.id, { onDelete: "cascade" })
            .notNull(),
        sessionId: uuid("session_id")
            .references(() => workoutSessions.id, { onDelete: "cascade" })
            .notNull(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        setNumber: integer("set_number").notNull(),
        reps: integer("reps").notNull(),
        weight: numeric("weight", {
            precision: 8,
            scale: 2,
        })
            .notNull()
            .default("0"),
        distanceKm: numeric("distance_km", {
            precision: 8,
            scale: 2,
        })
            .notNull()
            .default("0"),
        durationMinutes: integer("duration_minutes").notNull().default(0),
        isCompleted: boolean("is_completed").notNull().default(true),
        createdAt: timestamp("created_at").notNull().defaultNow(),
    },
    (table) => [
        index("workout_session_sets_session_idx").on(table.sessionId),
        index("workout_session_sets_session_exercise_idx").on(table.sessionExerciseId),
        index("workout_session_sets_user_idx").on(table.userId),
    ]
);

/* -------------------- MUSCLE RESULT TABLE -------------------- */

export const workoutMuscleImpacts = pgTable("workout_muscle_impacts",{
        id: uuid("workout_muscle_impact_id").primaryKey().defaultRandom(),
        sessionId: uuid("session_id")
            .references(() => workoutSessions.id, { onDelete: "cascade" })
            .notNull(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        muscleGroupId: uuid("muscle_group_id")
            .references(() => muscleGroups.id, { onDelete: "cascade" })
            .notNull(),
        muscleNameSnapshot: text("muscle_name_snapshot").notNull(),
        sets: numeric("sets", {
            precision: 8,
            scale: 2,
        })
            .notNull()
            .default("0"),
        reps: numeric("reps", {
            precision: 8,
            scale: 2,
        })
            .notNull()
            .default("0"),
        volume: numeric("volume", {
            precision: 12,
            scale: 2,
        })
            .notNull()
            .default("0"),
        createdAt: timestamp("created_at").notNull().defaultNow(),
    },
    (table) => [
        uniqueIndex("workout_muscle_impacts_session_muscle_unique").on(
            table.sessionId,
            table.muscleGroupId
        ),
        index("workout_muscle_impacts_user_idx").on(table.userId),
        index("workout_muscle_impacts_session_idx").on(table.sessionId),
        index("workout_muscle_impacts_muscle_idx").on(table.muscleGroupId),
    ]
);

/* -------------------- DAILY PROFILE SUMMARY TABLE -------------------- */

export const workoutDailySummaries = pgTable("workout_daily_summaries",{
        id: uuid("workout_daily_summary_id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        summaryDate: date("summary_date").notNull(),
        totalSessions: integer("total_sessions").notNull().default(0),
        totalDurationMinutes: integer("total_duration_minutes").notNull().default(0),
        totalCaloriesBurned: numeric("total_calories_burned", {
            precision: 10,
            scale: 2,
        })
            .notNull()
            .default("0"),
        totalSets: integer("total_sets").notNull().default(0),
        totalReps: integer("total_reps").notNull().default(0),
        totalVolume: numeric("total_volume", {
            precision: 12,
            scale: 2,
        })
            .notNull()
            .default("0"),
        createdAt: timestamp("created_at").notNull().defaultNow(),
        updatedAt: timestamp("updated_at").notNull().defaultNow(),
    },
    (table) => [
        uniqueIndex("workout_daily_summaries_user_date_unique").on(
            table.userId,
            table.summaryDate
        ),
        index("workout_daily_summaries_user_idx").on(table.userId),
        index("workout_daily_summaries_date_idx").on(table.summaryDate),
    ]
);
