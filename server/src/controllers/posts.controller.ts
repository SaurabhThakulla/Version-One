import { db } from "../db/index.js";
import express from "express"
import type { Request, Response } from "express"
import { ZodError } from "zod";
import { Posts, WorkoutPostCaption, WorkoutPostShare } from "../utils/zod.js";
import { posts, users, postVotes, userProfile, profileFrames, userFollows, userStreakStats } from "../db/schema.js";
import { and, desc, eq, sql } from "drizzle-orm";
import { parseUuidParam } from "../utils/params.zod.js";
import { CloudinaryUploadError, destroyCloudinaryImage, uploadImageToCloudinary } from "../services/cloudinary.service.js";
import { resolveDateKey } from "../utils/date.js";
import { workoutSessions } from "../db/workout.schema.js";
import {
    buildSharedWorkoutSnapshot,
    getWorkoutPostCaption,
    getWorkoutPostSummary,
} from "../services/workout-post.service.js";
import { buildPostVisibilityCondition } from "../services/post-visibility.service.js";
import { POST_VOTE_AURA_AMOUNT } from "../constants/aura.js";
import { getPostCommentCountSql } from "../services/post-comments.service.js";
import {
    decodePostsFeedCursor,
    encodePostsFeedCursor,
    POSTS_FEED_SCORE_BASELINE,
} from "../services/posts-feed.service.js";
import { buildUserSafetyVisibilityCondition } from "../services/user-safety.service.js";


export const PostsRouter = express.Router();

const POST_VOTE_XP = POST_VOTE_AURA_AMOUNT;

type PostParams = {
    id: string
}

type WorkoutPostParams = {
    postId: string
}

type GetPostsQuery = {
    limit?: string
    cursor?: string
    feed?: string
}

type GetStreakStoriesQuery = {
    limit?: string
    cursor?: string
    seed?: string
    date?: string
}

PostsRouter.post("/add-post", async (req: Request, res: Response) => {
    let uploadedPublicId: string | null = null;
    try {
        const parse = Posts.parse(req.body)
        const { title, description, image, mimeType } = parse;
        const userId = req.userId!.id;

        let imageUrl: string | null = null;
        let imagePublicId: string | null = null;
        if (image) {
            const upload = await uploadImageToCloudinary({
                image,
                mimeType,
                folder: "aura/posts",
            });
            imageUrl = upload.secureUrl;
            imagePublicId = upload.publicId;
            uploadedPublicId = upload.publicId;
        }

        await db.insert(posts).values({
            title,
            userId,
            description,
            imageUrl,
            imagePublicId,
        });

        return res.status(201).json({
            success: true,
            message: "Post has been created"
        });

    } catch (error) {
        if (uploadedPublicId) {
            await destroyCloudinaryImage(uploadedPublicId).catch(() => undefined);
        }
        console.error("Failed to create post:", error)
        if (error instanceof ZodError) {
            return res.status(400).json({
                success: false,
                message: "Invalid Input"
            });
        }

        if (error instanceof CloudinaryUploadError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to create post"
        });
    }
})

