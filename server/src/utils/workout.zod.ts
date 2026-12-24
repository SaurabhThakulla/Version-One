import { z } from "zod";

const slugSchema = z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

const numericWorkoutValueSchema = z.preprocess(
    (value) => {
        if (typeof value === "string") {
            return Number(value.trim());
        }

        return value;
    },
    z.number().finite().min(0)
);

const percentageSchema = z.number().int().min(1).max(100);
const exerciseInstructionsSchema = z
    .array(z.string().trim().min(1).max(220))
    .max(12);

const hasAtLeastOneField = (fields: string[]) => (data: Record<string, unknown>) =>
    fields.some((field) => data[field] !== undefined);

export const workoutRangeQuerySchema = z.object({
    range: z.enum(["week", "month", "year"]).optional().default("week"),
});

export const muscleGroupSchema = z.object({
    name: z.string().trim().min(1).max(80),
    slug: slugSchema,
    parentSlug: slugSchema.nullable().optional(),
    level: z.enum(["group", "muscle"]).optional().default("group"),
});

export const exerciseCatalogSchema = z.object({
    name: z.string().trim().min(2).max(120),
    slug: slugSchema,
    equipment: z.string().trim().max(80).optional().default(""),
    trackingType: z.enum(["strength", "cardio"]).optional().default("strength"),
    description: z.string().trim().max(500).optional().default(""),
    instructions: exerciseInstructionsSchema.optional().default([]),
});

export const exerciseCatalogUpdateSchema = z.object({
    name: z.string().trim().min(2).max(120).optional(),
    slug: slugSchema.optional(),
    equipment: z.string().trim().max(80).optional(),
    trackingType: z.enum(["strength", "cardio"]).optional(),
    description: z.string().trim().max(500).optional(),
    instructions: exerciseInstructionsSchema.optional(),
}).refine(
    hasAtLeastOneField(["name", "slug", "equipment", "trackingType", "description", "instructions"]),
    {
        message: "At least one catalog exercise field is required",
    }
);

export const exerciseMuscleTargetsSchema = z.object({
    targets: z
        .array(z.object({
            muscleGroupId: z.string().uuid(),
            percentage: percentageSchema,
        }))
        .min(1)
        .max(20)
        .refine(
            (targets) => new Set(targets.map((target) => target.muscleGroupId)).size === targets.length,
            { message: "Muscle targets must be unique" }
        )
        .refine(
            (targets) => targets.reduce((sum, target) => sum + target.percentage, 0) === 100,
            { message: "Muscle target percentages must total 100" }
        ),
});

const clientMutationIdSchema = z.string().trim().min(1).max(200).optional();

export const workoutSplitSchema = z.object({
    /** Makes the create repeatable: a retry gets the row the first attempt made. */
    clientMutationId: clientMutationIdSchema,
    title: z.string().trim().min(2).max(60),
    description: z.string().trim().max(160).optional().default(""),
});

export const workoutSplitUpdateSchema = z.object({
    title: z.string().trim().min(2).max(60).optional(),
    description: z.string().trim().max(160).optional(),
}).refine(
    hasAtLeastOneField(["title", "description"]),
    {
        message: "At least one split field is required",
    }
);

export const workoutExerciseSchema = z.object({
    /** Makes the create repeatable: a retry gets the row the first attempt made. */
    clientMutationId: clientMutationIdSchema,
    exerciseCatalogId: z.string().uuid().nullable().optional(),
    title: z.string().trim().min(2).max(80),
    targetMuscle: z.string().trim().max(60).optional().default(""),
    orderIndex: z.number().int().min(0).optional().default(0),
});

export const workoutExerciseUpdateSchema = z.object({
    exerciseCatalogId: z.string().uuid().nullable().optional(),
    title: z.string().trim().min(2).max(80).optional(),
    targetMuscle: z.string().trim().max(60).optional(),
    orderIndex: z.number().int().min(0).optional(),
}).refine(
    hasAtLeastOneField(["exerciseCatalogId", "title", "targetMuscle", "orderIndex"]),
    {
        message: "At least one exercise field is required",
    }
);

export const workoutSetSchema = z.object({
    /** Makes the create repeatable: a retry gets the row the first attempt made. */
    clientMutationId: clientMutationIdSchema,
    setNumber: z.number().int().min(1),
    reps: z.number().int().min(0).optional().default(0),
    weight: numericWorkoutValueSchema.optional().default(0),
    distanceKm: numericWorkoutValueSchema.optional().default(0),
    durationMinutes: z.number().int().min(0).optional().default(0),
});

export const workoutSetUpdateSchema = z.object({
    setNumber: z.number().int().min(1).optional(),
    reps: z.number().int().min(0).optional(),
    weight: numericWorkoutValueSchema.optional(),
    distanceKm: numericWorkoutValueSchema.optional(),
    durationMinutes: z.number().int().min(0).optional(),
}).refine(
    hasAtLeastOneField(["setNumber", "reps", "weight", "distanceKm", "durationMinutes"]),
    {
        message: "At least one set field is required",
    }
);

export const workoutSessionStartSchema = z.object({
    splitId: z.string().uuid(),
    notes: z.string().trim().max(160).optional().default(""),
    /**
     * When the workout actually began, for a session uploaded after the fact.
     *
     * A workout finished with no connection is only started on the server when
     * the upload runs, which can be days later -- and the activity date, the
     * streak and the daily summary are all derived from the session's start.
     * Without this an offline workout is filed on the day it happened to sync.
     *
     * Client-supplied and therefore clamped, not trusted: see
     * `resolveOfflineStartedAt`.
     */
    startedAt: z.string().datetime({ offset: true }).optional(),
    /**
     * Makes starting a session repeatable.
     *
     * The upload does start-then-finish. If the app dies between the two, the
     * retry used to open a second session and leave the first one active
     * forever. With an id, the retry gets the session it already created.
     */
    clientMutationId: z.string().trim().min(1).max(200).optional(),
});

export const workoutSessionUpdateSchema = z.object({
    status: z.enum(["active", "completed", "cancelled"]).optional(),
    notes: z.string().trim().max(160).optional(),
    durationMinutes: z.number().int().min(0).optional(),
});

const workoutSessionSetFinishSchema = z.object({
    setNumber: z.number().int().min(1),
    reps: z.number().int().min(0).optional().default(0),
    weight: numericWorkoutValueSchema.optional().default(0),
    distanceKm: numericWorkoutValueSchema.optional().default(0),
    durationMinutes: z.number().int().min(0).optional().default(0),
    isCompleted: z.boolean().optional().default(true),
});

const workoutSessionExerciseFinishSchema = z.object({
    workoutExerciseId: z.string().uuid().nullable().optional(),
    exerciseCatalogId: z.string().uuid().nullable().optional(),
    nameSnapshot: z.string().trim().min(1).max(120),
    orderIndex: z.number().int().min(0).optional().default(0),
    sets: z.array(workoutSessionSetFinishSchema).max(50).optional().default([]),
});

export const workoutSessionFinishSchema = z.object({
    clientMutationId: z.string().trim().min(1).max(200).optional(),
    durationMinutes: z.number().int().min(0).optional().default(0),
    caloriesBurned: numericWorkoutValueSchema.optional(),
    notes: z.string().trim().max(500).optional().default(""),
    localDate: z.string().date().optional(),
    completedSetIds: z.array(z.string().uuid()).max(300).optional(),
    exercises: z.array(workoutSessionExerciseFinishSchema).max(80).optional(),
});
