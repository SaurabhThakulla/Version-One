import { sql } from "drizzle-orm";
import { z } from "zod";

import { postComments, posts } from "../db/schema.js";

const commentCursorSchema = z.object({
    createdAt: z.string().datetime(),
    id: z.string().uuid(),
}).strict();

export type PostCommentCursor = {
    createdAt: Date;
    id: string;
};

export const getPostCommentCountSql = () => sql<number>`
    COALESCE((
        SELECT COUNT(*)::int
        FROM ${postComments}
        WHERE ${postComments.postId} = ${posts.id}
    ), 0)
`.mapWith(Number);

export const encodePostCommentCursor = (cursor: PostCommentCursor) =>
    Buffer.from(JSON.stringify({
        createdAt: cursor.createdAt.toISOString(),
        id: cursor.id,
    })).toString("base64url");

export const decodePostCommentCursor = (
    encodedCursor: string
): PostCommentCursor | null => {
    try {
        const parsed = commentCursorSchema.safeParse(
            JSON.parse(Buffer.from(encodedCursor, "base64url").toString("utf8"))
        );
        if (!parsed.success) return null;

        return {
            createdAt: new Date(parsed.data.createdAt),
            id: parsed.data.id,
        };
    } catch {
        return null;
    }
};
