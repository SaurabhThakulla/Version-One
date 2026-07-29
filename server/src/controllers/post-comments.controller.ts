import express from "express";
import type { Request, Response } from "express";
import { and, desc, eq, lt, or, sql } from "drizzle-orm";

import { db } from "../db/index.js";
import {
    postComments,
    posts,
    profileFrames,
    userProfile,
    users,
} from "../db/schema.js";
import { commentRateLimiter } from "../middleware/rateLimiter.js";
import { buildPostVisibilityCondition } from "../services/post-visibility.service.js";
import {
    decodePostCommentCursor,
    encodePostCommentCursor,
} from "../services/post-comments.service.js";
import { parseUuidParam } from "../utils/params.zod.js";
import { PostCommentBody } from "../utils/zod.js";
import { buildUserSafetyVisibilityCondition } from "../services/user-safety.service.js";

type PostCommentParams = {
    postId: string;
};

type DeletePostCommentParams = PostCommentParams & {
    commentId: string;
};

type GetPostCommentsQuery = {
    limit?: string;
    cursor?: string;
};

const COMMENT_PAGE_SIZE = 20;
const MAX_COMMENT_PAGE_SIZE = 50;

const getPostCommentCount = async (postId: string) => {
    const [row] = await db
        .select({
            count: sql<number>`COUNT(*)::int`.mapWith(Number),
        })
        .from(postComments)
        .where(eq(postComments.postId, postId));

    return row?.count ?? 0;
};

const toCommentResponse = (
    comment: {
        id: string;
        postId: string;
        userId: string;
        content: string;
        createdAt: Date;
        username: string;
        authorRole: "freemium" | "premium" | "admin";
        avatarUrl: string | null;
        frameId: string | null;
        frameName: string | null;
        frameImageUrl: string | null;
        framePriceCoins: number | null;
    },
    canDelete: boolean
) => ({
    id: comment.id,
    postId: comment.postId,
    userId: comment.userId,
    content: comment.content,
    createdAt: comment.createdAt,
    username: comment.username,
    authorRole: comment.authorRole,
    authorProfile: {
        avatarUrl: comment.avatarUrl,
        activeFrame:
            comment.frameId && comment.frameName && comment.frameImageUrl
                ? {
                    id: comment.frameId,
                    name: comment.frameName,
                    imageUrl: comment.frameImageUrl,
                    priceCoins: comment.framePriceCoins ?? 0,
                }
                : null,
    },
    canDelete,
});

const selectCommentFields = {
    id: postComments.id,
    postId: postComments.postId,
    userId: postComments.userId,
    content: postComments.content,
    createdAt: postComments.createdAt,
    username: users.username,
    authorRole: users.role,
    avatarUrl: userProfile.avatarUrl,
    frameId: profileFrames.id,
    frameName: profileFrames.name,
    frameImageUrl: profileFrames.imageUrl,
    framePriceCoins: profileFrames.priceCoins,
};

export const PostCommentsRouter = express.Router();

