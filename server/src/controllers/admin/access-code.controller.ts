import type { Request, Response } from "express";
import { z, ZodError } from "zod";

import {
    AccessOverrideConfigurationError,
    FreeAccessServiceError,
    createFreeAccessCode,
    grantFreeAccessOverride,
    listFreeAccessCodes,
    listFreeAccessGrants,
    revokeFreeAccessGrant,
    setFreeAccessCodeActive,
} from "../../services/free-access.service.js";
import { parseUuidParam } from "../../utils/params.zod.js";

const createSchema = z
    .object({
        code: z.string().trim().min(1).max(256).optional(),
        tier: z.enum(["starter", "premium"]),
        expiresAt: z
            .string()
            .datetime({ offset: true })
            .nullable()
            .optional()
            .default(null),
        // Null means unlimited redemptions, which is the default: a code is a
        // shared coupon any number of users can redeem, each getting their own
        // grant at the code's tier. Pass an explicit number to cap it.
        maxUses: z
            .number()
            .int()
            .min(1)
            .max(1_000_000)
            .nullable()
            .optional()
            .default(null),
    })
    .strict();
const listSchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50),
});
// Null expiry means the grant does not lapse on its own -- the usual shape for
// "give this person premium" -- and is the default so the common case needs no
// argument.
const createGrantSchema = z
    .object({
        userId: z.string().uuid(),
        tier: z.enum(["starter", "premium"]),
        expiresAt: z
            .string()
            .datetime({ offset: true })
            .nullable()
            .optional()
            .default(null),
    })
    .strict();
const codeStatusSchema = z.object({ active: z.boolean() }).strict();
const grantStatusSchema = z
    .object({ active: z.literal(false) })
    .strict();

const adminId = (req: Request) => req.userId?.id;
const handleError = (error: unknown, res: Response, context: string) => {
    if (error instanceof ZodError) {
        return res
            .status(400)
            .json({ success: false, message: "Invalid request" });
    }
    if (error instanceof FreeAccessServiceError) {
        const status =
            error.code === "NOT_FOUND"
                ? 404
                : error.code === "CODE_CONFLICT" ||
                    error.code === "CODE_UNAVAILABLE"
                  ? 409
                  : 400;
        return res
            .status(status)
            .json({ success: false, message: error.message });
    }
    if (error instanceof AccessOverrideConfigurationError) {
        return res.status(503).json({
            success: false,
            message: "Access-code service is unavailable",
        });
    }
    console.error(context, error);
    return res.status(500).json({
        success: false,
        message: "Access-code operation failed",
    });
};

export const createAdminAccessCode = async (
    req: Request,
    res: Response
) => {
    try {
        const createdBy = adminId(req);
        if (!createdBy) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }
        const input = createSchema.parse(req.body);
        const created = await createFreeAccessCode(
            {
                ...(input.code === undefined ? {} : { code: input.code }),
                tier: input.tier,
                expiresAt:
                    input.expiresAt === null
                        ? null
                        : new Date(input.expiresAt),
                maxUses: input.maxUses,
            },
            createdBy
        );
        return res.status(201).json({
            success: true,
            code: {
                id: created.id,
                // Returned only from creation. The server stores only its HMAC.
                code: created.code,
                codePrefix: created.codePrefix,
                tier: created.tier,
                expiresAt: created.expiresAt,
                maxUses: created.maxUses,
                usedCount: created.usedCount,
                active: created.active,
                createdAt: created.createdAt,
            },
        });
    } catch (error) {
        return handleError(error, res, "Failed to create access code:");
    }
};

export const getAdminAccessCodes = async (req: Request, res: Response) => {
    try {
        const { page, limit } = listSchema.parse(req.query);
        const codes = await listFreeAccessCodes(limit, (page - 1) * limit);
        return res.status(200).json({
            success: true,
            codes,
            pagination: { page, limit },
        });
    } catch (error) {
        return handleError(error, res, "Failed to list access codes:");
    }
};

export const updateAdminAccessCode = async (
    req: Request<{ id: string }>,
    res: Response
) => {
    try {
        const updatedBy = adminId(req);
        if (!updatedBy) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }
        const id = parseUuidParam(req.params.id);
        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Invalid access-code id",
            });
        }
        const { active } = codeStatusSchema.parse(req.body);
        const code = await setFreeAccessCodeActive(id, active, updatedBy);
        return res.status(200).json({ success: true, code });
    } catch (error) {
        return handleError(error, res, "Failed to update access code:");
    }
};

export const getAdminAccessGrants = async (
    req: Request,
    res: Response
) => {
    try {
        const { page, limit } = listSchema.parse(req.query);
        const grants = await listFreeAccessGrants(
            limit,
            (page - 1) * limit
        );
        return res.status(200).json({
            success: true,
            grants,
            pagination: { page, limit },
        });
    } catch (error) {
        return handleError(error, res, "Failed to list access grants:");
    }
};

/**
 * Grants access to one user with no code involved. The counterpart to
 * updateAdminAccessGrant, which revokes.
 */
export const createAdminAccessGrant = async (
    req: Request,
    res: Response
) => {
    try {
        const grantedBy = adminId(req);
        if (!grantedBy) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }
        const input = createGrantSchema.parse(req.body);
        const { grant, role } = await grantFreeAccessOverride(
            {
                userId: input.userId,
                tier: input.tier,
                expiresAt:
                    input.expiresAt === null
                        ? null
                        : new Date(input.expiresAt),
            },
            grantedBy
        );
        return res.status(201).json({ success: true, grant, role });
    } catch (error) {
        return handleError(error, res, "Failed to create access grant:");
    }
};

export const updateAdminAccessGrant = async (
    req: Request<{ id: string }>,
    res: Response
) => {
    try {
        const revokedBy = adminId(req);
        if (!revokedBy) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }
        const id = parseUuidParam(req.params.id);
        if (!id) {
            return res.status(400).json({
                success: false,
                message: "Invalid access-grant id",
            });
        }
        grantStatusSchema.parse(req.body);
        const grant = await revokeFreeAccessGrant(id, revokedBy);
        return res.status(200).json({ success: true, grant });
    } catch (error) {
        return handleError(error, res, "Failed to revoke access grant:");
    }
};
