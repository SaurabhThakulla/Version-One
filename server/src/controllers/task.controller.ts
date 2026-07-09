import { db } from "../db/index.js";
import { category, streaks, tasklogs, tasks, users } from "../db/schema.js";
import express from "express"
import type { Request, Response } from "express"
import { and, asc, eq, gte, lt, sql } from "drizzle-orm";
import { EditTask, Task, UpdateTask } from "../utils/zod.js";
import { z, ZodError } from "zod";
import { parseUuidParam } from "../utils/params.zod.js";
import { resolveDateKey } from "../utils/date.js";

export const TaskRouter = express.Router();

const TASK_XP_AMOUNT = 5;
const TASK_XP_DAILY_LIMIT = 20;
const TASK_XP_COMPLETED_TASK_LIMIT = TASK_XP_DAILY_LIMIT / TASK_XP_AMOUNT;
const loggedDatesQuerySchema = z.object({
    startDate: z.string().date(),
    endDate: z.string().date(),
    categoryId: z.string().uuid().optional(),
}).refine((query) => query.startDate <= query.endDate, {
    message: "Invalid date range",
});

const getTaskDateRange = (dateKey: string) => {
    const start = new Date(`${dateKey}T00:00:00.000Z`);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 1);

    return { start, end };
};

const getTaskLogTimestamp = (dateKey: string) => new Date(`${dateKey}T12:00:00.000Z`);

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
        const updated = await db.update(tasks).set({ title, description }).where(
            and(
                eq(tasks.userId, userId),
                eq(tasks.id, id),
            )
        ).returning({ id: tasks.id });

        if (updated.length === 0) {
            return res.status(404).json({ success: false, message: "Task not found" });
        }

        return res.status(200).json({
            success: true,
            message: "Task updated"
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
        const dateKey = resolveDateKey(parse.date);
        const currentDateKey = resolveDateKey(parse.currentDate);
        const isCurrentDate = dateKey === currentDateKey;
        const { start, end } = getTaskDateRange(dateKey);

        // Status toggle touches four tables (tasks, tasklogs, users, streaks).
        // Run it all in one transaction so a mid-way failure can't desync them,
        // and so two rapid taps can't interleave their reads to farm XP.
        const result = await db.transaction(async (tx) => {
            // Fetch current status BEFORE updating
            const [existing] = await tx
                .select({
                    status: tasks.status,
                    categoryId: tasks.categoryId,
                    title: tasks.title,
                })
                .from(tasks)
                .where(and(eq(tasks.userId, userId), eq(tasks.id, id)))
                .limit(1);

            if (!existing) {
                return { code: 404, body: { success: false, message: "Task not found" } };
            }

            const syncTaskLog = async () => {
                if (status) {
                    const [existingLog] = await tx
                        .select({ id: tasklogs.id })
                        .from(tasklogs)
                        .where(and(
                            eq(tasklogs.userId, userId),
                            eq(tasklogs.categoryId, existing.categoryId),
                            eq(tasklogs.taskId, id),
                            gte(tasklogs.createdAt, start),
                            lt(tasklogs.createdAt, end)
                        ))
                        .limit(1);

                    if (!existingLog) {
                        await tx.insert(tasklogs).values({
                            userId,
                            categoryId: existing.categoryId,
                            taskId: id,
                            log: existing.title,
                            createdAt: getTaskLogTimestamp(dateKey),
                        });
                    }

                    return;
                }

                await tx
                    .delete(tasklogs)
                    .where(and(
                        eq(tasklogs.userId, userId),
                        eq(tasklogs.categoryId, existing.categoryId),
                        eq(tasklogs.taskId, id),
                        gte(tasklogs.createdAt, start),
                        lt(tasklogs.createdAt, end)
                    ));
            };

            if (!isCurrentDate) {
                await syncTaskLog();
                return { code: 200, body: { success: true, message: "Task log updated" } };
            }

            const previousStatus = existing.status;

            // No change — do nothing, prevents XP farming
            if (previousStatus === status) {
                await syncTaskLog();
                return { code: 200, body: { success: true, message: "No change" } };
            }

            // Daily XP is capped at TASK_XP_DAILY_LIMIT. Base the cap on how many
            // tasks were actually completed *today* (one tasklog per completion),
            // not the all-time count of tasks currently flagged done. Measured
            // before syncTaskLog so a tick excludes, and an untick includes, this task.
            const [completedTodayRow] = await tx
                .select({ count: sql<number>`count(*)::int` })
                .from(tasklogs)
                .where(and(
                    eq(tasklogs.userId, userId),
                    gte(tasklogs.createdAt, start),
                    lt(tasklogs.createdAt, end)
                ));
            const completedToday = Number(completedTodayRow?.count ?? 0);
            const canAwardTaskXp = completedToday < TASK_XP_COMPLETED_TASK_LIMIT;
            const shouldDeductTaskXp = completedToday <= TASK_XP_COMPLETED_TASK_LIMIT;

            await tx.update(tasks).set({ status }).where(
                and(eq(tasks.userId, userId), eq(tasks.id, id))
            );
            await syncTaskLog();

            if (status === true) {
                // Tick: award XP + level up if threshold met
                if (canAwardTaskXp) {
                    await tx
                        .update(users)
                        .set({
                            xp: sql`CASE WHEN ${users.xp} + ${TASK_XP_AMOUNT} >= ${users.level} * 100
                                         THEN (${users.xp} + ${TASK_XP_AMOUNT}) - (${users.level} * 100)
                                         ELSE ${users.xp} + ${TASK_XP_AMOUNT} END`,
                            level: sql`CASE WHEN ${users.xp} + ${TASK_XP_AMOUNT} >= ${users.level} * 100
                                            THEN ${users.level} + 1
                                            ELSE ${users.level} END`,
                        })
                        .where(eq(users.id, userId));
                }

                const existingStreak = await tx
                    .select()
                    .from(streaks)
                    .where(and(eq(streaks.userId, userId), eq(streaks.taskId, id)));

                if (existingStreak.length === 0) {
                    await tx.insert(streaks).values({
                        userId,
                        taskId: id,
                        currentStreak: 1,
                        longestStreak: 1,
                    });
                } else {
                    const current = existingStreak[0]!;
                    const newStreak = current.currentStreak + 1;
                    await tx.update(streaks).set({
                        currentStreak: newStreak,
                        longestStreak: Math.max(newStreak, current.longestStreak),
                    }).where(eq(streaks.id, current.id));
                }

            } else {
                // Untick: deduct XP, floor at 0
                if (shouldDeductTaskXp) {
                    await tx
                        .update(users)
                        .set({
                            xp: sql`GREATEST(${users.xp} - ${TASK_XP_AMOUNT}, 0)`,
                        })
                        .where(eq(users.id, userId));
                }

                // Reset current streak (not longest — that's a personal best)
                const existingStreak = await tx
                    .select()
                    .from(streaks)
                    .where(and(eq(streaks.userId, userId), eq(streaks.taskId, id)));

                if (existingStreak.length > 0) {
                    await tx.update(streaks).set({
                        currentStreak: 0,
                    }).where(eq(streaks.id, existingStreak[0]!.id));
                }
            }

            return { code: 200, body: { success: true, message: "Task updated" } };
        });

        return res.status(result.code).json(result.body);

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

        const [existingTask] = await db
            .select({ status: tasks.status })
            .from(tasks)
            .where(and(eq(tasks.userId, userId), eq(tasks.id, id)))
            .limit(1);

        if (!existingTask) {
            return res.status(404).json({ success: false, message: "Task not found" });
        }

        const [completedTaskCount] = await db
            .select({ count: sql<number>`count(*)::int` })
            .from(tasks)
            .where(and(eq(tasks.userId, userId), eq(tasks.status, true)));
        const shouldDeductTaskXp = existingTask.status
            && Number(completedTaskCount?.count ?? 0) <= TASK_XP_COMPLETED_TASK_LIMIT;

        await db.delete(tasks).where(
            and(
                eq(tasks.userId, userId),
                eq(tasks.id, id)
            )
        )

        if (shouldDeductTaskXp) {
            await db
                .update(users)
                .set({
                    xp: sql`GREATEST(${users.xp} - ${TASK_XP_AMOUNT}, 0)`,
                })
                .where(eq(users.id, userId));
        }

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

TaskRouter.get("/logged-dates", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const { startDate, endDate, categoryId } = loggedDatesQuerySchema.parse(req.query);
        const { start } = getTaskDateRange(startDate);
        const { end } = getTaskDateRange(endDate);
        const filters = categoryId
            ? and(
                eq(tasklogs.userId, userId),
                eq(tasklogs.categoryId, categoryId),
                gte(tasklogs.createdAt, start),
                lt(tasklogs.createdAt, end)
            )
            : and(
                eq(tasklogs.userId, userId),
                gte(tasklogs.createdAt, start),
                lt(tasklogs.createdAt, end)
            );
        const logList = await db
            .select({ createdAt: tasklogs.createdAt })
            .from(tasklogs)
            .where(filters)
            .orderBy(asc(tasklogs.createdAt));

        return res.status(200).json({
            success: true,
            message: "Fetched logged task dates",
            startDate,
            endDate,
            dates: Array.from(new Set(logList.map((log) => (
                log.createdAt.toISOString().slice(0, 10)
            )))),
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({
                success: false,
                message: "Invalid date range",
            });
        }

        console.error("Failed to fetch task logged dates:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch task logged dates",
        });
    }
});

