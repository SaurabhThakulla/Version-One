import { db } from "../db/index.js";
import express from "express"
import type { Request, Response } from "express"
import { ZodError } from "zod";
import { Posts } from "../utils/zod.js";
import { posts, users, postVotes, userProfile, profileFrames } from "../db/schema.js";
import { and, desc, eq, sql } from "drizzle-orm";
import { parseUuidParam } from "../utils/params.zod.js";
import { CloudinaryUploadError, uploadImageToCloudinary } from "../services/cloudinary.service.js";


export const PostsRouter = express.Router();

type PostParams = {
    id: string
}

type GetPostsQuery = {
    limit?: string
    cursor?: string
}

PostsRouter.post("/add-post", async (req: Request, res: Response) => {
    try {
        const parse = Posts.parse(req.body)
        const { title, description, image, mimeType } = parse;
        const userId = req.userId!.id;

        const existing = await db.select().from(posts).where(and(
            eq(posts.title, title),
            eq(posts.userId, userId)
        ));

        if (existing.length > 0) {
            return res.status(409).json({
                success: false,
                message: "Post already exist"
            });
        }

        let imageUrl: string | null = null;
        if (image) {
            const upload = await uploadImageToCloudinary({
                image,
                mimeType,
                folder: "aura/posts",
            });
            imageUrl = upload.secureUrl;
        }

        await db.insert(posts).values({
            title,
            userId,
            description,
            imageUrl,
        });

        console.log(`User ${userId} created post`);
        return res.status(201).json({
            success: true,
            message: "Post has been created"
        });

    } catch (error) {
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

        const duplicateTitle = await db.select().from(posts).where(and(
            eq(posts.title, title),
            eq(posts.userId, userId)
        ));

        if (duplicateTitle.some((post) => post.id !== id)) {
            return res.status(409).json({
                success: false,
                message: "Post already exist"
            });
        }

        await db.update(posts).set({ title, description, updatedAt: new Date() }).where(and(
            eq(posts.id, id),
            eq(posts.userId, userId)
        ));

        console.log(`User ${userId} updated post ${id}`);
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
                userId: posts.userId,
                votes: posts.votes,
                createdAt: posts.createdAt,
                updatedAt: posts.updatedAt,
            })
            .from(posts)
            .where(eq(posts.userId, userId))
            .orderBy(desc(posts.createdAt));

        return res.status(200).json({
            success: true,
            posts: postList,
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
                userId: posts.userId,
                votes: posts.votes,
                createdAt: posts.createdAt,
                updatedAt: posts.updatedAt,
            })
            .from(postVotes)
            .innerJoin(posts, eq(postVotes.postId, posts.id))
            .where(eq(postVotes.userId, userId))
            .orderBy(desc(postVotes.createdAt));

        return res.status(200).json({
            success: true,
            posts: votedPostList,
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

PostsRouter.get("/get-posts", async (req: Request<Record<string, never>, unknown, unknown, GetPostsQuery>, res: Response) => {
    try {
        const currentUserId = req.userId!.id;
        const parsedLimit = req.query.limit ? Number.parseInt(req.query.limit, 10) : Number.NaN;
        const limit = Math.min(Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 20, 100);
        const parsedCursor = req.query.cursor ? Number.parseFloat(req.query.cursor) : Number.NaN;
        const cursorScore = Number.isFinite(parsedCursor) ? parsedCursor : null;

        const scoreExpr = sql<number>`
            ${posts.votes}::float / POWER(EXTRACT(EPOCH FROM (NOW() - ${posts.createdAt})) / 3600 + 2, 1.5)
        `;

        const postList = await db
            .select({
                id: posts.id,
                title: posts.title,
                description: posts.description,
                imageUrl: posts.imageUrl,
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
                cursorScore !== null
                    ? sql`${posts.votes}::float / POWER(EXTRACT(EPOCH FROM (NOW() - ${posts.createdAt})) / 3600 + 2, 1.5) < ${cursorScore}`
                    : undefined
            )
            .orderBy(
                sql`${posts.votes}::float / POWER(EXTRACT(EPOCH FROM (NOW() - ${posts.createdAt})) / 3600 + 2, 1.5) DESC`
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
                ...postFields
            } = post;

            return {
                ...postFields,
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

        const nextCursor = hasNextPage
            ? pagePosts[pagePosts.length - 1]!.score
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

        await db.delete(posts).where(and(
            eq(posts.id, id),
            eq(posts.userId, userId)
        ));

        console.log(`User ${userId} deleted post ${id}`);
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

        const existing = await db.select().from(posts).where(eq(posts.id, id));
        const [postRecord] = existing;

        if (!postRecord) {
            return res.status(404).json({ success: false, message: "Post not found" });
        }

        // ✅ Get the post owner's id
        const postOwnerId = postRecord.userId;

        const userVote = await db
            .select()
            .from(postVotes)
            .where(and(eq(postVotes.postId, id), eq(postVotes.userId, userId)));

        const alreadyVoted = userVote.length > 0;

        await db.transaction(async (tx) => {
            if (alreadyVoted) {
                await tx.delete(postVotes)
                    .where(and(eq(postVotes.postId, id), eq(postVotes.userId, userId)));
                await tx.update(posts)
                    .set({ votes: sql`${posts.votes} - 1` })
                    .where(eq(posts.id, id));
                // Remove 5 XP from post owner
                await tx.update(users)
                    .set({ xp: sql`GREATEST(${users.xp} - 5, 0)` })
                    .where(eq(users.id, postOwnerId));
            } else {
                await tx.insert(postVotes).values({ postId: id, userId });
                await tx.update(posts)
                    .set({ votes: sql`${posts.votes} + 1` })
                    .where(eq(posts.id, id));
                //  Add 5 XP to post owner
                await tx.update(users)
                    .set({ xp: sql`${users.xp} + 5` })
                    .where(eq(users.id, postOwnerId));
            }
        });

        return res.status(200).json({
            success: true,
            message: alreadyVoted ? "Vote removed" : "Vote added",
            userVoted: !alreadyVoted,
        });
    } catch (error) {
        console.error("Failed to vote:", error);
        return res.status(500).json({ success: false, message: "Failed to vote" });
    }
});
