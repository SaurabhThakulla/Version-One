import express from "express";
import type { Request, Response } from "express";
import { asc, eq } from "drizzle-orm";
import { z, ZodError } from "zod";

import { db } from "../../db/index.js";
import { profileFrames } from "../../db/schema.js";
import {
    CloudinaryUploadError,
    uploadImageToCloudinary,
} from "../../services/cloudinary.service.js";
import { parseUuidParam } from "../../utils/params.zod.js";

export const adminProfileCustomizationRouter = express.Router();

const imagePayloadSchema = {
    image: z.string().trim().min(1).optional(),
    mimeType: z.string().trim().max(100).optional(),
    imageUrl: z.string().trim().url().max(2048).optional(),
};

const createCatalogItemSchema = z
    .object({
        name: z.string().trim().min(2).max(80),
        priceCoins: z.coerce.number().int().min(0).default(0),
        isActive: z.boolean().default(true),
        ...imagePayloadSchema,
    })
    .strict()
    .refine((value) => value.image || value.imageUrl, {
        message: "Image or imageUrl is required",
    });

const updateCatalogItemSchema = z
    .object({
        name: z.string().trim().min(2).max(80).optional(),
        priceCoins: z.coerce.number().int().min(0).optional(),
        isActive: z.boolean().optional(),
        ...imagePayloadSchema,
    })
    .strict()
    .refine(
        (value) =>
            value.name !== undefined ||
            value.priceCoins !== undefined ||
            value.isActive !== undefined ||
            value.image !== undefined ||
            value.imageUrl !== undefined,
        { message: "At least one field is required" }
    );

const handleAdminProfileCustomizationError = (
    error: unknown,
    res: Response,
    fallbackMessage: string
) => {
    if (error instanceof ZodError) {
        return res.status(400).json({
            success: false,
            message: "Invalid profile catalog request",
        });
    }

    if (error instanceof CloudinaryUploadError) {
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

const resolveCatalogImageUrl = async (
    payload: {
        image?: string | undefined;
        mimeType?: string | undefined;
        imageUrl?: string | undefined;
    },
    folder: string
) => {
    if (!payload.image) {
        return payload.imageUrl;
    }

    const upload = await uploadImageToCloudinary({
        image: payload.image,
        mimeType: payload.mimeType,
        folder,
        allowedMimeTypes: ["image/png", "image/webp"],
    });

    return upload.secureUrl;
};

adminProfileCustomizationRouter.get(
    "/profile-frames",
    async (_req: Request, res: Response) => {
        try {
            const frames = await db
                .select()
                .from(profileFrames)
                .orderBy(asc(profileFrames.name));

            return res.status(200).json({ success: true, frames });
        } catch (error) {
            return handleAdminProfileCustomizationError(
                error,
                res,
                "Failed to fetch profile frames"
            );
        }
    }
);

adminProfileCustomizationRouter.post(
    "/profile-frames",
    async (req: Request, res: Response) => {
        try {
            const parsed = createCatalogItemSchema.parse(req.body);
            const imageUrl = await resolveCatalogImageUrl(parsed, "aura/profile-frames");

            const [frame] = await db
                .insert(profileFrames)
                .values({
                    name: parsed.name,
                    imageUrl: imageUrl!,
                    priceCoins: parsed.priceCoins,
                    isActive: parsed.isActive,
                })
                .returning();

            return res.status(201).json({
                success: true,
                message: "Profile frame created",
                frame,
            });
        } catch (error) {
            return handleAdminProfileCustomizationError(
                error,
                res,
                "Failed to create profile frame"
            );
        }
    }
);

adminProfileCustomizationRouter.patch(
    "/profile-frames/:id",
    async (req: Request<{ id: string }>, res: Response) => {
        try {
            const frameId = parseUuidParam(req.params.id);
            if (!frameId) {
                return res.status(400).json({ success: false, message: "Invalid frame id" });
            }

            const parsed = updateCatalogItemSchema.parse(req.body);
            const imageUrl = await resolveCatalogImageUrl(parsed, "aura/profile-frames");
            const updates: {
                name?: string;
                imageUrl?: string;
                priceCoins?: number;
                isActive?: boolean;
                updatedAt: Date;
            } = { updatedAt: new Date() };

            if (parsed.name !== undefined) updates.name = parsed.name;
            if (imageUrl !== undefined) updates.imageUrl = imageUrl;
            if (parsed.priceCoins !== undefined) updates.priceCoins = parsed.priceCoins;
            if (parsed.isActive !== undefined) updates.isActive = parsed.isActive;

            const [frame] = await db
                .update(profileFrames)
                .set(updates)
                .where(eq(profileFrames.id, frameId))
                .returning();

            if (!frame) {
                return res.status(404).json({ success: false, message: "Frame not found" });
            }

            return res.status(200).json({
                success: true,
                message: "Profile frame updated",
                frame,
            });
        } catch (error) {
            return handleAdminProfileCustomizationError(
                error,
                res,
                "Failed to update profile frame"
            );
        }
    }
);

adminProfileCustomizationRouter.delete(
    "/profile-frames/:id",
    async (req: Request<{ id: string }>, res: Response) => {
        try {
            const frameId = parseUuidParam(req.params.id);
            if (!frameId) {
                return res.status(400).json({ success: false, message: "Invalid frame id" });
            }

            const [frame] = await db
                .delete(profileFrames)
                .where(eq(profileFrames.id, frameId))
                .returning({ id: profileFrames.id });

            if (!frame) {
                return res.status(404).json({ success: false, message: "Frame not found" });
            }

            return res.status(200).json({
                success: true,
                message: "Profile frame deleted",
            });
        } catch (error) {
            return handleAdminProfileCustomizationError(
                error,
                res,
                "Failed to delete profile frame"
            );
        }
    }
);
