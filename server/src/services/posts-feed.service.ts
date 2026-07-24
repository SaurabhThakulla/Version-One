import { z } from "zod";

export const POSTS_FEED_SCORE_BASELINE = 1;

export const calculatePostsFeedScore = (
    votes: number,
    createdAt: Date,
    snapshotAt: Date
) => {
    const ageHours = Math.max(0, snapshotAt.getTime() - createdAt.getTime()) / 3_600_000;
    return (Math.max(0, votes) + POSTS_FEED_SCORE_BASELINE) / Math.pow(ageHours + 2, 1.5);
};

const feedCursorSchema = z.object({
    version: z.literal(1),
    snapshotAt: z.string().datetime(),
    score: z.number().finite().nonnegative(),
    id: z.string().uuid(),
}).strict();

export type PostsFeedCursor = {
    snapshotAt: Date;
    score: number;
    id: string;
};

export const encodePostsFeedCursor = (cursor: PostsFeedCursor) =>
    Buffer.from(JSON.stringify({
        version: 1,
        snapshotAt: cursor.snapshotAt.toISOString(),
        score: cursor.score,
        id: cursor.id,
    })).toString("base64url");

export const decodePostsFeedCursor = (encoded: string): PostsFeedCursor | null => {
    try {
        const parsed = feedCursorSchema.safeParse(
            JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"))
        );
        if (!parsed.success) return null;

        return {
            snapshotAt: new Date(parsed.data.snapshotAt),
            score: parsed.data.score,
            id: parsed.data.id,
        };
    } catch {
        return null;
    }
};
