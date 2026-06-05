import { z } from "zod";

export const shopIdempotencySchema = z.object({
    idempotencyKey: z
        .string()
        .trim()
        .min(8)
        .max(120)
        .regex(/^[A-Za-z0-9:_-]+$/),
}).strict();

export const shopCatalogIdSchema = z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
