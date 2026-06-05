import express from "express";
import type { Request, Response } from "express";
import { ZodError } from "zod";

import {
    claimAdReward,
    createMembershipOrder,
    getShop,
    purchaseBanner,
    ShopServiceError,
} from "../../services/shop.service.js";
import {
    shopCatalogIdSchema,
    shopIdempotencySchema,
} from "../../utils/shop.zod.js";
import { watchAdsRateLimiter } from "../../middleware/rateLimiter.js";

export const shopRouter = express.Router();

const handleShopError = (error: unknown, res: Response, fallbackMessage: string) => {
    if (error instanceof ZodError) {
        return res.status(400).json({
            success: false,
            message: "Invalid shop request",
        });
    }

    if (error instanceof ShopServiceError) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message,
        });
    }

    console.error(fallbackMessage, error);
    return res.status(500).json({
        success: false,
        message: fallbackMessage,
    });
};

shopRouter.get("/", async (req: Request, res: Response) => {
    try {
        const shop = await getShop(req.userId!.id);
        return res.status(200).json({ success: true, shop });
    } catch (error) {
        return handleShopError(error, res, "Failed to fetch shop");
    }
});

shopRouter.post(
    "/rewards/ads/claim",
    watchAdsRateLimiter,
    async (req: Request, res: Response) => {
        try {
            const { idempotencyKey } = shopIdempotencySchema.parse(req.body);
            const shop = await claimAdReward(req.userId!.id, idempotencyKey);

            return res.status(200).json({
                success: true,
                message: `You earned ${shop.adReward.rewardCoins} coins.`,
                shop,
            });
        } catch (error) {
            return handleShopError(error, res, "Failed to claim ad reward");
        }
    }
);

shopRouter.post("/banners/:bannerId/purchase", async (req: Request, res: Response) => {
    try {
        const bannerId = shopCatalogIdSchema.parse(req.params.bannerId);
        const { idempotencyKey } = shopIdempotencySchema.parse(req.body);
        const shop = await purchaseBanner(req.userId!.id, bannerId, idempotencyKey);

        return res.status(200).json({
            success: true,
            message: "Banner unlocked.",
            shop,
        });
    } catch (error) {
        return handleShopError(error, res, "Failed to purchase banner");
    }
});

shopRouter.post("/memberships/:planId/orders", async (req: Request, res: Response) => {
    try {
        const planId = shopCatalogIdSchema.parse(req.params.planId);
        const { idempotencyKey } = shopIdempotencySchema.parse(req.body);
        const order = await createMembershipOrder(
            req.userId!.id,
            planId,
            idempotencyKey
        );

        return res.status(201).json({
            success: true,
            message: "Membership order created. Payment provider checkout is not configured yet.",
            order,
        });
    } catch (error) {
        return handleShopError(error, res, "Failed to create membership order");
    }
});
