import { db } from "../db/index.js";
import { users, tasks, posts, streaks, postVotes } from "../db/schema.js";
import express from "express";
import type { Request, Response } from "express";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { z, ZodError } from "zod";
import { syncUserMembershipRole } from "../services/membership.service.js";
import { parseUuidParam } from "../utils/params.zod.js";
import {
    CloudinaryUploadError,
    uploadImageToCloudinary,
} from "../services/cloudinary.service.js";
import {
    equipProfileBanner,
    equipProfileFrame,
    getProfileCustomization,
    ProfileCustomizationError,
    setProfileAvatarUrl,
    setProfileBannerUrl,
} from "../services/profile-customization.service.js";
import { requireAdmin } from "../middleware/role.middleware.js";

export const ProfileRouter = express.Router();

// Email is intentionally not editable — only the username can be changed.
// Any `email` sent by older clients is ignored (non-strict object strips it).
const updateProfileSchema = z.object({
    username: z.string().trim().min(3).max(50),
});

const updatePrivacySchema = z.object({
    isPrivate: z.boolean(),
});

const uploadProfileImageSchema = z.object({
    image: z.string().trim().min(1, "Image is required"),
    mimeType: z.string().trim().max(100).optional(),
}).strict();

const equipFrameSchema = z.object({
    frameId: z.string().uuid().nullable().optional(),
}).strict();

const equipBannerSchema = z.object({
    bannerId: z.string().trim().min(1).max(120).nullable().optional(),
}).strict();

type PublicProfileParams = {
    userId: string;
};

const handleProfileCustomizationError = (
    error: unknown,
    res: Response,
    fallbackMessage: string
) => {
    if (error instanceof ZodError) {
        return res.status(400).json({
            success: false,
            message: "Invalid profile customization request",
        });
    }

    if (error instanceof CloudinaryUploadError || error instanceof ProfileCustomizationError) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message,
        });
    }

    console.error(fallbackMessage, error);
    return res.status(500).json({
        success: false,
        message: fallbackMessage,
    });
};

// Tasks completed today for a user
async function getTasksDoneToday(userId: string) {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const result = await db
        .select({ count: sql<number>`count(*)` })
        .from(tasks)
        .where(
            and(
                eq(tasks.userId, userId),
                eq(tasks.status, true),
                gte(tasks.createdAt, todayStart)
            )
        );

    return Number(result[0]?.count || 0);
}

// Tasks completed per day for the last 7 days
async function getWeeklyActivity(userId: string) {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    return db
        .select({
            day: sql<string>`TO_CHAR(${tasks.createdAt}, 'Dy')`,
            count: sql<number>`count(*)`,
        })
        .from(tasks)
        .where(
            and(
                eq(tasks.userId, userId),
                eq(tasks.status, true),
                gte(tasks.createdAt, sevenDaysAgo)
            )
        )
        .groupBy(sql`TO_CHAR(${tasks.createdAt}, 'Dy'), DATE(${tasks.createdAt})`)
        .orderBy(sql`DATE(${tasks.createdAt})`);
}

// Current + longest streak for a user
async function getStreaks(userId: string) {
    const result = await db
        .select({
            currentStreak: sql<number>`MAX(${streaks.currentStreak})`,
            longestStreak: sql<number>`MAX(${streaks.longestStreak})`,
        })
        .from(streaks)
        .where(eq(streaks.userId, userId));

    return {
        currentStreak: Number(result[0]?.currentStreak || 0),
        longestStreak: Number(result[0]?.longestStreak || 0),
    };
}

