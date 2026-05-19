import { db } from "../db/index.js";
import express from "express"
import type { Request, Response } from "express"
import { ZodError } from "zod";
import { Posts } from "../utils/zod.js";
import { posts, users, postVotes } from "../db/schema.js";
import { and, eq, sql, lt } from "drizzle-orm";


export const PostsRouter = express.Router();

PostsRouter.post("/add-post", async (req: Request, res: Response) => {
    try {
        const parse = Posts.parse(req.body)
        const { title, description } = parse;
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

        await db.insert(posts).values({
            title,
            userId,
            description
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

        return res.status(500).json({
            success: false,
            message: "Failed to create post"
        });
    }
})


PostsRouter.put("/edit-post/:id", async (req: Request, res: Response) => {
    try {
        const parse = Posts.parse(req.body);
        const { title, description } = parse;
        const { id } = req.params;
        const userId = req.userId!.id;

        if (typeof id !== "string") {
            return res.status(400).json({
                success: false,
                message: "Invalid post id"
            });
        }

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

        await db.update(posts).set({ title, description }).where(and(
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

PostsRouter.get("/get-posts", async (req: Request, res: Response) => {
    try {
        const currentUserId = req.userId!.id;

        const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
        const cursor = req.query.cursor ? new Date(req.query.cursor as string) : null;

        const postList = await db
            .select({
                id: posts.id,
                title: posts.title,
                description: posts.description,
                userId: posts.userId,
                username: users.username,
                votes: posts.votes,
                createdAt: posts.createdAt,
                updatedAt: posts.updatedAt,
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
            .leftJoin(
                postVotes,
                and(
                    eq(postVotes.postId, posts.id),
                    eq(postVotes.userId, currentUserId)
                )
            )
            .where(cursor ? lt(posts.createdAt, cursor) : undefined)
            .limit(limit + 1); // fetch one extra to check if there's a next page

        const hasNextPage = postList.length > limit;
        const pagePosts = hasNextPage ? postList.slice(0, limit) : postList;

        const scored = pagePosts
            .map(post => {
                const ageInHours =
                    (Date.now() - new Date(post.createdAt).getTime()) / 36e5;
                const score = post.votes / Math.pow(ageInHours + 2, 1.5);
                return { ...post, score };
            })
            .sort((a, b) => b.score - a.score);

        const nextCursor = hasNextPage
            ? pagePosts[pagePosts.length - 1]!.createdAt
            : null;

        return res.status(200).json({
            success: true,
            posts: scored,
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

PostsRouter.delete("/delete-post/:id", async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const userId = req.userId!.id;

        if (typeof id !== "string") {
            return res.status(400).json({
                success: false,
                message: "Invalid post id"
            });
        }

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

PostsRouter.put("/vote/:id", async (req: Request, res: Response) => {
    try {
        const { id } = req.params;
        const userId = req.userId!.id;

        const existing = await db.select().from(posts).where(eq(posts.id, id));
        if (existing.length === 0) {
            return res.status(404).json({ success: false, message: "Post not found" });
        }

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
            } else {
                await tx.insert(postVotes).values({ postId: id, userId });
                await tx.update(posts)
                    .set({ votes: sql`${posts.votes} + 1` })
                    .where(eq(posts.id, id));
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