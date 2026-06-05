import { z } from "zod";

export const shopIdempotencySchema = z.object({
    idempotencyKey: z.string().trim().min(8).max(120),
});

export const shopCatalogIdSchema = z.string().trim().min(1).max(80);
