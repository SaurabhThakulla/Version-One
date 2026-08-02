import type { NextFunction, Request, Response } from "express";

import {
    resolveSubscriptionAccess,
} from "../services/membership.service.js";
import {
    type SubscriptionAccess,
} from "../services/membership-tier.utils.js";
import { paidAccessSatisfiesRoute } from "./subscription-access-policy.js";
export {
    HARD_PAYWALL_PROTECTED_PREFIXES,
    isHardPaywallProtectedPath,
} from "./subscription-access-policy.js";

export type SubscriptionAccessResolver = (
    userId: string
) => Promise<SubscriptionAccess | null>;

export const createRequirePaidAccess = (
    resolver: SubscriptionAccessResolver = resolveSubscriptionAccess,
    requiredTier: "starter" | "premium" = "starter"
) => async (req: Request, res: Response, next: NextFunction) => {
    try {
        const userId = req.userId?.id;
        if (!userId) {
            return res.status(401).json({
                success: false,
                code: "AUTHENTICATION_REQUIRED",
                message: "Authentication required",
            });
        }

        const access = await resolver(userId);
        if (!access) {
            return res.status(401).json({
                success: false,
                code: "AUTHENTICATION_REQUIRED",
                message: "Authentication required",
            });
        }

        req.subscriptionAccess = access;
        if (
            !paidAccessSatisfiesRoute(access, requiredTier)
        ) {
            return res.status(403).json({
                success: false,
                code: "SUBSCRIPTION_REQUIRED",
                message:
                    requiredTier === "premium"
                        ? "Premium access is required"
                        : "Starter or Premium access is required",
                access,
            });
        }

        // Existing controllers read this request-scoped compatibility role.
        // It is derived from verified server access, never from a token/client.
        req.userId = {
            id: userId,
            role:
                access.source === "admin"
                    ? "admin"
                    : access.tier === "premium"
                      ? "premium"
                      : "freemium",
        };
        return next();
    } catch (error) {
        console.error("Failed to resolve subscription access:", error);
        return res.status(503).json({
            success: false,
            code: "SUBSCRIPTION_ACCESS_UNAVAILABLE",
            message: "Unable to verify subscription access",
        });
    }
};

export const requirePaidAccess = createRequirePaidAccess();
export const requirePremiumAccess = createRequirePaidAccess(
    resolveSubscriptionAccess,
    "premium"
);
