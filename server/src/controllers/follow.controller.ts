import express from "express";
import type { Request, Response } from "express";
import { and, eq, ne, sql } from "drizzle-orm";

import { db } from "../db/index.js";
import {
    profileFrames,
    userFollows,
    userProfile,
    users,
} from "../db/schema.js";
import {
    getFollowList,
    getFollowSummary,
    type FollowListKind,
} from "../services/follow.service.js";
import { parseUuidParam } from "../utils/params.zod.js";
import {
    areUsersBlocked,
    buildUserSafetyVisibilityCondition,
} from "../services/user-safety.service.js";

export const FollowRouter = express.Router();

type FollowParams = {
    userId: string;
    kind?: string;
};

type FollowSuggestionQuery = {
    limit?: string;
    seed?: string;
};

const getTargetUser = async (userId: string) => {
    const [user] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
    return user ?? null;
};

FollowRouter.get(
    "/suggestions",
    async (
        req: Request<Record<string, never>, unknown, unknown, FollowSuggestionQuery>,
        res: Response
    ) => {
        try {
            const viewerId = req.userId!.id;
            const parsedLimit = Number.parseInt(String(req.query.limit ?? ""), 10);
            const limit = Math.min(
                Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 5,
                10
            );
            const seed = typeof req.query.seed === "string" && req.query.seed.trim()
                ? req.query.seed.trim().slice(0, 80)
                : new Date().toISOString();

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
                })
                .from(users)
                .leftJoin(userProfile, eq(users.id, userProfile.userId))
                .leftJoin(profileFrames, eq(userProfile.activeFrameId, profileFrames.id))
                .where(and(
                    ne(users.id, viewerId),
                    buildUserSafetyVisibilityCondition(viewerId, users.id),
                    sql`NOT EXISTS (
                        SELECT 1
                        FROM ${userFollows}
                        WHERE ${userFollows.followerId} = ${viewerId}
                          AND ${userFollows.followingId} = ${users.id}
                    )`
                ))
                .orderBy(sql`md5(${users.id}::text || ${seed})`)
                .limit(limit);

            return res.status(200).json({
                success: true,
                message: "Fetched follow suggestions",
                users: rows.map((row) => ({
                    userId: row.userId,
                    username: row.username,
                    role: row.role,
                    avatarUrl: row.avatarUrl,
                    activeFrame:
                        row.frameId && row.frameName && row.frameImageUrl
                            ? {
                                id: row.frameId,
                                name: row.frameName,
                                imageUrl: row.frameImageUrl,
                                priceCoins: row.framePriceCoins ?? 0,
                            }
                            : null,
                })),
            });
        } catch (error) {
            console.error("Failed to fetch follow suggestions:", error);
            return res.status(500).json({
                success: false,
                message: "Failed to fetch follow suggestions",
            });
        }
    }
);

FollowRouter.post("/:userId", async (req: Request<FollowParams>, res: Response) => {
    try {
        const viewerId = req.userId!.id;
        const targetUserId = parseUuidParam(req.params.userId);
        if (!targetUserId) {
            return res.status(400).json({ success: false, message: "Invalid user id" });
        }
        if (viewerId === targetUserId) {
            return res.status(400).json({ success: false, message: "You cannot follow yourself" });
        }
        if (!await getTargetUser(targetUserId)) {
            return res.status(404).json({ success: false, message: "User not found" });
        }
        if (await areUsersBlocked(viewerId, targetUserId)) {
            return res.status(403).json({
                success: false,
                message: "This follow is unavailable because one of you has blocked the other",
            });
        }

        await db
            .insert(userFollows)
            .values({ followerId: viewerId, followingId: targetUserId })
            .onConflictDoNothing();

        return res.status(200).json({
            success: true,
            message: "Following user",
            ...(await getFollowSummary(viewerId, targetUserId)),
        });
    } catch (error) {
        console.error("Failed to follow user:", error);
        return res.status(500).json({ success: false, message: "Failed to follow user" });
    }
});

FollowRouter.delete("/:userId", async (req: Request<FollowParams>, res: Response) => {
    try {
        const viewerId = req.userId!.id;
        const targetUserId = parseUuidParam(req.params.userId);
        if (!targetUserId) {
            return res.status(400).json({ success: false, message: "Invalid user id" });
        }

        await db
            .delete(userFollows)
            .where(and(
                eq(userFollows.followerId, viewerId),
                eq(userFollows.followingId, targetUserId)
            ));

        return res.status(200).json({
            success: true,
            message: "Unfollowed user",
            ...(await getFollowSummary(viewerId, targetUserId)),
        });
    } catch (error) {
        console.error("Failed to unfollow user:", error);
        return res.status(500).json({ success: false, message: "Failed to unfollow user" });
    }
});

FollowRouter.get("/:userId/:kind", async (req: Request<FollowParams>, res: Response) => {
    try {
        const targetUserId = parseUuidParam(req.params.userId);
        const kind = req.params.kind;
        if (!targetUserId || (kind !== "followers" && kind !== "following")) {
            return res.status(400).json({ success: false, message: "Invalid follow list" });
        }
        if (!await getTargetUser(targetUserId)) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        const parsedLimit = Number.parseInt(String(req.query.limit ?? ""), 10);
        const parsedCursor = Number.parseInt(String(req.query.cursor ?? ""), 10);
        const limit = Math.min(Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 30, 50);
        const offset = Number.isFinite(parsedCursor) && parsedCursor > 0 ? parsedCursor : 0;
        const list = await getFollowList(targetUserId, kind as FollowListKind, offset, limit);

        return res.status(200).json({
            success: true,
            message: `Fetched ${kind}`,
            ...list,
        });
    } catch (error) {
        console.error("Failed to fetch follow list:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch follow list" });
    }
});