PostsRouter.post("/share-workout", async (req: Request, res: Response) => {
    let uploadedPublicId: string | null = null;
    try {
        const userId = req.userId!.id;
        const parsed = WorkoutPostShare.parse(req.body);
        const [session] = await db
            .select()
            .from(workoutSessions)
            .where(and(
                eq(workoutSessions.id, parsed.sessionId),
                eq(workoutSessions.userId, userId),
                eq(workoutSessions.status, "completed")
            ))
            .limit(1);

        if (!session) {
            return res.status(404).json({
                success: false,
                message: "Completed workout session not found",
            });
        }

        const [existingPost] = await db
            .select({ id: posts.id })
            .from(posts)
            .where(eq(posts.workoutSessionId, session.id))
            .limit(1);
        if (existingPost) {
            return res.status(200).json({
                success: true,
                message: "Workout already shared",
                postId: existingPost.id,
                alreadyShared: true,
            });
        }

        const workoutSnapshot = buildSharedWorkoutSnapshot(session);
        if (!workoutSnapshot) {
            return res.status(400).json({
                success: false,
                message: "Complete at least one workout set before sharing",
            });
        }

        let imageUrl: string | null = null;
        let imagePublicId: string | null = null;
        if (parsed.image) {
            const upload = await uploadImageToCloudinary({
                image: parsed.image,
                mimeType: parsed.mimeType,
                folder: "aura/posts/workouts",
            });
            imageUrl = upload.secureUrl;
            imagePublicId = upload.publicId;
            uploadedPublicId = upload.publicId;
        }

        const [createdPost] = await db
            .insert(posts)
            .values({
                userId,
                title: "Workout",
                description: getWorkoutPostCaption(parsed.caption, workoutSnapshot.workoutTitle),
                imageUrl,
                imagePublicId,
                postType: "workout",
                workoutSessionId: session.id,
                workoutSnapshot,
            })
            .onConflictDoNothing()
            .returning({ id: posts.id });

        if (createdPost) {
            uploadedPublicId = null;
            return res.status(201).json({
                success: true,
                message: "Workout shared to feed",
                postId: createdPost.id,
                alreadyShared: false,
            });
        }

        if (imagePublicId) {
            await destroyCloudinaryImage(imagePublicId);
            uploadedPublicId = null;
        }

        const [concurrentPost] = await db
            .select({ id: posts.id })
            .from(posts)
            .where(eq(posts.workoutSessionId, session.id))
            .limit(1);

        return res.status(200).json({
            success: true,
            message: "Workout already shared",
            postId: concurrentPost?.id ?? null,
            alreadyShared: true,
        });
    } catch (error) {
        if (uploadedPublicId) {
            await destroyCloudinaryImage(uploadedPublicId).catch(() => undefined);
        }
        console.error("Failed to share workout post:", error);
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid workout post" });
        }
        if (error instanceof CloudinaryUploadError) {
            return res.status(error.statusCode).json({ success: false, message: error.message });
        }
        return res.status(500).json({ success: false, message: "Failed to share workout" });
    }
});

PostsRouter.patch("/workout/:postId/caption", async (
    req: Request<WorkoutPostParams>,
    res: Response
) => {
    try {
        const userId = req.userId!.id;
        const postId = parseUuidParam(req.params.postId);
        if (!postId) {
            return res.status(400).json({ success: false, message: "Invalid post id" });
        }

        const parsed = WorkoutPostCaption.parse(req.body);
        const [post] = await db
            .select({
                id: posts.id,
                postType: posts.postType,
                workoutSnapshot: posts.workoutSnapshot,
            })
            .from(posts)
            .where(and(eq(posts.id, postId), eq(posts.userId, userId)))
            .limit(1);

        if (!post) {
            return res.status(404).json({ success: false, message: "Post not found" });
        }
        if (post.postType !== "workout") {
            return res.status(400).json({ success: false, message: "Post is not a workout" });
        }

        const summary = getWorkoutPostSummary(post.workoutSnapshot);
        if (!summary) {
            return res.status(409).json({ success: false, message: "Workout details unavailable" });
        }

        const description = getWorkoutPostCaption(parsed.caption, summary.workoutTitle);
        await db
            .update(posts)
            .set({ description, updatedAt: new Date() })
            .where(and(eq(posts.id, postId), eq(posts.userId, userId)));

        return res.status(200).json({
            success: true,
            message: "Workout caption updated",
            description,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Caption is too long" });
        }
        console.error("Failed to update workout caption:", error);
        return res.status(500).json({ success: false, message: "Failed to update caption" });
    }
});

PostsRouter.get("/:postId/workout-details", async (
    req: Request<WorkoutPostParams>,
    res: Response
) => {
    try {
        const postId = parseUuidParam(req.params.postId);
        if (!postId) {
            return res.status(400).json({ success: false, message: "Invalid post id" });
        }

        const [post] = await db
            .select({
                postType: posts.postType,
                workoutSnapshot: posts.workoutSnapshot,
            })
            .from(posts)
            .innerJoin(users, eq(posts.userId, users.id))
            .where(and(
                eq(posts.id, postId),
                buildPostVisibilityCondition(req.userId!.id, req.userId!.role === "admin")
            ))
            .limit(1);

        if (!post) {
            return res.status(404).json({ success: false, message: "Post not found" });
        }
        if (post.postType !== "workout" || !post.workoutSnapshot) {
            return res.status(400).json({ success: false, message: "Post is not a workout" });
        }

        return res.status(200).json({
            success: true,
            message: "Fetched workout details",
            workout: post.workoutSnapshot,
        });
    } catch (error) {
        console.error("Failed to fetch workout post details:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch workout details" });
    }
});


