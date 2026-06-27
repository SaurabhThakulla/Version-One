import crypto from "node:crypto";

type CloudinaryUploadInput = {
    image: string;
    mimeType?: string | undefined;
    folder: string;
    allowedMimeTypes?: string[] | undefined;
};

export class CloudinaryUploadError extends Error {
    constructor(message: string, readonly statusCode = 500) {
        super(message);
    }
}

const ALLOWED_IMAGE_TYPES = new Set([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
]);

const normalizeImageInput = (
    image: string,
    fallbackMimeType?: string,
    allowedMimeTypes?: string[]
) => {
    const allowedTypes = new Set(allowedMimeTypes ?? ALLOWED_IMAGE_TYPES);
    const trimmed = image.trim();
    const dataUrlMatch = trimmed.match(/^data:([^;,]+);base64,(.+)$/);

    if (dataUrlMatch) {
        const mimeType = dataUrlMatch[1]?.trim().toLowerCase() || "image/jpeg";
        if (!allowedTypes.has(mimeType)) {
            throw new CloudinaryUploadError("Unsupported image type", 400);
        }

        return {
            file: `data:${mimeType};base64,${dataUrlMatch[2]}`,
            mimeType,
        };
    }

    const mimeType = (fallbackMimeType?.trim().toLowerCase() || "image/jpeg");
    if (!allowedTypes.has(mimeType)) {
        throw new CloudinaryUploadError("Unsupported image type", 400);
    }

    return {
        file: `data:${mimeType};base64,${trimmed}`,
        mimeType,
    };
};

const signParams = (params: Record<string, string>, apiSecret: string) => {
    const payload = Object.keys(params)
        .sort()
        .map((key) => `${key}=${params[key]}`)
        .join("&");

    return crypto
        .createHash("sha1")
        .update(`${payload}${apiSecret}`)
        .digest("hex");
};

export const uploadImageToCloudinary = async ({
    image,
    mimeType,
    folder,
    allowedMimeTypes,
}: CloudinaryUploadInput) => {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
    const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
    const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

    if (!cloudName || !apiKey || !apiSecret) {
        throw new CloudinaryUploadError("Cloudinary is not configured", 503);
    }

    const normalized = normalizeImageInput(image, mimeType, allowedMimeTypes);
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const params = {
        folder,
        timestamp,
    };
    const signature = signParams(params, apiSecret);
    const form = new FormData();

    form.append("file", normalized.file);
    form.append("api_key", apiKey);
    form.append("timestamp", timestamp);
    form.append("folder", folder);
    form.append("signature", signature);

    const response = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
        {
            method: "POST",
            body: form,
        }
    );
    const data = (await response.json().catch(() => null)) as {
        secure_url?: string;
        error?: { message?: string };
    } | null;

    if (!response.ok || !data?.secure_url) {
        throw new CloudinaryUploadError(
            data?.error?.message || "Image upload failed",
            response.ok ? 500 : response.status
        );
    }

    return {
        secureUrl: data.secure_url,
        mimeType: normalized.mimeType,
    };
};
