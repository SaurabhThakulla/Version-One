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
export const coinPackIdSchema = z
    .string()
    .trim()
    .regex(/^coins_(100|600|1300|4500)$/);

export const coinPackCheckoutSchema = shopIdempotencySchema.extend({
    successUrl: z.string().trim().url().max(500).optional(),
    cancelUrl: z.string().trim().url().max(500).optional(),
}).strict();
export const membershipCheckoutSchema = shopIdempotencySchema.extend({
    successUrl: z.string().trim().url().max(500).optional(),
    cancelUrl: z.string().trim().url().max(500).optional(),
}).strict();

/** A UPI transaction number is always 12 digits. */
export const upiReportSchema = z.object({
    utr: z.string().trim().regex(/^\d{12}$/),
}).strict();
