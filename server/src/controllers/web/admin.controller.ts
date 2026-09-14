import type { Request, Response } from "express";
import { desc, eq, sql } from "drizzle-orm";
import { z, ZodError } from "zod";

import { db } from "../../db/index.js";
import { posts, streaks, userProfile, users } from "../../db/schema.js";
import { parseUuidParam } from "../../utils/params.zod.js";
import { destroyCloudinaryImage } from "../../services/cloudinary.service.js";
import {
    AccessOverrideConfigurationError,
    FreeAccessServiceError,
    grantFreeAccessOverride,
    revokeFreeAccessOverrides,
} from "../../services/free-access.service.js";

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
            streakCountRows,
            userRows,
            streakRows,
        ] = await Promise.all([
            db.select({ count: sql<number>`count(*)::int` }).from(users),
            db.select({ count: sql<number>`count(*)::int` }).from(streaks),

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
                id: streaks.id,
                userId: streaks.userId,
                taskId: streaks.taskId,
                currentStreak: streaks.currentStreak,
                longestStreak: streaks.longestStreak,
            }).from(streaks).limit(limit).offset(offset),
        ]);

        const summary = {
            users: toCount(userCountRows[0]?.count),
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
                    streaksTotal: summary.streaks,
                },
                data: {
                    users: userRows,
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
        const adminUserId = req.userId?.id;
        if (!adminUserId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }

        const [existing] = await db
            .select({ id: users.id, role: users.role })
            .from(users)
            .where(eq(users.id, id))
            .limit(1);

        if (!existing) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        // `admin` is the only role written directly, because it is the only one
        // not derived from an access grant. Everything else goes through the
        // grant tables: users.role is recomputed from those by
        // syncUserMembershipRole on every profile fetch, so setting it here used
        // to be undone the next time the user opened the app -- the "I made them
        // premium and they were freemium again by morning" bug.
        if (role === "admin") {
            await db.update(users).set({ role }).where(eq(users.id, id));
        } else {
            // Dropping admin still needs a direct write first; no grant can
            // remove it, and the recomputation below preserves it otherwise.
            if (existing.role === "admin") {
                await db
                    .update(users)
                    .set({ role: "freemium" })
                    .where(eq(users.id, id));
            }

            if (role === "premium") {
                await grantFreeAccessOverride(
                    { userId: id, tier: "premium", expiresAt: null },
                    adminUserId
                );
            } else {
                await revokeFreeAccessOverrides(id, adminUserId);
            }
        }

        // Re-read rather than trusting the requested role: for premium and
        // freemium the stored value is whatever the recomputation decided, and
        // that is what the panel should display. A user holding an access code
        // they redeemed themselves stays premium after a downgrade here, and
        // this is where that shows up.
        const [user] = await db
            .select({
                id: users.id,
                username: users.username,
                email: users.email,
                role: users.role,
                xp: users.xp,
                level: users.level,
                createdAt: users.createdAt,
            })
            .from(users)
            .where(eq(users.id, id))
            .limit(1);

        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        return res.status(200).json({
            success: true,
            message:
                user.role === role
                    ? "User role updated"
                    : `User role is now ${user.role}: another active grant or subscription outranks this change.`,
            user,
        });
    } catch (error) {
        if (error instanceof FreeAccessServiceError) {
            return res.status(error.code === "NOT_FOUND" ? 404 : 400).json({
                success: false,
                message: error.message,
            });
        }
        if (error instanceof AccessOverrideConfigurationError) {
            return res.status(503).json({
                success: false,
                message: "Access-override service is unavailable",
            });
        }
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

