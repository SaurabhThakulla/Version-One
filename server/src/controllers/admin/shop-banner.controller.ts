import express from "express";
import type { Request, Response } from "express";
import { asc, eq } from "drizzle-orm";
import { z, ZodError } from "zod";

import { db } from "../../db/index.js";
import { shopBanners } from "../../db/schema.js";
import {
    CloudinaryUploadError,
    uploadImageToCloudinary,
} from "../../services/cloudinary.service.js";
import { shopCatalogIdSchema } from "../../utils/shop.zod.js";

export const adminShopBannerRouter = express.Router();

const imagePayloadSchema = {
    image: z.string().trim().min(1).optional(),
    mimeType: z.string().trim().max(100).optional(),
    imageUrl: z.string().trim().url().max(2048).optional(),
};

const createBannerSchema = z
    .object({
        title: z.string().trim().min(2).max(80),
        subtitle: z.string().trim().min(1).max(160),
        priceCoins: z.coerce.number().int().positive(),
        sortOrder: z.coerce.number().int().min(0).default(0),
        active: z.boolean().default(true),
        ...imagePayloadSchema,
    })
    .strict()
    .refine((value) => value.image || value.imageUrl, {
        message: "Image or imageUrl is required",
    });

const updateBannerSchema = z
    .object({
        title: z.string().trim().min(2).max(80).optional(),
        subtitle: z.string().trim().min(1).max(160).optional(),
        priceCoins: z.coerce.number().int().positive().optional(),
        sortOrder: z.coerce.number().int().min(0).optional(),
        active: z.boolean().optional(),
        ...imagePayloadSchema,
    })
    .strict()
    .refine(
        (value) =>
            value.title !== undefined ||
            value.subtitle !== undefined ||
            value.priceCoins !== undefined ||
            value.sortOrder !== undefined ||
            value.active !== undefined ||
            value.image !== undefined ||
            value.imageUrl !== undefined,
        { message: "At least one field is required" }
    );

const handleAdminBannerError = (
    error: unknown,
    res: Response,
    fallbackMessage: string
) => {
    if (error instanceof ZodError) {
        return res.status(400).json({
            success: false,
            message: "Invalid shop banner request",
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

const resolveBannerImageUrl = async (payload: {
    image?: string | undefined;
    mimeType?: string | undefined;
    imageUrl?: string | undefined;
}) => {
    if (!payload.image) {
        return payload.imageUrl;
    }

    const upload = await uploadImageToCloudinary({
        image: payload.image,
        mimeType: payload.mimeType,
        folder: "aura/shop-banners",
        allowedMimeTypes: ["image/png", "image/webp", "image/jpeg", "image/jpg"],
    });

    return upload.secureUrl;
};

// Builds a kebab-case primary key from the title that satisfies shopCatalogIdSchema,
// then appends -2/-3/... until it is unique among existing banner ids.
const generateBannerId = async (title: string) => {
    const base =
        title
            .toLowerCase()
            .normalize("NFKD")
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 70) || `banner-${Date.now().toString(36)}`;

    const existing = await db
        .select({ id: shopBanners.id })
        .from(shopBanners);
    const taken = new Set(existing.map((row) => row.id));

    if (!taken.has(base)) {
        return base;
    }

    for (let suffix = 2; suffix < 1000; suffix += 1) {
        const candidate = `${base}-${suffix}`.slice(0, 80);
        if (!taken.has(candidate)) {
            return candidate;
        }
    }

    return `${base}-${Date.now().toString(36)}`.slice(0, 80);
};

adminShopBannerRouter.get("/shop-banners", async (_req: Request, res: Response) => {
    try {
        const banners = await db
            .select()
            .from(shopBanners)
            .orderBy(asc(shopBanners.sortOrder), asc(shopBanners.title));

        return res.status(200).json({ success: true, banners });
    } catch (error) {
        return handleAdminBannerError(error, res, "Failed to fetch shop banners");
    }
});

adminShopBannerRouter.post("/shop-banners", async (req: Request, res: Response) => {
    try {
        const parsed = createBannerSchema.parse(req.body);
        const imageUrl = await resolveBannerImageUrl(parsed);
        const id = await generateBannerId(parsed.title);

        const [banner] = await db
            .insert(shopBanners)
            .values({
                id,
                title: parsed.title,
                subtitle: parsed.subtitle,
                priceCoins: parsed.priceCoins,
                sortOrder: parsed.sortOrder,
                active: parsed.active,
                imageUrl: imageUrl ?? null,
            })
            .returning();

        return res.status(201).json({
            success: true,
            message: "Banner created",
            banner,
        });
    } catch (error) {
        return handleAdminBannerError(error, res, "Failed to create shop banner");
    }
});

adminShopBannerRouter.patch(
    "/shop-banners/:id",
    async (req: Request<{ id: string }>, res: Response) => {
        try {
            const idResult = shopCatalogIdSchema.safeParse(req.params.id);
            if (!idResult.success) {
                return res
                    .status(400)
                    .json({ success: false, message: "Invalid banner id" });
            }

            const parsed = updateBannerSchema.parse(req.body);
            const imageUrl = await resolveBannerImageUrl(parsed);
            const updates: {
                title?: string;
                subtitle?: string;
                priceCoins?: number;
                sortOrder?: number;
                active?: boolean;
                imageUrl?: string;
                updatedAt: Date;
            } = { updatedAt: new Date() };

            if (parsed.title !== undefined) updates.title = parsed.title;
            if (parsed.subtitle !== undefined) updates.subtitle = parsed.subtitle;
            if (parsed.priceCoins !== undefined) updates.priceCoins = parsed.priceCoins;
            if (parsed.sortOrder !== undefined) updates.sortOrder = parsed.sortOrder;
            if (parsed.active !== undefined) updates.active = parsed.active;
            if (imageUrl !== undefined) updates.imageUrl = imageUrl;

            const [banner] = await db
                .update(shopBanners)
                .set(updates)
                .where(eq(shopBanners.id, idResult.data))
                .returning();

            if (!banner) {
                return res
                    .status(404)
                    .json({ success: false, message: "Banner not found" });
            }

            return res.status(200).json({
                success: true,
                message: "Banner updated",
                banner,
            });
        } catch (error) {
            return handleAdminBannerError(error, res, "Failed to update shop banner");
        }
    }
);
