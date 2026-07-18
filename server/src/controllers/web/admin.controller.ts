import type { Request, Response } from "express";
import { desc, eq, sql } from "drizzle-orm";
import { z, ZodError } from "zod";

import { db } from "../../db/index.js";
import { posts, streaks, userProfile, users } from "../../db/schema.js";
import { parseUuidParam } from "../../utils/params.zod.js";
import { destroyCloudinaryImage } from "../../services/cloudinary.service.js";

type ResourceParams = {
    id: string;
};

const updateRoleSchema = z.object({
    role: z.enum(["freemium", "premium", "admin"]),
});

const adminDashboardQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
});

const toCount = (value: unknown) => Number(value ?? 0);

export async function getAdminDashboard(req: Request, res: Response) {
    try {
        const { page, limit } = adminDashboardQuerySchema.parse(req.query);
        const offset = (page - 1) * limit;

        const [
            userCountRows,
            postCountRows,
            streakCountRows,
            voteCountRows,
            userRows,
            postRows,
            streakRows,
        ] = await Promise.all([
            db.select({ count: sql<number>`count(*)::int` }).from(users),
            db.select({ count: sql<number>`count(*)::int` }).from(posts),
            db.select({ count: sql<number>`count(*)::int` }).from(streaks),
            db.select({ count: sql<number>`COALESCE(SUM(${posts.votes}), 0)::int` }).from(posts),

            db.select({
                id: users.id,
                username: users.username,
                email: users.email,
                role: users.role,
                xp: users.xp,
                level: users.level,
                createdAt: users.createdAt,
            }).from(users).orderBy(desc(users.createdAt)).limit(limit).offset(offset),

            db.select({
                id: posts.id,
                userId: posts.userId,
                title: posts.title,
                description: posts.description,
                votes: posts.votes,
                createdAt: posts.createdAt,
                updatedAt: posts.updatedAt,
            }).from(posts).orderBy(desc(posts.createdAt)).limit(limit).offset(offset),

            db.select({
                id: streaks.id,
                userId: streaks.userId,
                taskId: streaks.taskId,
                currentStreak: streaks.currentStreak,
                longestStreak: streaks.longestStreak,
            }).from(streaks).limit(limit).offset(offset),
        ]);

        const summary = {
            users: toCount(userCountRows[0]?.count),
            posts: toCount(postCountRows[0]?.count),
            votes: toCount(voteCountRows[0]?.count),
            streaks: toCount(streakCountRows[0]?.count),
        };

        return res.status(200).json({
            success: true,
            dashboard: {
                summary,
                pagination: {
                    page,
                    limit,
                    usersTotal: summary.users,
                    postsTotal: summary.posts,
                    streaksTotal: summary.streaks,
                },
                data: {
                    users: userRows,
                    posts: postRows,
                    streaks: streakRows,
                },
            },
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid pagination" });
        }

        console.error("Failed to fetch admin dashboard:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch admin dashboard",
        });
    }
}
export async function updateUserRole(
    req: Request<ResourceParams>,
    res: Response
) {
    try {
        const id = parseUuidParam(req.params.id);
        if (!id) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        if (id === req.userId?.id) {
            return res.status(400).json({
                success: false,
                message: "You cannot change your own admin role",
            });
        }

        const { role } = updateRoleSchema.parse(req.body);
        const [user] = await db
            .update(users)
            .set({ role })
            .where(eq(users.id, id))
            .returning({
                id: users.id,
                username: users.username,
                email: users.email,
                role: users.role,
                xp: users.xp,
                level: users.level,
                createdAt: users.createdAt,
            });

        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        return res.status(200).json({
            success: true,
            message: "User role updated",
            user,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid role" });
        }

        console.error("Failed to update user role:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update user role",
        });
    }
}

export async function deleteUser(req: Request<ResourceParams>, res: Response) {
    try {
        const id = parseUuidParam(req.params.id);
        if (!id) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        if (id === req.userId?.id) {
            return res.status(400).json({
                success: false,
                message: "You cannot delete your own account here",
            });
        }

        const [profileAssets, postAssets] = await Promise.all([
            db
                .select({
                    avatarPublicId: userProfile.avatarPublicId,
                    bannerPublicId: userProfile.bannerPublicId,
                })
                .from(userProfile)
                .where(eq(userProfile.userId, id))
                .limit(1),
            db
                .select({ publicId: posts.imagePublicId })
                .from(posts)
                .where(eq(posts.userId, id)),
        ]);

        const publicIds = [
            profileAssets[0]?.avatarPublicId,
            profileAssets[0]?.bannerPublicId,
            ...postAssets.map((asset) => asset.publicId),
        ].filter((value): value is string => Boolean(value));
        await Promise.all(
            publicIds.map((publicId) => destroyCloudinaryImage(publicId))
        );

        const deleted = await db
            .delete(users)
            .where(eq(users.id, id))
            .returning({ id: users.id });

        if (deleted.length === 0) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        return res.status(200).json({
            success: true,
            message: "User deleted",
        });
    } catch (error) {
        console.error("Failed to delete user:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to delete user",
        });
    }
}

async function deleteResource(req: Request<ResourceParams>, res: Response) {
    try {
        const id = parseUuidParam(req.params.id);
        if (!id) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const [existingPost] = await db
            .select({ imagePublicId: posts.imagePublicId })
            .from(posts)
            .where(eq(posts.id, id))
            .limit(1);
        if (!existingPost) {
            return res.status(404).json({
                success: false,
                message: "Post not found",
            });
        }
        if (existingPost.imagePublicId) {
            await destroyCloudinaryImage(existingPost.imagePublicId);
        }

        const deleted = await db
            .delete(posts)
            .where(eq(posts.id, id))
            .returning({ id: posts.id });

        if (deleted.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Post not found",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Post deleted",
        });
    } catch (error) {
        console.error("Failed to delete post:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to delete post",
        });
    }
}

export const deletePost = (req: Request<ResourceParams>, res: Response) =>
    deleteResource(req, res);
