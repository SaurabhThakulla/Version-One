import { Router } from "express";
import type { Request, Response } from "express";
import { z, ZodError } from "zod";

import { requireBotKey } from "../middleware/bot-key.middleware.js";
import {
    BOT_PURCHASES_MAX_LIMIT,
    listPurchasesSince,
} from "../services/bot-purchases.service.js";

// Read-only feeds for the admin bot. Mounted under /internal/bot, which nginx
// does not expose on the public domain.
export const botRouter = Router();
botRouter.use(requireBotKey);

// The bot polls with the timestamp of the newest purchase it has reported.
// Without a cursor it gets the last day, never the whole history.
const DEFAULT_LOOKBACK_MS = 24 * 60 * 60 * 1000;

export const purchasesQuerySchema = z.object({
    after: z.iso.datetime({ offset: true }).optional(),
    limit: z.coerce.number().int().min(1).max(BOT_PURCHASES_MAX_LIMIT).default(50),
    // Only a bot that knows the "upi_claim" kind asks for it; an older one would
    // announce an unchecked claim as a sale.
    claims: z.literal("1").optional(),
});

botRouter.get("/purchases", async (req: Request, res: Response) => {
    try {
        const query = purchasesQuerySchema.parse(req.query);
        const after = query.after
            ? new Date(query.after)
            : new Date(Date.now() - DEFAULT_LOOKBACK_MS);

        return res.status(200).json({
            success: true,
            purchases: await listPurchasesSince(after, query.limit, { claims: query.claims === "1" }),
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid purchases query" });
        }

        console.error("Failed to list purchases for the bot:", error);
        return res.status(500).json({ success: false, message: "Failed to list purchases" });
    }
});