PostsRouter.put("/edit-post/:id", async (req: Request<PostParams>, res: Response) => {
    try {
        const parse = Posts.parse(req.body);
        const { title, description } = parse;
        const id = parseUuidParam(req.params.id);
        if (!id) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const userId = req.userId!.id;

        const existingPost = await db.select().from(posts).where(and(
            eq(posts.id, id),
            eq(posts.userId, userId)
        ));

        if (existingPost.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Post not found"
            });
        }
        if (existingPost[0]!.postType === "workout") {
            return res.status(400).json({
                success: false,
                message: "Use the workout caption endpoint to edit this post",
            });
        }

        await db.update(posts).set({ title, description, updatedAt: new Date() }).where(and(
            eq(posts.id, id),
            eq(posts.userId, userId)
        ));

        return res.status(200).json({
            success: true,
            message: "Post updated"
        });

    } catch (error) {
        console.error("Failed to edit post:", error)
        if (error instanceof ZodError) {
            return res.status(400).json({
                success: false,
                message: "Invalid Input"
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to edit post"
        });
    }
})

PostsRouter.get("/my-posts", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const postList = await db
            .select({
                id: posts.id,
                title: posts.title,
                description: posts.description,
                imageUrl: posts.imageUrl,
                postType: posts.postType,
                workoutSnapshot: posts.workoutSnapshot,
                userId: posts.userId,
                votes: posts.votes,
                commentsCount: getPostCommentCountSql(),
                createdAt: posts.createdAt,
                updatedAt: posts.updatedAt,
            })
            .from(posts)
            .where(eq(posts.userId, userId))
            .orderBy(desc(posts.createdAt));

        return res.status(200).json({
            success: true,
            posts: postList.map(({ workoutSnapshot, ...post }) => ({
                ...post,
                workoutSummary: post.postType === "workout"
                    ? getWorkoutPostSummary(workoutSnapshot)
                    : null,
            })),
            message: "Fetched user posts",
        });
    } catch (error) {
        console.error("Failed to fetch user posts:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch user posts",
        });
    }
});

PostsRouter.get("/my-votes", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const votedPostList = await db
            .select({
                id: posts.id,
                title: posts.title,
                description: posts.description,
                imageUrl: posts.imageUrl,
                postType: posts.postType,
                workoutSnapshot: posts.workoutSnapshot,
                userId: posts.userId,
                votes: posts.votes,
                commentsCount: getPostCommentCountSql(),
                createdAt: posts.createdAt,
                updatedAt: posts.updatedAt,
            })
            .from(postVotes)
            .innerJoin(posts, eq(postVotes.postId, posts.id))
            .innerJoin(users, eq(posts.userId, users.id))
            .where(and(
                eq(postVotes.userId, userId),
                buildPostVisibilityCondition(userId, req.userId!.role === "admin")
            ))
            .orderBy(desc(postVotes.createdAt));

        return res.status(200).json({
            success: true,
            posts: votedPostList.map(({ workoutSnapshot, ...post }) => ({
                ...post,
                workoutSummary: post.postType === "workout"
                    ? getWorkoutPostSummary(workoutSnapshot)
                    : null,
            })),
            message: "Fetched voted posts",
        });
    } catch (error) {
        console.error("Failed to fetch voted posts:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch voted posts",
        });
    }
});

