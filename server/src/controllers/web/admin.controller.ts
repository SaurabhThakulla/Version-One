import type { Request, Response } from "express";
import { desc } from "drizzle-orm";
import { db } from "../../db/index.js";
import { category, posts, streaks, tasks, users } from "../../db/schema.js";

export async function getAdminDashboard(_req: Request, res: Response) {
    try {
        const [userRows, categoryRows, taskRows, postRows, streakRows] = await Promise.all([
            db.select({
                id: users.id,
                username: users.username,
                email: users.email,
                xp: users.xp,
                level: users.level,
                createdAt: users.createdAt,
            }).from(users).orderBy(desc(users.createdAt)),

            db.select({
                id: category.id,
                userid: category.userid,
                title: category.title,
                createdAt: category.createdAt,
            }).from(category).orderBy(desc(category.createdAt)),

            db.select({
                id: tasks.id,
                userId: tasks.userId,
                categoryId: tasks.categoryId,
                title: tasks.title,
                description: tasks.description,
                status: tasks.status,
                createdAt: tasks.createdAt,
            }).from(tasks).orderBy(desc(tasks.createdAt)),

            db.select({
                id: posts.id,
                userId: posts.userId,
                title: posts.title,
                description: posts.description,
                votes: posts.votes,
                createdAt: posts.createdAt,
                updatedAt: posts.updatedAt,
            }).from(posts).orderBy(desc(posts.createdAt)),

            db.select({
                id: streaks.id,
                userId: streaks.userId,
                taskId: streaks.taskId,
                currentStreak: streaks.currentStreak,
                longestStreak: streaks.longestStreak,
            }).from(streaks),
        ]);

        const summary = {
            users: userRows.length,
            categories: categoryRows.length,
            tasks: taskRows.length,
            completedTasks: taskRows.filter((t) => t.status).length,
            posts: postRows.length,
            votes: postRows.reduce((total, post) => total + post.votes, 0),
            streaks: streakRows.length,
        };

        return res.status(200).json({
            success: true,
            dashboard: {
                summary,
                data: {
                    users: userRows,
                    categories: categoryRows,
                    tasks: taskRows,
                    posts: postRows,
                    streaks: streakRows,
                },
            },
        });
    } catch (error) {
        console.error("Failed to fetch admin dashboard:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch admin dashboard",
        });
    }
}