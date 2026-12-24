import express from "express";
import type { Request, Response } from "express";
import { z, ZodError } from "zod";

import {
    claimAdReward,
    claimXpReward,
    createMembershipOrder,
    applyPaddleSubscriptionLifecycle,
    cancelOwnPaddleSubscription,
    creditPaddleMembershipPurchase,
    creditPaddleCoinPackPurchase,
    getActivePaddleSubscription,
    getMembershipCatalogue,
    getShop,
    processVerifiedAdmobReward,
    purchaseMembershipWithCoins,
    purchaseBanner,
    ShopServiceError,
} from "../../services/shop.service.js";
import {
    createCoinPackCheckout,
    listCoinPacks,
} from "../../services/paddle.service.js";
import {
    AdmobSsvError,
    createAdRewardSession,
    verifyAdmobRewardCallback,
} from "../../services/admob-ssv.service.js";
import {
    coinPackCheckoutSchema,
    coinPackIdSchema,
    membershipCheckoutSchema,
    upiReportSchema,
    shopCatalogIdSchema,
    shopCoinPackIdSchema,
    shopIdempotencySchema,
} from "../../utils/shop.zod.js";
import { watchAdsRateLimiter } from "../../middleware/rateLimiter.js";
import {
    createUpiOrder,
    getUpiOrder,
    reportUpiPayment,
} from "../../services/upi.service.js";
import {
    createPaddleCoinPackCheckout,
    parsePaddleCoinPackPayment,
    parsePaddleMembershipPayment,
    parsePaddleSubscriptionLifecycle,
    PaddleServiceError,
    syncPaddleCoinPackTransaction,
    syncPaddleMembershipTransaction,
} from "../../services/paddle.service.js";
import {
    getProfileFramesShop,
    ProfileCustomizationError,
    purchaseProfileFrame,
} from "../../services/profile-customization.service.js";

export const shopRouter = express.Router();

/**
 * Membership catalogue and checkout, mounted *before* the paywalled /shop
 * router so a signed-in user who has not paid can still buy.
 *
 * Android sells through Paddle, whose checkout needs these server endpoints;
 * iOS goes through the RevenueCat SDK and never calls them. Leaving them
 * behind requirePaidAccess made the Android paywall a dead end -- you were
 * asked to subscribe and then 403'd on the way to paying.
 *
 * Nothing here spends coins, grants entitlements, or reads another user's
 * data: it lists plans and opens/confirms a Paddle transaction for the caller.
 */
export const membershipCheckoutRouter = express.Router();

const profileShopItemIdSchema = z.string().uuid();
const xpRewardLevelSchema = z.coerce.number().int().positive();
const paddleTransactionIdSchema = z
    .string()
    .trim()
    .regex(/^txn_[A-Za-z0-9]+$/);

/**
 * The buyer's IP, so Paddle can price in their local currency.
 *
 * Express only reports the real client address when TRUST_PROXY is configured;
 * behind a proxy without it, req.ip is the proxy's. A wrong or missing IP just
 * means Paddle falls back to each price's base currency, so this stays
 * best-effort rather than throwing. Loopback addresses are dropped because they
 * tell Paddle nothing.
 */
const getCustomerIp = (req: Request) => {
    const ip = req.ip?.replace(/^::ffff:/, "").trim();
    if (!ip || ip === "::1" || ip.startsWith("127.")) return undefined;
    return ip;
};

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

    if (error instanceof ProfileCustomizationError) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message,
        });
    }

    if (error instanceof PaddleServiceError) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message,
        });
    }

    if (error instanceof AdmobSsvError) {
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
        const shop = await getShop(req.userId!.id, {
            customerIp: getCustomerIp(req),
        });
        return res.status(200).json({ success: true, shop });
    } catch (error) {
        return handleShopError(error, res, "Failed to fetch shop");
    }
});

shopRouter.get("/frames", async (req: Request, res: Response) => {
    try {
        const shop = await getProfileFramesShop(req.userId!.id);
        return res.status(200).json({ success: true, ...shop });
    } catch (error) {
        return handleShopError(error, res, "Failed to fetch profile frames");
    }
});

shopRouter.post("/frames/:id/buy", async (req: Request, res: Response) => {
    try {
        const frameId = profileShopItemIdSchema.parse(req.params.id);
        const shop = await purchaseProfileFrame(req.userId!.id, frameId);

        return res.status(200).json({
            success: true,
            message: "Frame unlocked.",
            ...shop,
        });
    } catch (error) {
        return handleShopError(error, res, "Failed to purchase profile frame");
    }
});