PostsRouter.get("/streak-stories", async (req: Request<Record<string, never>, unknown, unknown, GetStreakStoriesQuery>, res: Response) => {
    try {
        const parsedLimit = req.query.limit ? Number.parseInt(req.query.limit, 10) : Number.NaN;
        const limit = Math.min(Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 5, 20);
        const parsedCursor = req.query.cursor ? Number.parseInt(req.query.cursor, 10) : Number.NaN;
        const offset = Number.isFinite(parsedCursor) && parsedCursor > 0 ? parsedCursor : 0;
        const seed = typeof req.query.seed === "string" && req.query.seed.trim()
            ? req.query.seed.trim().slice(0, 80)
            : new Date().toISOString();
        const currentDate = resolveDateKey(req.query.date);
        const streakSummary = db
            .select({
                userId: userStreakStats.userId,
                currentStreak: sql<number>`CASE
                    WHEN ${userStreakStats.lastQualifiedDate} >= ${currentDate}::date - 1
                    THEN ${userStreakStats.currentStreak}
                    ELSE 0
                END`.as("current_streak"),
            })
            .from(userStreakStats)
            .as("streak_summary");

        const storyRows = await db
            .select({
                userId: users.id,
                username: users.username,
                role: users.role,
                currentStreak: streakSummary.currentStreak,
                avatarUrl: userProfile.avatarUrl,
                frameId: profileFrames.id,
                frameName: profileFrames.name,
                frameImageUrl: profileFrames.imageUrl,
                framePriceCoins: profileFrames.priceCoins,
            })
            .from(users)
            .innerJoin(streakSummary, eq(users.id, streakSummary.userId))
            .leftJoin(userProfile, eq(users.id, userProfile.userId))
            .leftJoin(profileFrames, eq(userProfile.activeFrameId, profileFrames.id))
            .where(and(
                sql`${streakSummary.currentStreak} > 0`,
                req.userId!.role === "admin"
                    ? undefined
                    : buildUserSafetyVisibilityCondition(req.userId!.id, users.id)
            ))
            .orderBy(sql`md5(${users.id}::text || ${seed})`)
            .offset(offset)
            .limit(limit + 1);

        const hasNextPage = storyRows.length > limit;
        const pageRows = hasNextPage ? storyRows.slice(0, limit) : storyRows;
        const stories = pageRows.map((story) => ({
            userId: story.userId,
            username: story.username,
            role: story.role,
            currentStreak: story.currentStreak,
            avatarUrl: story.avatarUrl,
            activeFrame:
                story.frameId && story.frameName && story.frameImageUrl
                    ? {
                        id: story.frameId,
                        name: story.frameName,
                        imageUrl: story.frameImageUrl,
                        priceCoins: story.framePriceCoins ?? 0,
                    }
                    : null,
        }));

        return res.status(200).json({
            success: true,
            message: "Fetched streak stories",
            stories,
            nextCursor: hasNextPage ? String(offset + limit) : null,
            hasNextPage,
        });
    } catch (error) {
        console.error("Failed to fetch streak stories:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch streak stories",
        });
    }
});