ProfileRouter.get("/me", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        await syncUserMembershipRole(userId);

        // User base info
        const userResult = await db
            .select({
                id: users.id,
                username: users.username,
                email: users.email,
                role: users.role,
                xp: users.xp,
                level: users.level,
                isPrivate: users.isPrivate,
                createdAt: users.createdAt,
            })
            .from(users)
            .where(eq(users.id, userId));

        const user = userResult[0];
        if (!user) return res.status(404).json({ success: false, message: "User not found" });

        // Tasks done today
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);

        const tasksDoneToday = await db
            .select({ count: sql<number>`count(*)` })
            .from(tasks)
            .where(
                and(
                    eq(tasks.userId, userId),
                    eq(tasks.status, true),
                    gte(tasks.createdAt, todayStart)
                )
            );

        // Weekly activity — tasks completed per day for last 7 days
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
        sevenDaysAgo.setHours(0, 0, 0, 0);

        const weeklyActivity = await db
            .select({
                day: sql<string>`TO_CHAR(${tasks.createdAt}, 'Dy')`,
                count: sql<number>`count(*)`,
            })
            .from(tasks)
            .where(
                and(
                    eq(tasks.userId, userId),
                    eq(tasks.status, true),
                    gte(tasks.createdAt, sevenDaysAgo)
                )
            )
            .groupBy(sql`TO_CHAR(${tasks.createdAt}, 'Dy'), DATE(${tasks.createdAt})`)
            .orderBy(sql`DATE(${tasks.createdAt})`);

        // Current streak
        const streakResult = await db
            .select({
                currentStreak: sql<number>`MAX(${streaks.currentStreak})`,
                longestStreak: sql<number>`MAX(${streaks.longestStreak})`,
            })
            .from(streaks)
            .where(eq(streaks.userId, userId));

        // User's posts
        const userPosts = await db
            .select({
                id: posts.id,
                title: posts.title,
                description: posts.description,
                imageUrl: posts.imageUrl,
                votes: posts.votes,
                createdAt: posts.createdAt,
                updatedAt: posts.updatedAt,
            })
            .from(posts)
            .where(eq(posts.userId, userId))
            .orderBy(sql`${posts.createdAt} DESC`)
            .limit(10);

        // XP to next level (100 XP per level)
        const xpForNextLevel = user.level * 100;

        const customization = await getProfileCustomization(user.id);

        return res.status(200).json({
            success: true,
            profile: {
                id: user.id,
                username: user.username,
                email: user.email,
                role: user.role,
                avatarUrl: customization.avatarUrl,
                bannerUrl: customization.bannerUrl,
                activeFrame: customization.activeFrame,
                xp: user.xp,
                level: user.level,
                isPrivate: user.isPrivate,
                xpForNextLevel,
                tasksDoneToday: Number(tasksDoneToday[0]?.count || 0),
                currentStreak: Number(streakResult[0]?.currentStreak || 0),
                longestStreak: Number(streakResult[0]?.longestStreak || 0),
                weeklyActivity,
                posts: userPosts,
            },
        });

    } catch (error) {
        console.error("Failed to fetch profile:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch profile" });
    }
});

ProfileRouter.post("/avatar", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const { image, mimeType } = uploadProfileImageSchema.parse(req.body);
        const upload = await uploadImageToCloudinary({
            image,
            mimeType,
            folder: "aura/profile-avatars",
        });
        const customization = await setProfileAvatarUrl(userId, upload.secureUrl);

        return res.status(200).json({
            success: true,
            message: "Profile avatar updated",
            profile: customization,
        });
    } catch (error) {
        return handleProfileCustomizationError(
            error,
            res,
            "Failed to update profile avatar"
        );
    }
});

// Custom banner uploads are restricted to admins (requireAdmin → 403 for
// regular users). Regular users get banners through the shop: purchase, then
// equip via /banner/equip below.
ProfileRouter.post("/banner", requireAdmin, async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const { image, mimeType } = uploadProfileImageSchema.parse(req.body);
        const upload = await uploadImageToCloudinary({
            image,
            mimeType,
            folder: "aura/profile-banners",
        });
        const customization = await setProfileBannerUrl(userId, upload.secureUrl);

        return res.status(200).json({
            success: true,
            message: "Profile banner updated",
            profile: customization,
        });
    } catch (error) {
        return handleProfileCustomizationError(
            error,
            res,
            "Failed to update profile banner"
        );
    }
});

ProfileRouter.post("/banner/equip", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const { bannerId } = equipBannerSchema.parse(req.body);
        const customization = await equipProfileBanner(userId, bannerId ?? null);

        return res.status(200).json({
            success: true,
            message: bannerId ? "Profile banner equipped" : "Profile banner removed",
            profile: customization,
        });
    } catch (error) {
        return handleProfileCustomizationError(
            error,
            res,
            "Failed to equip profile banner"
        );
    }
});

ProfileRouter.post("/frame/equip", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const { frameId } = equipFrameSchema.parse(req.body);
        const customization = await equipProfileFrame(userId, frameId ?? null);

        return res.status(200).json({
            success: true,
            message: frameId ? "Profile frame equipped" : "Profile frame removed",
            profile: customization,
        });
    } catch (error) {
        return handleProfileCustomizationError(
            error,
            res,
            "Failed to equip profile frame"
        );
    }
});

