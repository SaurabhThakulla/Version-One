import { Router, type Request, type Response } from "express";
import { z, ZodError } from "zod";

import { authmiddleware } from "../middleware/auth.middleware.js";
import {
    apiRateLimiter,
    readRateLimiter,
    strictWriteRateLimiter,
    writeRateLimiter,
} from "../middleware/rateLimiter.js";
import { requirePaidAccess } from "../middleware/subscription-access.middleware.js";
import {
    ChallengeError,
    claimChallenge,
    listChallenges,
} from "../services/challenge.service.js";
import { getRequestDateKey } from "../utils/task-security.js";

const claimSchema = z.object({ challengeId: z.string().trim().min(1) }).strict();

const challengeErrorStatus: Record<ChallengeError["code"], number> = {
    unknown_challenge: 404,
    incomplete: 409,
    already_claimed: 409,
};

export const getChallenges = async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        // Derived from the server clock plus a validated timezone header, never
        // a client-supplied date, so a user cannot re-roll a period to reclaim.
        const today = getRequestDateKey(req.headers["x-timezone-offset"]);

        return res.status(200).json({
            success: true,
            date: today,
            challenges: await listChallenges(userId, today),
        });
    } catch (error) {
        console.error("Failed to list challenges:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load challenges",
        });
    }
};

export const postChallengeClaim = async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const { challengeId } = claimSchema.parse(req.body);
        const today = getRequestDateKey(req.headers["x-timezone-offset"]);
        const result = await claimChallenge(userId, challengeId, today);

        return res.status(200).json({
            success: true,
            message: `+${result.auraAwarded} Aura collected`,
            ...result,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res
                .status(400)
                .json({ success: false, message: "A challenge id is required" });
        }
        if (error instanceof ChallengeError) {
            return res
                .status(challengeErrorStatus[error.code])
                .json({ success: false, code: error.code, message: error.message });
        }

        console.error("Failed to claim challenge:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to collect this reward",
        });
    }
};

export const challengeRouter = Router();
challengeRouter.get(
    "/",
    authmiddleware,
    apiRateLimiter,
    requirePaidAccess,
    readRateLimiter,
    getChallenges
);
challengeRouter.post(
    "/claim",
    authmiddleware,
    apiRateLimiter,
    requirePaidAccess,
    strictWriteRateLimiter,
    writeRateLimiter,
    postChallengeClaim
);
