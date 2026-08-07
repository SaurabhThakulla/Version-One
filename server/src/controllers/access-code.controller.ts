import type { Request, Response } from "express";
import { z, ZodError } from "zod";

import {
    AccessOverrideConfigurationError,
    FreeAccessServiceError,
    redeemFreeAccessCode,
} from "../services/free-access.service.js";
import { resolveSubscriptionAccess } from "../services/membership.service.js";

const redeemSchema = z
    .object({ code: z.string().trim().min(1).max(256) })
    .strict();

const serviceErrorResponse = (
    error: FreeAccessServiceError,
    res: Response
) => {
    if (error.code === "ALREADY_REDEEMED") {
        return res
            .status(409)
            .json({ success: false, message: error.message });
    }
    return res
        .status(error.code === "NOT_FOUND" ? 404 : 400)
        .json({ success: false, message: error.message });
};

export const redeemAccessCode = async (req: Request, res: Response) => {
    try {
        const userId = req.userId?.id;
        if (!userId) {
            return res
                .status(401)
                .json({ success: false, message: "Authentication required" });
        }
        const { code } = redeemSchema.parse(req.body);
        const result = await redeemFreeAccessCode(userId, code);
        // Report the resolved access rather than the grant alone. A Starter
        // code redeemed by an admin, or by someone holding a Premium
        // entitlement, must not appear to downgrade the account.
        const access = await resolveSubscriptionAccess(userId);
        return res.status(200).json({
            success: true,
            redeemed: true,
            access: access ?? {
                authorized: true,
                tier: result.grant.tier,
                source: "access_code",
                status: "active",
                expiresAt: result.grant.expiresAt,
                store: null,
                productId: null,
            },
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({
                success: false,
                message: "A valid access code is required",
            });
        }
        if (error instanceof FreeAccessServiceError) {
            return serviceErrorResponse(error, res);
        }
        if (error instanceof AccessOverrideConfigurationError) {
            return res.status(503).json({
                success: false,
                message: "Access-code service is unavailable",
            });
        }
        console.error("Failed to redeem access code:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to redeem access code",
        });
    }
};
