import express from "express";
import type { Request, Response } from "express";
import { eq } from "drizzle-orm";
import { z, ZodError } from "zod";

import { db } from "../../db/index.js";
import { exerciseCatalog } from "../../db/workout.schema.js";
import {
    CloudinaryUploadError,
    uploadImageToCloudinary,
} from "../../services/cloudinary.service.js";
import { parseUuidParam } from "../../utils/params.zod.js";

export const adminExerciseGifRouter = express.Router();

// Demonstration GIFs are far larger than avatars or banners: allow the upload
// to Cloudinary the time it actually needs instead of the small-image default.
const MAX_GIF_BYTES = 18 * 1024 * 1024;
const GIF_UPLOAD_TIMEOUT_MS = 120_000;

const uploadExerciseGifSchema = z.object({
    gif: z.string().trim().min(1),
    mimeType: z.literal("image/gif").optional().default("image/gif"),
}).strict();

adminExerciseGifRouter.post(
    "/exercises/:exerciseId/gif",
    async (req: Request<{ exerciseId: string }>, res: Response) => {
        try {
            const exerciseId = parseUuidParam(req.params.exerciseId);
            if (!exerciseId) {
                return res.status(400).json({ success: false, message: "Invalid exercise id" });
            }

            const payload = uploadExerciseGifSchema.parse(req.body);
            const [existingExercise] = await db
                .select({ id: exerciseCatalog.id })
                .from(exerciseCatalog)
                .where(eq(exerciseCatalog.id, exerciseId))
                .limit(1);

            if (!existingExercise) {
                return res.status(404).json({ success: false, message: "Exercise not found" });
            }

            const upload = await uploadImageToCloudinary({
                image: payload.gif,
                mimeType: payload.mimeType,
                folder: "aurax/workout-gifs",
                allowedMimeTypes: ["image/gif"],
                timeoutMs: GIF_UPLOAD_TIMEOUT_MS,
                maxBytes: MAX_GIF_BYTES,
            });

            const [exercise] = await db
                .update(exerciseCatalog)
                .set({ workoutGif: upload.secureUrl, updatedAt: new Date() })
                .where(eq(exerciseCatalog.id, exerciseId))
                .returning({
                    id: exerciseCatalog.id,
                    name: exerciseCatalog.name,
                    workoutGif: exerciseCatalog.workoutGif,
                });

            return res.status(200).json({
                success: true,
                message: "Exercise GIF uploaded",
                exercise,
            });
        } catch (error) {
            if (error instanceof ZodError) {
                return res.status(400).json({
                    success: false,
                    message: "A valid GIF upload is required",
                });
            }
            if (error instanceof CloudinaryUploadError) {
                return res.status(error.statusCode).json({
                    success: false,
                    message: error.message,
                });
            }

            console.error("Failed to upload exercise GIF:", error);
            return res.status(500).json({
                success: false,
                message: "Failed to upload exercise GIF",
            });
        }
    }
);
