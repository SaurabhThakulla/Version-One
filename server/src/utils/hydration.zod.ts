import { z } from "zod";

export const hydrationUpdateSchema = z.object({
    action: z.enum(["increment", "decrement", "increase", "decrease", "add", "remove"]),
});

export const hydrationGoalSchema = z.object({
    goalMl: z.number().int().min(1),
});
