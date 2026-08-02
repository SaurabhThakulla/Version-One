import { Router, type Request, type Response } from "express";

import { authmiddleware } from "../middleware/auth.middleware.js";
import {
    apiRateLimiter,
    readRateLimiter,
    subscriptionRefreshRateLimiter,
} from "../middleware/rateLimiter.js";
import { resolveSubscriptionAccess } from "../services/membership.service.js";
import { refreshRevenueCatSubscriptionProjection } from "../services/revenuecat.service.js";
import type { SubscriptionAccess } from "../services/membership-tier.utils.js";

const sendAuthenticationRequired = (res: Response) =>
    res.status(401).json({
        success: false,
        code: "AUTHENTICATION_REQUIRED",
        message: "Authentication required",
    });

const sendAccessUnavailable = (res: Response) =>
    res.status(503).json({
        success: false,
        code: "SUBSCRIPTION_ACCESS_UNAVAILABLE",
        message: "Unable to verify subscription access",
    });

const sendAccess = (
    res: Response,
    access: SubscriptionAccess,
    extra: Record<string, unknown> = {}
) =>
    res.status(200).json({
        success: true,
        ...extra,
        access: {
            authorized: access.authorized,
            tier: access.tier,
            source: access.source,
            status: access.status,
            expiresAt: access.expiresAt,
            store: access.store,
            productId: access.productId,
        },
    });

/**
 * Returns the server-resolved access projection. This is the only access
 * authority the app trusts: it ignores `users.role`, client claims, and any
 * CustomerInfo the device reports.
 */
export const getSubscriptionAccessState = async (
    req: Request,
    res: Response
) => {
    try {
        const userId = req.userId?.id;
        if (!userId) {
            return sendAuthenticationRequired(res);
        }

        const access = await resolveSubscriptionAccess(userId);
        if (!access) {
            // Valid token but the account no longer exists → treat as an auth
            // failure so the client re-authenticates instead of showing a
            // permanent paywall.
            return sendAuthenticationRequired(res);
        }

        return sendAccess(res, access);
    } catch (error) {
        console.error("Failed to resolve subscription access:", error);
        return sendAccessUnavailable(res);
    }
};

/**
 * Pulls RevenueCat with the server's secret key so purchase and restore
 * converge without waiting for webhook delivery. The pull is best effort: when
 * RevenueCat is unconfigured or unreachable the stored projection is still the
 * authority, so the caller always receives the current verified access state.
 */
export const refreshSubscriptionAccessState = async (
    req: Request,
    res: Response
) => {
    try {
        const userId = req.userId?.id;
        if (!userId) {
            return sendAuthenticationRequired(res);
        }

        let refreshed = false;
        try {
            await refreshRevenueCatSubscriptionProjection(userId);
            refreshed = true;
        } catch (error) {
            console.error(
                "RevenueCat authoritative refresh failed; falling back to the stored projection:",
                error
            );
        }

        const access = await resolveSubscriptionAccess(userId);
        if (!access) {
            return sendAuthenticationRequired(res);
        }

        return sendAccess(res, access, { refreshed });
    } catch (error) {
        console.error("Failed to refresh subscription access:", error);
        return sendAccessUnavailable(res);
    }
};

export const subscriptionRouter = Router();
subscriptionRouter.get(
    "/access",
    authmiddleware,
    apiRateLimiter,
    readRateLimiter,
    getSubscriptionAccessState
);
subscriptionRouter.post(
    "/refresh",
    authmiddleware,
    apiRateLimiter,
    subscriptionRefreshRateLimiter,
    refreshSubscriptionAccessState
);
