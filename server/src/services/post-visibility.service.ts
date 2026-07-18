import { sql } from "drizzle-orm";

import { posts, userFollows, users } from "../db/schema.js";

export type PostVisibilityFacts = {
    authorId: string;
    viewerId: string;
    authorIsPrivate: boolean;
    authorFollowsViewer: boolean;
    viewerIsAdmin: boolean;
};

export const canViewPostFromFacts = (facts: PostVisibilityFacts): boolean =>
    !facts.authorIsPrivate ||
    facts.authorId === facts.viewerId ||
    facts.viewerIsAdmin ||
    facts.authorFollowsViewer;

// Private authors explicitly grant post visibility by following the viewer.
// The inverse relationship (the viewer follows the author) is not sufficient.
export const buildPostVisibilityCondition = (
    viewerId: string,
    viewerIsAdmin: boolean
) => viewerIsAdmin
    ? sql`true`
    : sql`(
        ${users.isPrivate} = false
        OR ${posts.userId} = ${viewerId}
        OR EXISTS (
            SELECT 1
            FROM ${userFollows}
            WHERE ${userFollows.followerId} = ${posts.userId}
              AND ${userFollows.followingId} = ${viewerId}
        )
    )`;