PostCommentsRouter.get(
    "/:postId/comments",
    async (
        req: Request<PostCommentParams, unknown, unknown, GetPostCommentsQuery>,
        res: Response
    ) => {
        try {
            const postId = parseUuidParam(req.params.postId);
            if (!postId) {
                return res.status(400).json({ success: false, message: "Invalid post id" });
            }

            const requestedCursor = req.query.cursor?.trim();
            const cursor = requestedCursor
                ? decodePostCommentCursor(requestedCursor)
                : null;
            if (requestedCursor && !cursor) {
                return res.status(400).json({ success: false, message: "Invalid comment cursor" });
            }

            const parsedLimit = req.query.limit
                ? Number.parseInt(req.query.limit, 10)
                : Number.NaN;
            const limit = Math.min(
                Number.isFinite(parsedLimit) && parsedLimit > 0
                    ? parsedLimit
                    : COMMENT_PAGE_SIZE,
                MAX_COMMENT_PAGE_SIZE
            );
            const viewerId = req.userId!.id;
            const viewerIsAdmin = req.userId!.role === "admin";

            const [visiblePost] = await db
                .select({ id: posts.id, ownerId: posts.userId })
                .from(posts)
                .innerJoin(users, eq(posts.userId, users.id))
                .where(and(
                    eq(posts.id, postId),
                    buildPostVisibilityCondition(viewerId, viewerIsAdmin)
                ))
                .limit(1);

            if (!visiblePost) {
                return res.status(404).json({ success: false, message: "Post not found" });
            }

            const [commentRows, commentsCount] = await Promise.all([
                db
                    .select(selectCommentFields)
                    .from(postComments)
                    .innerJoin(users, eq(postComments.userId, users.id))
                    .leftJoin(userProfile, eq(postComments.userId, userProfile.userId))
                    .leftJoin(profileFrames, eq(userProfile.activeFrameId, profileFrames.id))
                    .where(and(
                        eq(postComments.postId, postId),
                        viewerIsAdmin
                            ? undefined
                            : buildUserSafetyVisibilityCondition(viewerId, postComments.userId),
                        cursor
                            ? or(
                                lt(postComments.createdAt, cursor.createdAt),
                                and(
                                    eq(postComments.createdAt, cursor.createdAt),
                                    lt(postComments.id, cursor.id)
                                )
                            )
                            : undefined
                    ))
                    .orderBy(desc(postComments.createdAt), desc(postComments.id))
                    .limit(limit + 1),
                getPostCommentCount(postId),
            ]);

            const hasNextPage = commentRows.length > limit;
            const pageComments = hasNextPage
                ? commentRows.slice(0, limit)
                : commentRows;
            const lastComment = pageComments[pageComments.length - 1];

            return res.status(200).json({
                success: true,
                message: "Fetched comments",
                comments: pageComments.map((comment) => toCommentResponse(
                    comment,
                    viewerIsAdmin ||
                        comment.userId === viewerId ||
                        visiblePost.ownerId === viewerId
                )),
                commentsCount,
                hasNextPage,
                nextCursor: hasNextPage && lastComment
                    ? encodePostCommentCursor({
                        createdAt: lastComment.createdAt,
                        id: lastComment.id,
                    })
                    : null,
            });
        } catch (error) {
            console.error("Failed to fetch post comments:", error);
            return res.status(500).json({ success: false, message: "Failed to fetch comments" });
        }
    }
);

PostCommentsRouter.post(
    "/:postId/comments",
    commentRateLimiter,
    async (req: Request<PostCommentParams>, res: Response) => {
        try {
            const postId = parseUuidParam(req.params.postId);
            if (!postId) {
                return res.status(400).json({ success: false, message: "Invalid post id" });
            }

            const parsed = PostCommentBody.safeParse(req.body);
            if (!parsed.success) {
                return res.status(400).json({
                    success: false,
                    message: parsed.error.issues[0]?.message ?? "Invalid comment",
                });
            }

            const viewerId = req.userId!.id;
            const viewerIsAdmin = req.userId!.role === "admin";
            const [visiblePost] = await db
                .select({ id: posts.id, ownerId: posts.userId })
                .from(posts)
                .innerJoin(users, eq(posts.userId, users.id))
                .where(and(
                    eq(posts.id, postId),
                    buildPostVisibilityCondition(viewerId, viewerIsAdmin)
                ))
                .limit(1);

            if (!visiblePost) {
                return res.status(404).json({ success: false, message: "Post not found" });
            }

            const [created] = await db
                .insert(postComments)
                .values({
                    postId,
                    userId: viewerId,
                    content: parsed.data.content,
                })
                .returning({ id: postComments.id });

            if (!created) {
                return res.status(500).json({ success: false, message: "Failed to create comment" });
            }

            const [[comment], commentsCount] = await Promise.all([
                db
                    .select(selectCommentFields)
                    .from(postComments)
                    .innerJoin(users, eq(postComments.userId, users.id))
                    .leftJoin(userProfile, eq(postComments.userId, userProfile.userId))
                    .leftJoin(profileFrames, eq(userProfile.activeFrameId, profileFrames.id))
                    .where(eq(postComments.id, created.id))
                    .limit(1),
                getPostCommentCount(postId),
            ]);

            if (!comment) {
                return res.status(500).json({ success: false, message: "Failed to load comment" });
            }

            return res.status(201).json({
                success: true,
                message: "Comment added",
                comment: toCommentResponse(comment, true),
                commentsCount,
            });
        } catch (error) {
            console.error("Failed to create post comment:", error);
            return res.status(500).json({ success: false, message: "Failed to add comment" });
        }
    }
);

