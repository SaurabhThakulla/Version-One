import express from "express";
import type { Request, Response } from "express";
import { and, desc, eq, or } from "drizzle-orm";
import { z } from "zod";

import { db } from "../db/index.js";
import {
    contentReports,
    postComments,
    posts,
    profileFrames,
    userBlocks,
    userFollows,
    userProfile,
    users,
} from "../db/schema.js";
import { parseUuidParam } from "../utils/params.zod.js";

export const SafetyRouter = express.Router();

const reportSchema = z.object({
    targetType: z.enum(["post", "comment", "user"]),
    targetId: z.string().uuid(),
    reason: z.enum([
        "spam",
        "harassment",
        "hate_speech",
        "sexual_content",
        "violence",
        "self_harm",
        "misinformation",
        "other",
    ]),
    details: z.string().trim().max(1000).optional(),
}).strict();

const reportStatusSchema = z.object({
    status: z.enum(["pending", "reviewing", "resolved", "dismissed"]),
}).strict();

const adminReportQuerySchema = z.object({
    status: z.enum(["pending", "reviewing", "resolved", "dismissed"]).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
});

const resolveTargetAuthorId = async (
    targetType: "post" | "comment" | "user",
    targetId: string
) => {
    if (targetType === "post") {
        const [target] = await db
            .select({ authorId: posts.userId })
            .from(posts)
            .where(eq(posts.id, targetId))
            .limit(1);
        return target?.authorId ?? null;
    }

    if (targetType === "comment") {
        const [target] = await db
            .select({ authorId: postComments.userId })
            .from(postComments)
            .where(eq(postComments.id, targetId))
            .limit(1);
        return target?.authorId ?? null;
    }

    const [target] = await db
        .select({ authorId: users.id })
        .from(users)
        .where(eq(users.id, targetId))
        .limit(1);
    return target?.authorId ?? null;
};

SafetyRouter.post("/reports", async (req: Request, res: Response) => {
    try {
        const parsed = reportSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({
                success: false,
                message: parsed.error.issues[0]?.message ?? "Invalid report",
            });
        }

        const reporterId = req.userId!.id;
        const targetAuthorId = await resolveTargetAuthorId(
            parsed.data.targetType,
            parsed.data.targetId
        );
        if (!targetAuthorId) {
            return res.status(404).json({ success: false, message: "Reported content not found" });
        }
        if (targetAuthorId === reporterId) {
            return res.status(400).json({ success: false, message: "You cannot report your own content" });
        }

        const [report] = await db
            .insert(contentReports)
            .values({
                reporterId,
                targetType: parsed.data.targetType,
                targetId: parsed.data.targetId,
                targetAuthorId,
                reason: parsed.data.reason,
                details: parsed.data.details || null,
            })
            .onConflictDoUpdate({
                target: [
                    contentReports.reporterId,
                    contentReports.targetType,
                    contentReports.targetId,
                ],
                set: {
                    reason: parsed.data.reason,
                    details: parsed.data.details || null,
                    status: "pending",
                    reviewedBy: null,
                    reviewedAt: null,
                    updatedAt: new Date(),
                },
            })
            .returning({ id: contentReports.id, status: contentReports.status });

        return res.status(201).json({
            success: true,
            message: "Report submitted for review",
            report,
        });
    } catch (error) {
        console.error("Failed to submit safety report:", error);
        return res.status(500).json({ success: false, message: "Failed to submit report" });
    }
});

SafetyRouter.post("/blocks/:userId", async (req: Request<{ userId: string }>, res: Response) => {
    try {
        const blockerId = req.userId!.id;
        const blockedId = parseUuidParam(req.params.userId);
        if (!blockedId) {
            return res.status(400).json({ success: false, message: "Invalid user id" });
        }
        if (blockedId === blockerId) {
            return res.status(400).json({ success: false, message: "You cannot block yourself" });
        }

        const [target] = await db.select({ id: users.id }).from(users).where(eq(users.id, blockedId)).limit(1);
        if (!target) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        await db.transaction(async (tx) => {
            await tx.insert(userBlocks).values({ blockerId, blockedId }).onConflictDoNothing();
            await tx.delete(userFollows).where(or(
                and(eq(userFollows.followerId, blockerId), eq(userFollows.followingId, blockedId)),
                and(eq(userFollows.followerId, blockedId), eq(userFollows.followingId, blockerId))
            ));
        });

        return res.status(200).json({ success: true, message: "User blocked" });
    } catch (error) {
        console.error("Failed to block user:", error);
        return res.status(500).json({ success: false, message: "Failed to block user" });
    }
});

