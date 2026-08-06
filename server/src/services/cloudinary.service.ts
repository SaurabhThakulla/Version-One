import crypto from "node:crypto";

type CloudinaryUploadInput = {
    image: string;
    mimeType?: string | undefined;
    folder: string;
    allowedMimeTypes?: string[] | undefined;
    // Animated GIFs are an order of magnitude larger than avatars and need a
    // longer window than the default before the upload is considered stalled.
    timeoutMs?: number | undefined;
    maxBytes?: number | undefined;
};

// Avatars, frames and banners are small; a stalled upload should fail fast.
const DEFAULT_UPLOAD_TIMEOUT_MS = 15000;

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

        const base64 = dataUrlMatch[2] ?? "";

        return {
            file: `data:${mimeType};base64,${base64}`,
            base64,
            mimeType,
        };
    }

    const mimeType = (fallbackMimeType?.trim().toLowerCase() || "image/jpeg");
    if (!allowedTypes.has(mimeType)) {
        throw new CloudinaryUploadError("Unsupported image type", 400);
    }

    return {
        file: `data:${mimeType};base64,${trimmed}`,
        base64: trimmed,
        mimeType,
    };
};

// Size of the decoded binary behind a base64 payload, without allocating it.
const decodedByteLength = (base64: string) => {
    const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
    return Math.floor((base64.length * 3) / 4) - padding;
};

const formatMegabytes = (bytes: number) =>
    (bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, "");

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
    timeoutMs = DEFAULT_UPLOAD_TIMEOUT_MS,
    maxBytes,
}: CloudinaryUploadInput) => {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
    const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
    const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

    if (!cloudName || !apiKey || !apiSecret) {
        throw new CloudinaryUploadError("Cloudinary is not configured", 503);
    }

    const normalized = normalizeImageInput(image, mimeType, allowedMimeTypes);

    if (maxBytes) {
        const uploadBytes = decodedByteLength(normalized.base64);
        if (uploadBytes > maxBytes) {
            throw new CloudinaryUploadError(
                `File is too large (${formatMegabytes(uploadBytes)} MB). Maximum is ${formatMegabytes(maxBytes)} MB.`,
                413
            );
        }
    }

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

    // A transport failure here (abort, reset socket, DNS) would otherwise
    // bubble up as an opaque 500, which reads as "network failure" on the
    // client even though the request reached us fine.
    let response: Response;
    try {
        response = await fetch(
            `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
            {
                method: "POST",
                body: form,
                signal: AbortSignal.timeout(timeoutMs),
            }
        );
    } catch (error) {
        const timedOut =
            error instanceof Error &&
            (error.name === "TimeoutError" || error.name === "AbortError");

        throw new CloudinaryUploadError(
            timedOut
                ? "Upload to the image host timed out. Please retry, or use a smaller file."
                : "Could not reach the image host. Please retry.",
            504
        );
    }

    const data = (await response.json().catch(() => null)) as {
        secure_url?: string;
        public_id?: string;
        error?: { message?: string };
    } | null;

    if (!response.ok || !data?.secure_url || !data.public_id) {
        throw new CloudinaryUploadError(
            data?.error?.message || "Image upload failed",
            response.ok ? 500 : response.status
        );
    }

    return {
        secureUrl: data.secure_url,
        publicId: data.public_id,
        mimeType: normalized.mimeType,
    };
};

export const destroyCloudinaryImage = async (publicId: string): Promise<void> => {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
    const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
    const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
    if (!publicId.trim()) {
        return;
    }
    if (!cloudName || !apiKey || !apiSecret) {
        throw new CloudinaryUploadError("Cloudinary deletion is not configured", 503);
    }

    const timestamp = Math.floor(Date.now() / 1000).toString();
    const params = { public_id: publicId.trim(), timestamp };
    const form = new FormData();
    form.append("public_id", params.public_id);
    form.append("timestamp", timestamp);
    form.append("api_key", apiKey);
    form.append("signature", signParams(params, apiSecret));

    const response = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`,
        {
            method: "POST",
            body: form,
            signal: AbortSignal.timeout(10000),
        }
    );
    if (!response.ok) {
        throw new CloudinaryUploadError("Image deletion failed", response.status);
    }
};
