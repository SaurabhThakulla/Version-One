import { and, desc, eq, sql } from "drizzle-orm";

import { db } from "../db/index.js";
import {
    profileFrames,
    userFollows,
    userProfile,
    users,
} from "../db/schema.js";

export type FollowListKind = "followers" | "following";

export const getFollowSummary = async (viewerId: string, targetUserId: string) => {
    const [[followers], [following], [viewerFollow]] = await Promise.all([
        db
            .select({ count: sql<number>`count(*)::int` })
            .from(userFollows)
            .where(eq(userFollows.followingId, targetUserId)),
        db
            .select({ count: sql<number>`count(*)::int` })
            .from(userFollows)
            .where(eq(userFollows.followerId, targetUserId)),
        db
            .select({ followerId: userFollows.followerId })
            .from(userFollows)
            .where(and(
                eq(userFollows.followerId, viewerId),
                eq(userFollows.followingId, targetUserId)
            ))
            .limit(1),
    ]);

    return {
        followersCount: Number(followers?.count ?? 0),
        followingCount: Number(following?.count ?? 0),
        isFollowing: Boolean(viewerFollow),
    };
};

export const getFollowList = async (
    targetUserId: string,
    kind: FollowListKind,
    offset: number,
    limit: number
) => {
    const relatedUserId = kind === "followers"
        ? userFollows.followerId
        : userFollows.followingId;
    const targetFilter = kind === "followers"
        ? eq(userFollows.followingId, targetUserId)
        : eq(userFollows.followerId, targetUserId);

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
            followedAt: userFollows.createdAt,
        })
        .from(userFollows)
        .innerJoin(users, eq(relatedUserId, users.id))
        .leftJoin(userProfile, eq(users.id, userProfile.userId))
        .leftJoin(profileFrames, eq(userProfile.activeFrameId, profileFrames.id))
        .where(targetFilter)
        .orderBy(desc(userFollows.createdAt))
        .offset(offset)
        .limit(limit + 1);

    const hasNextPage = rows.length > limit;
    const pageRows = hasNextPage ? rows.slice(0, limit) : rows;

    return {
        users: pageRows.map((row) => ({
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
        nextCursor: hasNextPage ? String(offset + limit) : null,
        hasNextPage,
    };
};
