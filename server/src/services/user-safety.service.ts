import { and, eq, or, sql, type SQLWrapper } from "drizzle-orm";

import { db } from "../db/index.js";
import { userBlocks } from "../db/schema.js";

export const buildUserSafetyVisibilityCondition = (
    viewerId: string,
    authorId: SQLWrapper
) => sql`NOT EXISTS (
    SELECT 1
    FROM ${userBlocks}
    WHERE (
        ${userBlocks.blockerId} = ${viewerId}
        AND ${userBlocks.blockedId} = ${authorId}
    ) OR (
        ${userBlocks.blockerId} = ${authorId}
        AND ${userBlocks.blockedId} = ${viewerId}
    )
)`;

export const areUsersBlocked = async (firstUserId: string, secondUserId: string) => {
    const [block] = await db
        .select({ blockerId: userBlocks.blockerId })
        .from(userBlocks)
        .where(or(
            and(
                eq(userBlocks.blockerId, firstUserId),
                eq(userBlocks.blockedId, secondUserId)
            ),
            and(
                eq(userBlocks.blockerId, secondUserId),
                eq(userBlocks.blockedId, firstUserId)
            )
        ))
        .limit(1);

    return Boolean(block);
};