ProfileRouter.patch("/me", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const parsed = updateProfileSchema.parse(req.body);

        const [user] = await db
            .update(users)
            .set({
                username: parsed.username,
            })
            .where(eq(users.id, userId))
            .returning({
                id: users.id,
                username: users.username,
                email: users.email,
                role: users.role,
            });

        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        const customization = await getProfileCustomization(user.id);

        return res.status(200).json({
            success: true,
            message: "Profile updated",
            user,
            profile: customization,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({
                success: false,
                message: "Enter a valid username",
            });
        }

        console.error("Failed to update profile:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update profile",
        });
    }
});

// Toggle account privacy (private = only name, streak and level are public)
ProfileRouter.patch("/me/privacy", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const { isPrivate } = updatePrivacySchema.parse(req.body);

        const [user] = await db
            .update(users)
            .set({ isPrivate })
            .where(eq(users.id, userId))
            .returning({ id: users.id, isPrivate: users.isPrivate });

        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        return res.status(200).json({
            success: true,
            message: isPrivate ? "Account is now private" : "Account is now public",
            isPrivate: user.isPrivate,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({
                success: false,
                message: "isPrivate must be a boolean",
            });
        }

        console.error("Failed to update privacy:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update privacy",
        });
    }
});

ProfileRouter.delete("/me", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;

        const [deletedUser] = await db
            .delete(users)
            .where(eq(users.id, userId))
            .returning({ id: users.id });

        if (!deletedUser) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        return res.status(200).json({
            success: true,
            message: "Account deleted",
        });
    } catch (error) {
        console.error("Failed to delete account:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to delete account",
        });
    }
});

// Public profile of another user. Respects the target's privacy setting:
// private accounts expose only name, level and streak (Instagram-style).
ProfileRouter.get("/:userId", async (req: Request<PublicProfileParams>, res: Response) => {
    try {
        const viewerId = req.userId!.id;
        const targetId = parseUuidParam(req.params.userId);

        if (!targetId) {
            return res.status(400).json({ success: false, message: "Invalid user id" });
        }

        const [user] = await db
            .select({
                id: users.id,
                username: users.username,
                role: users.role,
                level: users.level,
                xp: users.xp,
                isPrivate: users.isPrivate,
                createdAt: users.createdAt,
            })
            .from(users)
            .where(eq(users.id, targetId))
            .limit(1);

        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        const isOwnProfile = viewerId === user.id;
        const { currentStreak, longestStreak } = await getStreaks(user.id);
        const customization = await getProfileCustomization(user.id);

        // Always-visible baseline (shown even for private accounts)
        const baseProfile = {
            id: user.id,
            username: user.username,
            role: user.role,
            avatarUrl: customization.avatarUrl,
            bannerUrl: customization.bannerUrl,
            activeFrame: customization.activeFrame,
            level: user.level,
            currentStreak,
            isPrivate: user.isPrivate,
            isOwnProfile,
            joinedAt: user.createdAt,
        };

        // Private and not the owner → return the limited view only
        if (user.isPrivate && !isOwnProfile) {
            return res.status(200).json({
                success: true,
                profile: { ...baseProfile, isAccessible: false },
            });
        }

        // Public (or own) → return the full profile
        const xpForNextLevel = user.level * 100;
        const [tasksDoneToday, weeklyActivity, userPosts] = await Promise.all([
            getTasksDoneToday(user.id),
            getWeeklyActivity(user.id),
            db
                .select({
                    id: posts.id,
                    title: posts.title,
                    description: posts.description,
                    imageUrl: posts.imageUrl,
                    votes: posts.votes,
                    createdAt: posts.createdAt,
                    updatedAt: posts.updatedAt,
                })
                .from(posts)
                .where(eq(posts.userId, user.id))
                .orderBy(desc(posts.createdAt))
                .limit(10),
        ]);

        return res.status(200).json({
            success: true,
            profile: {
                ...baseProfile,
                isAccessible: true,
                xp: user.xp,
                xpForNextLevel,
                longestStreak,
                tasksDoneToday,
                weeklyActivity,
                posts: userPosts,
            },
        });
    } catch (error) {
        console.error("Failed to fetch public profile:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch profile",
        });
    }
});