SafetyRouter.delete("/blocks/:userId", async (req: Request<{ userId: string }>, res: Response) => {
    try {
        const blockedId = parseUuidParam(req.params.userId);
        if (!blockedId) {
            return res.status(400).json({ success: false, message: "Invalid user id" });
        }

        await db.delete(userBlocks).where(and(
            eq(userBlocks.blockerId, req.userId!.id),
            eq(userBlocks.blockedId, blockedId)
        ));
        return res.status(200).json({ success: true, message: "User unblocked" });
    } catch (error) {
        console.error("Failed to unblock user:", error);
        return res.status(500).json({ success: false, message: "Failed to unblock user" });
    }
});

SafetyRouter.get("/blocks", async (req: Request, res: Response) => {
    try {
        const rows = await db
            .select({
                userId: users.id,
                username: users.username,
                role: users.role,
                avatarUrl: userProfile.avatarUrl,
                frameId: profileFrames.id,
                frameName: profileFrames.name,
                frameImageUrl: profileFrames.imageUrl,
                framePriceCoins: profileFrames.priceCoins,
                blockedAt: userBlocks.createdAt,
            })
            .from(userBlocks)
            .innerJoin(users, eq(userBlocks.blockedId, users.id))
            .leftJoin(userProfile, eq(users.id, userProfile.userId))
            .leftJoin(profileFrames, eq(userProfile.activeFrameId, profileFrames.id))
            .where(eq(userBlocks.blockerId, req.userId!.id))
            .orderBy(desc(userBlocks.createdAt));

        return res.status(200).json({
            success: true,
            message: "Fetched blocked users",
            users: rows.map((row) => ({
                userId: row.userId,
                username: row.username,
                role: row.role,
                avatarUrl: row.avatarUrl,
                activeFrame: row.frameId && row.frameName && row.frameImageUrl
                    ? {
                        id: row.frameId,
                        name: row.frameName,
                        imageUrl: row.frameImageUrl,
                        priceCoins: row.framePriceCoins ?? 0,
                    }
                    : null,
                blockedAt: row.blockedAt,
            })),
        });
    } catch (error) {
        console.error("Failed to fetch blocked users:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch blocked users" });
    }
});

export async function listSafetyReports(req: Request, res: Response) {
    try {
        const query = adminReportQuerySchema.parse(req.query);
        const reports = await db
            .select()
            .from(contentReports)
            .where(query.status ? eq(contentReports.status, query.status) : undefined)
            .orderBy(desc(contentReports.createdAt))
            .limit(query.limit);

        return res.status(200).json({ success: true, reports });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return res.status(400).json({ success: false, message: "Invalid report query" });
        }
        console.error("Failed to fetch safety reports:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch reports" });
    }
}

export async function updateSafetyReportStatus(
    req: Request<{ id: string }>,
    res: Response
) {
    try {
        const id = parseUuidParam(req.params.id);
        const parsed = reportStatusSchema.safeParse(req.body);
        if (!id || !parsed.success) {
            return res.status(400).json({ success: false, message: "Invalid report update" });
        }

        const [report] = await db
            .update(contentReports)
            .set({
                status: parsed.data.status,
                reviewedBy: req.userId!.id,
                reviewedAt: new Date(),
                updatedAt: new Date(),
            })
            .where(eq(contentReports.id, id))
            .returning();
        if (!report) {
            return res.status(404).json({ success: false, message: "Report not found" });
        }

        return res.status(200).json({ success: true, message: "Report updated", report });
    } catch (error) {
        console.error("Failed to update safety report:", error);
        return res.status(500).json({ success: false, message: "Failed to update report" });
    }
}
