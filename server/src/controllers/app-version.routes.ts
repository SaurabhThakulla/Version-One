import { Router } from "express";
import type { Request, Response } from "express";
import { z, ZodError } from "zod";

import { authmiddleware } from "../middleware/auth.middleware.js";
import { requireAdmin } from "../middleware/role.middleware.js";
import {
    adminRateLimiter,
    apiRateLimiter,
    readRateLimiter,
    strictWriteRateLimiter,
} from "../middleware/rateLimiter.js";
import {
    checkAppVersion,
    listVersionRequirements,
    upsertVersionRequirement,
} from "../services/app-version.service.js";

const platformSchema = z.enum(["ios", "android"]);
// Plain dot-separated numeric segments, matching app.json's "1.0.2" - not a
// full semver grammar, since nothing here uses pre-release/build metadata.
const versionSchema = z.string().trim().regex(/^\d+(\.\d+){0,3}$/, "Invalid version");

// Public: no authmiddleware. This runs before login on every launch, so it
// must be reachable for a guest who has never authenticated.
export const appVersionCheckRouter = Router();

const versionCheckQuerySchema = z.object({
    platform: platformSchema,
    version: versionSchema,
});

appVersionCheckRouter.get("/app-version/check", async (req: Request, res: Response) => {
    try {
        const query = versionCheckQuerySchema.parse(req.query);
        const result = await checkAppVersion(query.platform, query.version);

        return res.status(200).json({
            success: true,
            message: "Fetched version requirement",
            data: result,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid platform or version" });
        }

        console.error("Failed to check app version:", error);
        // Fail-open: a broken check must never block app launch on its own.
        // The client treats a non-200 the same way - "no update required".
        return res.status(500).json({ success: false, message: "Failed to check app version" });
    }
});

export const adminAppVersionRouter = Router();
adminAppVersionRouter.use(authmiddleware, requireAdmin, apiRateLimiter, adminRateLimiter);

adminAppVersionRouter.get("/app-version", readRateLimiter, async (_req: Request, res: Response) => {
    try {
        return res.status(200).json({
            success: true,
            message: "Fetched version requirements",
            data: await listVersionRequirements(),
        });
    } catch (error) {
        console.error("Failed to list version requirements:", error);
        return res.status(500).json({ success: false, message: "Failed to list version requirements" });
    }
});

// Turns "" into null so a client can clear the field with an empty string
// without failing the URL check meant for non-empty values.
const nullableUrlSchema = z.preprocess(
    (value) => (value === "" ? null : value),
    z.string().trim().max(500).url().nullable()
).optional();

const updateVersionRequirementSchema = z.object({
    minimumVersion: versionSchema,
    // Send null (or "") to clear updateUrl/message; omit to leave unchanged.
    updateUrl: nullableUrlSchema,
    message: z.string().trim().max(500).nullable().optional(),
});

adminAppVersionRouter.patch(
    "/app-version/:platform",
    strictWriteRateLimiter,
    async (req: Request<{ platform: string }>, res: Response) => {
        try {
            const platform = platformSchema.parse(req.params.platform);
            const parsed = updateVersionRequirementSchema.parse(req.body);

            return res.status(200).json({
                success: true,
                message: "Version requirement updated",
                data: await upsertVersionRequirement(platform, parsed),
            });
        } catch (error) {
            if (error instanceof ZodError) {
                return res.status(400).json({ success: false, message: "Invalid input" });
            }

            console.error("Failed to update version requirement:", error);
            return res.status(500).json({ success: false, message: "Failed to update version requirement" });
        }
    }
);
