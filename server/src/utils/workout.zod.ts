import { z } from "zod";

export const workoutSplitSchema = z.object({
    title: z.string().trim().min(2).max(60),
    description: z.string().trim().max(160).optional().default(""),
});

export const workoutSplitUpdateSchema = workoutSplitSchema.partial().refine(
    (data) => data.title !== undefined || data.description !== undefined,
    {
        message: "At least one split field is required",
    }
);

export const workoutExerciseSchema = z.object({
    title: z.string().trim().min(2).max(80),
    targetMuscle: z.string().trim().max(60).optional().default(""),
    orderIndex: z.number().int().min(0).optional().default(0),
});

export const workoutExerciseUpdateSchema = workoutExerciseSchema.partial().refine(
    (data) => data.title !== undefined || data.targetMuscle !== undefined || data.orderIndex !== undefined,
    {
        message: "At least one exercise field is required",
    }
);

export const workoutSetSchema = z.object({
    setNumber: z.number().int().min(1),
    reps: z.number().int().min(0),
    weight: z.number().int().min(0).optional().default(0),
    completed: z.boolean().optional().default(false),
});

export const workoutSetUpdateSchema = workoutSetSchema.partial().refine(
    (data) =>
        data.setNumber !== undefined ||
        data.reps !== undefined ||
        data.weight !== undefined ||
        data.completed !== undefined,
    {
        message: "At least one set field is required",
    }
);

export const workoutSessionStartSchema = z.object({
    splitId: z.string().uuid(),
    notes: z.string().trim().max(160).optional().default(""),
});

export const workoutSessionUpdateSchema = z.object({
    status: z.string().trim().min(1).optional(),
    notes: z.string().trim().max(160).optional(),
    durationMinutes: z.number().int().min(0).optional(),
});

export const workoutSessionFinishSchema = z.object({
    durationMinutes: z.number().int().min(0).optional().default(0),
    notes: z.string().trim().max(160).optional().default(""),
    completedSetIds: z.array(z.string().uuid()).max(300).optional(),
});