TaskRouter.get("/get-tasks/:categoryId", async (req: Request<TaskCategoryParams>, res: Response) => {
    try {
        const categoryId = parseUuidParam(req.params.categoryId);
        if (!categoryId) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const userId = req.userId!.id;
        const dateKey = resolveDateKey(req.query.date);
        const currentDateKey = resolveDateKey(req.query.currentDate);
        const isCurrentDate = dateKey === currentDateKey;
        const { start, end } = getTaskDateRange(dateKey);

        const [taskList, logList] = await Promise.all([
            db
            .select()
            .from(tasks)
            .where(
                and(
                    eq(tasks.userId, userId),
                    eq(tasks.categoryId, categoryId)
                )
            ),
            db
                .select({
                    taskId: tasklogs.taskId,
                    createdAt: tasklogs.createdAt,
                })
                .from(tasklogs)
                .where(and(
                    eq(tasklogs.userId, userId),
                    eq(tasklogs.categoryId, categoryId),
                    gte(tasklogs.createdAt, start),
                    lt(tasklogs.createdAt, end)
                )),
        ]);
        const logsByTaskId = new Map(
            logList.map((log) => [log.taskId, log.createdAt])
        );
        const taskListForDate = taskList.map((task) => {
            const completedAt = logsByTaskId.get(task.id);

            return {
                ...task,
                status: Boolean(completedAt) || (isCurrentDate && task.status),
                completedAt: completedAt?.toISOString() ?? null,
            };
        });

        return res.status(200).json({
            success: true,
            tasks: taskListForDate,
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
