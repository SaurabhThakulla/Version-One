import { z } from "zod";

export const shopIdempotencySchema = z.object({
    idempotencyKey: z.string().trim().min(8).max(120),
}).strict();

export const shopCatalogIdSchema = z
    .string()
    .trim()
    .min(1)
    .max(80);

export const shopCoinPackIdSchema = z
    .string()
    .trim()
    .min(1)
    .max(80);

export const coinPackCheckoutSchema = shopIdempotencySchema.extend({
    successUrl: z.string().url().optional(),
    cancelUrl: z.string().url().optional(),
}).strict();