PostsRouter.get("/get-posts", async (req: Request<Record<string, never>, unknown, unknown, GetPostsQuery>, res: Response) => {
    try {
        const currentUserId = req.userId!.id;
        const parsedLimit = req.query.limit ? Number.parseInt(req.query.limit, 10) : Number.NaN;
        const limit = Math.min(Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 20, 100);
        const requestedCursor = req.query.cursor?.trim();
        const cursor = requestedCursor ? decodePostsFeedCursor(requestedCursor) : null;
        if (requestedCursor && !cursor) {
            return res.status(400).json({ success: false, message: "Invalid feed cursor" });
        }
        const feed = req.query.feed === "following" ? "following" : "all";
        const snapshotAt = cursor?.snapshotAt ?? new Date();

        const scoreExpr = sql<number>`
            (${posts.votes} + ${POSTS_FEED_SCORE_BASELINE})::float /
            POWER(EXTRACT(EPOCH FROM (${snapshotAt}::timestamptz - ${posts.createdAt})) / 3600 + 2, 1.5)
        `.mapWith(Number);

        const postList = await db
            .select({
                id: posts.id,
                title: posts.title,
                description: posts.description,
                imageUrl: posts.imageUrl,
                postType: posts.postType,
                workoutSnapshot: posts.workoutSnapshot,
                userId: posts.userId,
                username: users.username,
                authorRole: users.role,
                authorAvatarUrl: userProfile.avatarUrl,
                authorBannerUrl: userProfile.bannerUrl,
                authorFrameId: profileFrames.id,
                authorFrameName: profileFrames.name,
                authorFrameImageUrl: profileFrames.imageUrl,
                authorFramePriceCoins: profileFrames.priceCoins,
                votes: posts.votes,
                commentsCount: getPostCommentCountSql(),
                createdAt: posts.createdAt,
                updatedAt: posts.updatedAt,
                score: scoreExpr,
                userVoted: sql<boolean>`
                    CASE
                        WHEN ${postVotes.userId} IS NOT NULL
                        THEN true
                        ELSE false
                    END
                `.mapWith(Boolean),
            })
            .from(posts)
            .leftJoin(users, eq(posts.userId, users.id))
            .leftJoin(userProfile, eq(posts.userId, userProfile.userId))
            .leftJoin(profileFrames, eq(userProfile.activeFrameId, profileFrames.id))
            .leftJoin(
                postVotes,
                and(
                    eq(postVotes.postId, posts.id),
                    eq(postVotes.userId, currentUserId)
                )
            )
            .where(
                and(
                    sql`${posts.createdAt} <= ${snapshotAt}`,
                    cursor
                        ? sql`(
                            ${scoreExpr} < ${cursor.score}
                            OR (
                                ${scoreExpr} = ${cursor.score}
                                AND ${posts.id} < ${cursor.id}
                            )
                        )`
                        : undefined,
                    buildPostVisibilityCondition(
                        currentUserId,
                        req.userId!.role === "admin"
                    ),
                    feed === "following"
                        ? sql`(
                            ${posts.userId} = ${currentUserId}
                            OR EXISTS (
                                SELECT 1
                                FROM ${userFollows}
                                WHERE ${userFollows.followerId} = ${currentUserId}
                                  AND ${userFollows.followingId} = ${posts.userId}
                            )
                        )`
                        : undefined
                )
            )
            .orderBy(
                desc(scoreExpr),
                desc(posts.id)
            )
            .limit(limit + 1);

        const hasNextPage = postList.length > limit;
        const pagePosts = hasNextPage ? postList.slice(0, limit) : postList;
        const postsWithAuthorProfiles = pagePosts.map((post) => {
            const {
                authorAvatarUrl,
                authorBannerUrl,
                authorFrameId,
                authorFrameName,
                authorFrameImageUrl,
                authorFramePriceCoins,
                workoutSnapshot,
                ...postFields
            } = post;

            return {
                ...postFields,
                workoutSummary: postFields.postType === "workout"
                    ? getWorkoutPostSummary(workoutSnapshot)
                    : null,
                authorProfile: {
                    avatarUrl: authorAvatarUrl,
                    bannerUrl: authorBannerUrl,
                    activeFrame:
                        authorFrameId && authorFrameName && authorFrameImageUrl
                            ? {
                                  id: authorFrameId,
                                  name: authorFrameName,
                                  imageUrl: authorFrameImageUrl,
                                  priceCoins: authorFramePriceCoins ?? 0,
                              }
                            : null,
                },
            };
        });

        const lastPost = pagePosts[pagePosts.length - 1];
        const nextCursor = hasNextPage && lastPost
            ? encodePostsFeedCursor({
                snapshotAt,
                score: lastPost.score,
                id: lastPost.id,
            })
            : null;

        return res.status(200).json({
            success: true,
            posts: postsWithAuthorProfiles,
            nextCursor,
            hasNextPage,
            message: "Fetched posts",
        });

    } catch (error) {
        console.error("Failed to fetch posts:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch posts",
        });
    }
});

