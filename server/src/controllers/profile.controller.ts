import { db } from "../db/index.js";
import { users, tasks, posts, streaks, postVotes } from "../db/schema.js";
import express from "express";
import type { Request, Response } from "express";
import { and, desc, eq, gte, ne, sql } from "drizzle-orm";
import { z, ZodError } from "zod";
import { syncUserMembershipRole } from "../services/membership.service.js";
import { parseUuidParam } from "../utils/params.zod.js";

export const ProfileRouter = express.Router();

const updateProfileSchema = z.object({
    username: z.string().trim().min(3).max(50),
    email: z.string().trim().email().max(254),
});

const updatePrivacySchema = z.object({
    isPrivate: z.boolean(),
});

type PublicProfileParams = {
    userId: string;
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

        return res.status(200).json({
            success: true,
            profile: {
                id: user.id,
                username: user.username,
                email: user.email,
                role: user.role,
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

ProfileRouter.patch("/me", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const parsed = updateProfileSchema.parse(req.body);
        const email = parsed.email.toLowerCase();

        const [emailOwner] = await db
            .select({ id: users.id })
            .from(users)
            .where(and(eq(users.email, email), ne(users.id, userId)))
            .limit(1);

        if (emailOwner) {
            return res.status(409).json({
                success: false,
                message: "Email is already in use",
            });
        }

        const [user] = await db
            .update(users)
            .set({
                username: parsed.username,
                email,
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

        return res.status(200).json({
            success: true,
            message: "Profile updated",
            user,
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({
                success: false,
                message: "Enter a valid username and email",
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

        // Always-visible baseline (shown even for private accounts)
        const baseProfile = {
            id: user.id,
            username: user.username,
            role: user.role,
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