PostCommentsRouter.patch(
    "/:postId/comments/:commentId",
    commentRateLimiter,
    async (req: Request<DeletePostCommentParams>, res: Response) => {
        try {
            const postId = parseUuidParam(req.params.postId);
            const commentId = parseUuidParam(req.params.commentId);
            if (!postId || !commentId) {
                return res.status(400).json({ success: false, message: "Invalid comment id" });
            }

            const parsed = PostCommentBody.safeParse(req.body);
            if (!parsed.success) {
                return res.status(400).json({
                    success: false,
                    message: parsed.error.issues[0]?.message ?? "Invalid comment",
                });
            }

            const [comment] = await db
                .select({ id: postComments.id, userId: postComments.userId })
                .from(postComments)
                .where(and(
                    eq(postComments.id, commentId),
                    eq(postComments.postId, postId)
                ))
                .limit(1);

            if (!comment) {
                return res.status(404).json({ success: false, message: "Comment not found" });
            }

            if (comment.userId !== req.userId!.id) {
                return res.status(403).json({ success: false, message: "You can only edit your own comment" });
            }

            await db
                .update(postComments)
                .set({ content: parsed.data.content })
                .where(eq(postComments.id, commentId));

            const [updatedComment] = await db
                .select(selectCommentFields)
                .from(postComments)
                .innerJoin(users, eq(postComments.userId, users.id))
                .leftJoin(userProfile, eq(postComments.userId, userProfile.userId))
                .leftJoin(profileFrames, eq(userProfile.activeFrameId, profileFrames.id))
                .where(eq(postComments.id, commentId))
                .limit(1);

            if (!updatedComment) {
                return res.status(500).json({ success: false, message: "Failed to load updated comment" });
            }

            return res.status(200).json({
                success: true,
                message: "Comment updated",
                comment: toCommentResponse(updatedComment, true),
                commentsCount: await getPostCommentCount(postId),
            });
        } catch (error) {
            console.error("Failed to update post comment:", error);
            return res.status(500).json({ success: false, message: "Failed to update comment" });
        }
    }
);

PostCommentsRouter.delete(
    "/:postId/comments/:commentId",
    commentRateLimiter,
    async (req: Request<DeletePostCommentParams>, res: Response) => {
        try {
            const postId = parseUuidParam(req.params.postId);
            const commentId = parseUuidParam(req.params.commentId);
            if (!postId || !commentId) {
                return res.status(400).json({ success: false, message: "Invalid comment id" });
            }

            const [comment] = await db
                .select({
                    id: postComments.id,
                    userId: postComments.userId,
                    postOwnerId: posts.userId,
                })
                .from(postComments)
                .innerJoin(posts, eq(postComments.postId, posts.id))
                .where(and(
                    eq(postComments.id, commentId),
                    eq(postComments.postId, postId)
                ))
                .limit(1);

            if (!comment) {
                return res.status(404).json({ success: false, message: "Comment not found" });
            }

            const viewerId = req.userId!.id;
            const canDelete =
                req.userId!.role === "admin" ||
                comment.userId === viewerId ||
                comment.postOwnerId === viewerId;
            if (!canDelete) {
                return res.status(403).json({ success: false, message: "You cannot delete this comment" });
            }

            await db
                .delete(postComments)
                .where(and(
                    eq(postComments.id, commentId),
                    eq(postComments.postId, postId)
                ));

            return res.status(200).json({
                success: true,
                message: "Comment deleted",
                commentsCount: await getPostCommentCount(postId),
            });
        } catch (error) {
            console.error("Failed to delete post comment:", error);
            return res.status(500).json({ success: false, message: "Failed to delete comment" });
        }
    }
);
