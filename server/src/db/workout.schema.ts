import { pgTable, uuid, text, timestamp, integer, boolean, jsonb } from "drizzle-orm/pg-core";
import { users } from "./schema.js";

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
    title: text("title").notNull(),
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
    weight: integer("weight").notNull().default(0),
    completed: boolean("completed").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const workoutSessions = pgTable("workout_sessions", {
    id: uuid("workout_session_id").primaryKey().defaultRandom(),
    splitId: uuid("split_id")
        .references(() => workoutSplits.id, { onDelete: "set null" }),
    userId: uuid("user_id")
        .references(() => users.id, { onDelete: "cascade" })
        .notNull(),
    status: text("status").notNull().default("active"),
    notes: text("notes").notNull().default(""),
    durationMinutes: integer("duration_minutes").notNull().default(0),
    caloriesBurned: integer("calories_burned").notNull().default(0),
    snapshot: jsonb("snapshot"),
    startedAt: timestamp("started_at").notNull().defaultNow(),
    finishedAt: timestamp("finished_at"),
});
