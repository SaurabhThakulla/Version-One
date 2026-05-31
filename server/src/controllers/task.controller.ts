import { db } from "../db/index.js";
import { category, streaks, tasks, users } from "../db/schema.js";
import express from "express"
import type { Request, Response } from "express"
import { and, eq, sql } from "drizzle-orm";
import { EditTask, Task, UpdateTask } from "../utils/zod.js";
import { ZodError } from "zod";
import { parseUuidParam } from "../utils/params.zod.js";

export const TaskRouter = express.Router();

type TaskParams = {
    id: string
}

type TaskCategoryParams = {
    categoryId: string
}

TaskRouter.post("/add-task",async (req: Request, res: Response) => {
    try {
        const parse = Task.parse(req.body)
        const { title, description, categoryId } = parse;
        const userId = req.userId!.id
        const foundCategory = await db
            .select()
            .from(category)
            .where(
                and(
                    eq(category.id, categoryId),
                    eq(category.userid, userId)
                )
            );

        const existingCategory = foundCategory[0];
        if (!existingCategory) {
            return res.status(404).json({
                success: false,
                message: "Category not found"
            });
        }
         await db.insert(tasks).values({
            title,
            description: description ?? "",
            userId: userId,
            categoryId
        })
        return res.status(201).json({
            success: true,
            message: `${title} has been created`
        })

    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({
                success: false,
                message: "Invalid Input"
            })
        }
        return res.status(500).json({
            success: false,
            message: "Failed to create Task"
        })
    }
})


TaskRouter.put("/edit-task/:id", async (req: Request<TaskParams>, res: Response) => {
    try {
        const parse = EditTask.parse(req.body)
        const { title, description } = parse
        const id = parseUuidParam(req.params.id);
        if (!id) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const userId = req.userId!.id;
        await db.update(tasks).set({ title, description }).where(
            and(
                eq(tasks.userId, userId),
                eq(tasks.id, id),
            )
        )
        return res.status(200).json({
            status: true,
            message:"Task updated"
        })
        

    } catch (error) {
        console.error("Failed to edit task:", error)
        if (error instanceof ZodError) {
            return res.status(400).json({
                success: false,
                message: "Invalid Input"
            })
        }
        return res.status(500).json({
            success: false,
            message: "Failed to edit Task"
        })
    }
})

TaskRouter.put("/update-task/:id", async (req: Request<TaskParams>, res: Response) => {
    try {
        const parse = UpdateTask.parse(req.body);
        const { status } = parse;
        const id = parseUuidParam(req.params.id);
        if (!id) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const userId = req.userId!.id;

        // ✅ Fetch current status BEFORE updating
        const existing = await db
            .select({ status: tasks.status })
            .from(tasks)
            .where(and(eq(tasks.userId, userId), eq(tasks.id, id)));

        if (existing.length === 0) {
            return res.status(404).json({ success: false, message: "Task not found" });
        }

        const previousStatus = existing[0]!.status;

        // No change — do nothing, prevents XP farming
        if (previousStatus === status) {
            return res.status(200).json({ success: true, message: "No change" });
        }

        await db.update(tasks).set({ status }).where(
            and(eq(tasks.userId, userId), eq(tasks.id, id))
        );

        if (status === true) {
            // Tick: award XP + level up if threshold met
            await db
                .update(users)
                .set({
                    xp: sql`CASE WHEN ${users.xp} + 5 >= ${users.level} * 100
                                 THEN (${users.xp} + 5) - (${users.level} * 100)
                                 ELSE ${users.xp} + 5 END`,
                    level: sql`CASE WHEN ${users.xp} + 5 >= ${users.level} * 100
                                    THEN ${users.level} + 1
                                    ELSE ${users.level} END`,
                })
                .where(eq(users.id, userId));

            const existingStreak = await db
                .select()
                .from(streaks)
                .where(and(eq(streaks.userId, userId), eq(streaks.taskId, id)));

            if (existingStreak.length === 0) {
                await db.insert(streaks).values({
                    userId,
                    taskId: id,
                    currentStreak: 1,
                    longestStreak: 1,
                });
            } else {
                const current = existingStreak[0]!;
                const newStreak = current.currentStreak + 1;
                await db.update(streaks).set({
                    currentStreak: newStreak,
                    longestStreak: Math.max(newStreak, current.longestStreak),
                }).where(eq(streaks.id, current.id));
            }

        } else {
            // Untick: deduct XP, floor at 0
            await db
                .update(users)
                .set({
                    xp: sql`GREATEST(${users.xp} - 5, 0)`,
                })
                .where(eq(users.id, userId));

            //  Reset current streak (not longest — that's a personal best)
            const existingStreak = await db
                .select()
                .from(streaks)
                .where(and(eq(streaks.userId, userId), eq(streaks.taskId, id)));

            if (existingStreak.length > 0) {
                await db.update(streaks).set({
                    currentStreak: 0,
                }).where(eq(streaks.id, existingStreak[0]!.id));
            }
        }

        return res.status(200).json({ success: true, message: "Task updated" });

    } catch (error) {
        console.error("Failed to update task:", error);
        return res.status(500).json({ success: false, message: "Failed to update task" });
    }
});
TaskRouter.delete("/delete-task/:id", async (req: Request<TaskParams>, res: Response) => {
    try {
        const id = parseUuidParam(req.params.id);
        if (!id) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const userId = req.userId!.id;

        await db.delete(tasks).where(
            and(
                eq(tasks.userId, userId),
                eq(tasks.id, id)
            )
        )

        return res.status(200).json({
            success: true,
            message: "Task deleted successfully"
        })

    } catch (error) {
        console.error("Failed to delete task:", error)
        return res.status(500).json({
            success: false,
            message: "Failed to delete task"
        })
    }
})

TaskRouter.get("/get-tasks/:categoryId", async (req: Request<TaskCategoryParams>, res: Response) => {
    try {
        const categoryId = parseUuidParam(req.params.categoryId);
        if (!categoryId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const userId = req.userId!.id;

        const taskList = await db
            .select()
            .from(tasks)
            .where(
                and(
                    eq(tasks.userId, userId),
                    eq(tasks.categoryId, categoryId)
                )
            );

        return res.status(200).json({
            success: true,
            tasks: taskList,
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: "Failed to fetch tasks" });
    }
});

// Reset all tasks for the authenticated user to incomplete (status = false)
// This reset does NOT adjust XP or streaks — it only clears the `status` flag so
// users start a new day with tasks unchecked. Intended to be idempotent and
// safe to call daily.
TaskRouter.post("/reset-daily", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        await db.update(tasks).set({ status: false }).where(eq(tasks.userId, userId));
        return res.status(200).json({ success: true, message: "Tasks reset for the day" });
    } catch (error) {
        console.error("Failed to reset tasks:", error);
        return res.status(500).json({ success: false, message: "Failed to reset tasks" });
    }
});