PostsRouter.delete("/delete-post/:id", async (req: Request<PostParams>, res: Response) => {
    try {
        const id = parseUuidParam(req.params.id);
        if (!id) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const userId = req.userId!.id;

        const existingPost = await db.select().from(posts).where(and(
            eq(posts.id, id),
            eq(posts.userId, userId)
        ));

        if (existingPost.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Post not found"
            });
        }

        if (existingPost[0]?.imagePublicId) {
            await destroyCloudinaryImage(existingPost[0].imagePublicId);
        }

        await db.delete(posts).where(and(
            eq(posts.id, id),
            eq(posts.userId, userId)
        ));

        return res.status(200).json({
            success: true,
            message: "Post deleted successfully"
        });

    } catch (error) {
        console.error("Failed to delete post:", error)
        return res.status(500).json({
            success: false,
            message: "Failed to delete post"
        });
    }
})

PostsRouter.put("/vote/:id", async (req: Request<PostParams>, res: Response) => {
    try {
        const id = parseUuidParam(req.params.id);
        if (!id) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const userId = req.userId!.id;

        const result = await db.transaction(async (tx) => {
            const [postRecord] = await tx
                .select({ id: posts.id, userId: posts.userId })
                .from(posts)
                .innerJoin(users, eq(posts.userId, users.id))
                .where(and(
                    eq(posts.id, id),
                    buildPostVisibilityCondition(userId, req.userId!.role === "admin")
                ))
                .limit(1)
                .for("update");

            if (!postRecord) return { kind: "not_found" as const };
            if (postRecord.userId === userId) return { kind: "self_vote" as const };

            const removed = await tx
                .delete(postVotes)
                .where(and(eq(postVotes.postId, id), eq(postVotes.userId, userId)))
                .returning({ id: postVotes.id });

            if (removed.length > 0) {
                await tx.update(posts)
                    .set({ votes: sql`GREATEST(${posts.votes} - 1, 0)` })
                    .where(eq(posts.id, id));
                await tx.update(users)
                    .set({
                        xp: sql`CASE
                            WHEN ${users.xp} >= ${POST_VOTE_XP}
                            THEN ${users.xp} - ${POST_VOTE_XP}
                            WHEN ${users.level} > 1
                            THEN ((${users.level} - 1) * 100) + ${users.xp} - ${POST_VOTE_XP}
                            ELSE 0
                        END`,
                        level: sql`CASE
                            WHEN ${users.xp} < ${POST_VOTE_XP} AND ${users.level} > 1
                            THEN ${users.level} - 1
                            ELSE ${users.level}
                        END`,
                    })
                    .where(eq(users.id, postRecord.userId));
                return { kind: "removed" as const };
            }

            const inserted = await tx
                .insert(postVotes)
                .values({ postId: id, userId })
                .onConflictDoNothing({ target: [postVotes.postId, postVotes.userId] })
                .returning({ id: postVotes.id });
            if (inserted.length === 0) return { kind: "unchanged" as const };

            await tx.update(posts)
                .set({ votes: sql`${posts.votes} + 1` })
                .where(eq(posts.id, id));
            await tx.update(users)
                .set({
                    xp: sql`CASE WHEN ${users.xp} + ${POST_VOTE_XP} >= ${users.level} * 100
                                 THEN (${users.xp} + ${POST_VOTE_XP}) - (${users.level} * 100)
                                 ELSE ${users.xp} + ${POST_VOTE_XP} END`,
                    level: sql`CASE WHEN ${users.xp} + ${POST_VOTE_XP} >= ${users.level} * 100
                                    THEN ${users.level} + 1
                                    ELSE ${users.level} END`,
                })
                .where(eq(users.id, postRecord.userId));
            return { kind: "added" as const };
        });

        if (result.kind === "not_found") {
            return res.status(404).json({ success: false, message: "Post not found" });
        }
        if (result.kind === "self_vote") {
            return res.status(400).json({ success: false, message: "You cannot vote on your own post" });
        }

        return res.status(200).json({
            success: true,
            message: result.kind === "removed" ? "Vote removed" : "Vote added",
            userVoted: result.kind !== "removed",
        });
    } catch (error) {
        console.error("Failed to vote:", error);
        return res.status(500).json({ success: false, message: "Failed to vote" });
    }
});