shopRouter.post("/rewards/ads/session", (req: Request, res: Response) => {
    try {
        return res.status(200).json({
            success: true,
            ...createAdRewardSession(req.userId!.id),
        });
    } catch (error) {
        return handleShopError(
            error,
            res,
            "Failed to create ad reward session"
        );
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

shopRouter.post("/rewards/xp/:level/claim", async (req: Request, res: Response) => {
    try {
        const level = xpRewardLevelSchema.parse(req.params.level);
        const { idempotencyKey } = shopIdempotencySchema.parse(req.body);
        const shop = await claimXpReward(req.userId!.id, level, idempotencyKey);
        const reward = shop.xpRewards.rewards.find((item) => item.level === level);

        return res.status(200).json({
            success: true,
            message: `You collected ${reward?.rewardCoins ?? 0} coins.`,
            shop,
        });
    } catch (error) {
        return handleShopError(error, res, "Failed to claim Aura reward");
    }
});

export const handleAdmobSsvCallback = async (
    req: Request,
    res: Response
) => {
    try {
        const reward = await verifyAdmobRewardCallback(req.originalUrl);
        await processVerifiedAdmobReward(
            reward.userId,
            reward.transactionId
        );
        return res.status(200).send("OK");
    } catch (error) {
        if (
            error instanceof ShopServiceError &&
            (error.statusCode === 404 || error.statusCode === 409)
        ) {
            return res.status(200).send("OK");
        }

        if (error instanceof AdmobSsvError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
        }

        console.error("Failed to process AdMob reward callback", error);
        return res.status(500).send("Reward callback failed");
    }
};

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

shopRouter.post("/coin-packs/paddle/:transactionId/sync", async (req: Request, res: Response) => {
    try {
        const transactionId = paddleTransactionIdSchema.parse(req.params.transactionId);
        const result = await syncPaddleCoinPackTransaction(req.userId!.id, transactionId);
        const shop = result.payment
            ? await creditPaddleCoinPackPurchase(result.payment)
            : await getShop(req.userId!.id);

        return res.status(200).json({
            success: true,
            credited: Boolean(result.payment),
            alreadyCredited: result.alreadyCredited,
            status: result.status,
            shop,
        });
    } catch (error) {
        return handleShopError(error, res, "Failed to sync coin checkout");
    }
});

shopRouter.post("/coin-packs/:coinPackId/checkout", async (req: Request, res: Response) => {
    try {
        const coinPackId = coinPackIdSchema.parse(req.params.coinPackId);
        const checkoutRequest = coinPackCheckoutSchema.parse(req.body);
        const checkout = await createPaddleCoinPackCheckout({
            userId: req.userId!.id,
            coinPackId,
            ...checkoutRequest,
        });

        if (checkout.mode === "demo" && checkout.demoPayment) {
            const shop = await creditPaddleCoinPackPurchase(checkout.demoPayment);
            return res.status(201).json({ ...checkout, shop });
        }

        return res.status(201).json(checkout);
    } catch (error) {
        return handleShopError(error, res, "Failed to create coin checkout");
    }
});

membershipCheckoutRouter.get("/memberships", async (req: Request, res: Response) => {
    try {
        const catalogue = await getMembershipCatalogue(req.userId!.id, {
            customerIp: getCustomerIp(req),
        });

        return res.status(200).json({ success: true, ...catalogue });
    } catch (error) {
        return handleShopError(error, res, "Failed to load membership plans");
    }
});

/**
 * Cancels the caller's own auto-renewing subscription.
 *
 * On the membership router rather than the paywalled /shop router: someone whose
 * access has lapsed still needs to be able to stop the next charge, and /shop
 * would 403 them.
 */
membershipCheckoutRouter.post("/memberships/subscription/cancel", async (req: Request, res: Response) => {
    try {
        const result = await cancelOwnPaddleSubscription(req.userId!.id);

        return res.status(200).json({
            success: true,
            alreadyCancelled: result.alreadyCancelled,
            accessEndsAt: result.accessEndsAt,
            message: result.alreadyCancelled
                ? "Your subscription is already set to end and will not renew."
                : "Your subscription will not renew. You keep access until the current period ends.",
        });
    } catch (error) {
        return handleShopError(error, res, "Failed to cancel subscription");
    }
});

membershipCheckoutRouter.get("/memberships/subscription", async (req: Request, res: Response) => {
    try {
        const subscription = await getActivePaddleSubscription(req.userId!.id);

        return res.status(200).json({
            success: true,
            subscription: subscription
                ? {
                      planId: subscription.planId,
                      autoRenew: subscription.autoRenew,
                      endsAt: subscription.endsAt,
                      cancellable: subscription.autoRenew,
                  }
                : null,
        });
    } catch (error) {
        return handleShopError(error, res, "Failed to load subscription");
    }
});

membershipCheckoutRouter.post("/memberships/paddle/:transactionId/sync", async (req: Request, res: Response) => {
    try {
        const transactionId = paddleTransactionIdSchema.parse(req.params.transactionId);
        const result = await syncPaddleMembershipTransaction(req.userId!.id, transactionId);
        const shop = result.payment
            ? await creditPaddleMembershipPurchase(result.payment)
            : await getShop(req.userId!.id);

        return res.status(200).json({
            success: true,
            credited: Boolean(result.payment),
            alreadyCredited: result.alreadyCredited,
            status: result.status,
            shop,
        });
    } catch (error) {
        return handleShopError(error, res, "Failed to sync membership checkout");
    }
});
membershipCheckoutRouter.post("/memberships/:planId/orders", async (req: Request, res: Response) => {
    try {
        const planId = shopCatalogIdSchema.parse(req.params.planId);
        const checkoutRequest = membershipCheckoutSchema.parse(req.body);
        const order = await createMembershipOrder(
            req.userId!.id,
            planId,
            checkoutRequest.idempotencyKey,
            {
                successUrl: checkoutRequest.successUrl,
                cancelUrl: checkoutRequest.cancelUrl,
            }
        );

        if (order.mode === "demo" && order.demoPayment) {
            const shop = await creditPaddleMembershipPurchase(order.demoPayment);
            return res.status(201).json({
                success: true,
                message: "Premium membership activated.",
                order,
                checkoutUrl: order.checkoutUrl,
                transactionId: order.transactionId,
                mode: order.mode,
                shop,
            });
        }

        return res.status(201).json({
            success: true,
            message: "Membership checkout created.",
            order,
            checkoutUrl: order.checkoutUrl,
            transactionId: order.transactionId,
            mode: order.mode,
        });
    } catch (error) {
        return handleShopError(error, res, "Failed to create membership checkout");
    }
});

// UPI, for buyers in India. The app decides who sees it from the phone's region;
// nothing here is worth faking, since paying needs an Indian bank account.
membershipCheckoutRouter.post("/memberships/:planId/upi-orders", async (req: Request, res: Response) => {
    try {
        const planId = shopCatalogIdSchema.parse(req.params.planId);
        return res.status(201).json({ success: true, order: await createUpiOrder(req.userId!.id, planId) });
    } catch (error) {
        return handleShopError(error, res, "Failed to start the UPI payment");
    }
});

membershipCheckoutRouter.get("/upi-orders/:orderId", async (req: Request, res: Response) => {
    try {
        const orderId = profileShopItemIdSchema.parse(req.params.orderId);
        return res.status(200).json({ success: true, order: await getUpiOrder(req.userId!.id, orderId) });
    } catch (error) {
        return handleShopError(error, res, "Failed to check the UPI payment");
    }
});

membershipCheckoutRouter.post("/upi-orders/:orderId/report", async (req: Request, res: Response) => {
    try {
        const orderId = profileShopItemIdSchema.parse(req.params.orderId);
        const { utr } = upiReportSchema.parse(req.body);
        return res.status(200).json({ success: true, order: await reportUpiPayment(req.userId!.id, orderId, utr) });
    } catch (error) {
        return handleShopError(error, res, "Failed to save the payment number");
    }
});

shopRouter.post(
    "/memberships/:planId/purchase",
    async (req: Request, res: Response) => {
        try {
            const planId = shopCatalogIdSchema.parse(req.params.planId);
            const { idempotencyKey } = shopIdempotencySchema.parse(req.body);
            const shop = await purchaseMembershipWithCoins(
                req.userId!.id,
                planId,
                idempotencyKey
            );

            return res.status(200).json({
                success: true,
                message: "Premium membership activated with coins.",
                shop,
            });
        } catch (error) {
            return handleShopError(error, res, "Failed to purchase membership");
        }
    }
);

export const handlePaddleWebhook = async (req: Request, res: Response) => {
    try {
        if (!Buffer.isBuffer(req.body)) {
            throw new PaddleServiceError("Paddle webhook raw body was not captured", 500);
        }

        const rawBody = req.body;
        const signature = req.headers["paddle-signature"];
        const coinPayment = await parsePaddleCoinPackPayment(rawBody, signature);

        if (coinPayment) {
            await creditPaddleCoinPackPurchase(coinPayment);
            return res.status(200).json({
                success: true,
                credited: true,
                purchase: "coins",
                coins: coinPayment.coins,
            });
        }

        const membershipPayment = await parsePaddleMembershipPayment(rawBody, signature);
        if (membershipPayment) {
            await creditPaddleMembershipPurchase(membershipPayment);
            return res.status(200).json({
                success: true,
                credited: true,
                purchase: "membership",
                planId: membershipPayment.planId,
                renewal: Boolean(membershipPayment.isRenewal),
            });
        }

        // Cancellations and pauses do not touch access -- see
        // applyPaddleSubscriptionLifecycle -- they only record whether another
        // charge is expected.
        const lifecycle = parsePaddleSubscriptionLifecycle(rawBody, signature);
        if (lifecycle) {
            await applyPaddleSubscriptionLifecycle(lifecycle);
            return res.status(200).json({
                success: true,
                subscription: lifecycle.state,
            });
        }

        return res.status(200).json({ success: true, ignored: true });
    } catch (error) {
        if (error instanceof PaddleServiceError || error instanceof ShopServiceError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message,
            });
        }

        console.error("Failed to process Paddle webhook", error);
        return res.status(500).json({
            success: false,
            message: "Failed to process Paddle webhook",
        });
    }
};
