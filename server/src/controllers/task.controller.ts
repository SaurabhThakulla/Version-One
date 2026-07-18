import { db } from "../db/index.js";
import { tasklogs, tasks, users } from "../db/schema.js";
import express from "express"
import type { Request, Response } from "express"
import { and, asc, eq, gte, lt, sql } from "drizzle-orm";
import { EditTask, Task, UpdateTask } from "../utils/zod.js";
import { z, ZodError } from "zod";
import { parseUuidParam } from "../utils/params.zod.js";
import { getTodayKey, resolveDateKey } from "../utils/date.js";
import { syncUserDailyStreakInTransaction } from "../services/user-streak.service.js";
import { resetDailyTasksIfNeeded } from "../services/daily-task-reset.service.js";
import { getRequestDateKey, getTrustedTaskDateKey, isAllowedTaskMutationDate } from "../utils/task-security.js";
import { TASK_AURA_AMOUNT } from "../constants/aura.js";

export const TaskRouter = express.Router();

const TASK_XP_AMOUNT = TASK_AURA_AMOUNT;
const TASK_XP_DAILY_LIMIT = 20;
const TASK_XP_COMPLETED_TASK_LIMIT = TASK_XP_DAILY_LIMIT / TASK_XP_AMOUNT;
const loggedDatesQuerySchema = z.object({
    startDate: z.string().date(),
    endDate: z.string().date(),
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

TaskRouter.post("/add-task",async (req: Request, res: Response) => {
    try {
        const parse = Task.parse(req.body)
        const { title } = parse;
        const userId = req.userId!.id
         await db.insert(tasks).values({
            title,
            userId: userId,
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
        const { title } = parse
        const id = parseUuidParam(req.params.id);
        if (!id) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const userId = req.userId!.id;
        const updated = await db.update(tasks).set({ title }).where(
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
        const currentDateKey = req.headers["x-timezone-offset"] === undefined
            ? getTrustedTaskDateKey(new Date(), parse.timezoneOffsetMinutes)
            : getRequestDateKey(req.headers["x-timezone-offset"]);
        if (!isAllowedTaskMutationDate(parse.date, currentDateKey)) {
            return res.status(400).json({
                success: false,
                message: "Past task history is read-only",
            });
        }

        const dateKey = currentDateKey;
        const { start, end } = getTaskDateRange(dateKey);
        await resetDailyTasksIfNeeded(userId, currentDateKey);

        // Status toggle touches tasks, tasklogs, users, and the combined daily streak.
        // Run it all in one transaction so a mid-way failure can't desync them,
        // and so two rapid taps can't interleave their reads to farm XP.
        const result = await db.transaction(async (tx) => {
            // Serialize all task mutations for this user, including toggles of
            // different tasks, so the per-day XP cap cannot be raced.
            await tx
                .select({ id: users.id })
                .from(users)
                .where(eq(users.id, userId))
                .limit(1)
                .for("update");

            // Fetch current status BEFORE updating
            const [existing] = await tx
                .select({
                    status: tasks.status,
                    title: tasks.title,
                })
                .from(tasks)
                .where(and(eq(tasks.userId, userId), eq(tasks.id, id)))
                .limit(1)
                .for("update");

            if (!existing) {
                return { code: 404, body: { success: false, message: "Task not found" } };
            }

            const [existingLog] = await tx
                .select({
                    id: tasklogs.id,
                    xpAwarded: tasklogs.xpAwarded,
                })
                .from(tasklogs)
                .where(and(
                    eq(tasklogs.userId, userId),
                    eq(tasklogs.taskId, id),
                    gte(tasklogs.createdAt, start),
                    lt(tasklogs.createdAt, end)
                ))
                .limit(1);

            const syncTaskLog = async (xpAwarded = false) => {
                if (status) {
                    if (!existingLog) {
                        await tx.insert(tasklogs).values({
                            userId,
                            taskId: id,
                            log: existing.title,
                            xpAwarded,
                            createdAt: getTaskLogTimestamp(dateKey),
                        });
                    }

                    return;
                }

                await tx
                    .delete(tasklogs)
                    .where(and(
                        eq(tasklogs.userId, userId),
                        eq(tasklogs.taskId, id),
                        gte(tasklogs.createdAt, start),
                        lt(tasklogs.createdAt, end)
                ));
            };

            const previousStatus = existing.status;

            // No change — do nothing, prevents XP farming
            if (previousStatus === status) {
                await syncTaskLog();
                await syncUserDailyStreakInTransaction(
                    tx as unknown as typeof db,
                    userId,
                    dateKey
                );
                return { code: 200, body: { success: true, message: "No change" } };
            }

            // Daily XP is capped at TASK_XP_DAILY_LIMIT. Count only logs that
            // actually received XP so unawarded completions above the cap do not
            // prevent a later replacement for an unticked rewarded task.
            const [completedTodayRow] = await tx
                .select({ count: sql<number>`count(*)::int` })
                .from(tasklogs)
                .where(and(
                    eq(tasklogs.userId, userId),
                    eq(tasklogs.xpAwarded, true),
                    gte(tasklogs.createdAt, start),
                    lt(tasklogs.createdAt, end)
                ));
            const completedToday = Number(completedTodayRow?.count ?? 0);
            const canAwardTaskXp = completedToday < TASK_XP_COMPLETED_TASK_LIMIT;
            const shouldDeductTaskXp = existingLog?.xpAwarded === true;

            await tx.update(tasks).set({ status }).where(
                and(eq(tasks.userId, userId), eq(tasks.id, id))
            );
            await syncTaskLog(status && canAwardTaskXp);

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

            } else {
                // Untick: deduct XP, floor at 0
                if (shouldDeductTaskXp) {
                    await tx
                        .update(users)
                        .set({
                            xp: sql`CASE
                                WHEN ${users.xp} < ${TASK_XP_AMOUNT} AND ${users.level} > 1
                                THEN ((${users.level} - 1) * 100) + ${users.xp} - ${TASK_XP_AMOUNT}
                                ELSE GREATEST(${users.xp} - ${TASK_XP_AMOUNT}, 0)
                            END`,
                            level: sql`CASE
                                WHEN ${users.xp} < ${TASK_XP_AMOUNT} AND ${users.level} > 1
                                THEN ${users.level} - 1
                                ELSE ${users.level}
                            END`,
                        })
                        .where(eq(users.id, userId));
                }
            }

            await syncUserDailyStreakInTransaction(
                tx as unknown as typeof db,
                userId,
                dateKey
            );

            return { code: 200, body: { success: true, message: "Task updated" } };
        });

        return res.status(result.code).json(result.body);

    } catch (error) {
        console.error("Failed to update task:", error);
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid task update" });
        }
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
        const today = getTodayKey();
        const { start, end } = getTaskDateRange(today);
        await resetDailyTasksIfNeeded(userId, today);

        const deleted = await db.transaction(async (tx) => {
            await tx
                .select({ id: users.id })
                .from(users)
                .where(eq(users.id, userId))
                .limit(1)
                .for("update");

            const [existingTask] = await tx
                .select({ id: tasks.id })
                .from(tasks)
                .where(and(eq(tasks.userId, userId), eq(tasks.id, id)))
                .limit(1)
                .for("update");

            if (!existingTask) {
                return false;
            }

            const affectedLogs = await tx
                .select({
                    createdAt: tasklogs.createdAt,
                    xpAwarded: tasklogs.xpAwarded,
                })
                .from(tasklogs)
                .where(and(eq(tasklogs.userId, userId), eq(tasklogs.taskId, id)));
            const affectedDates = Array.from(new Set(
                affectedLogs.map((log) => log.createdAt.toISOString().slice(0, 10))
            ));
            const shouldDeductTaskXp = affectedLogs.some((log) => (
                log.xpAwarded && log.createdAt >= start && log.createdAt < end
            ));

            await tx.delete(tasks).where(
                and(
                    eq(tasks.userId, userId),
                    eq(tasks.id, id)
                )
            );

            if (shouldDeductTaskXp) {
                await tx
                    .update(users)
                    .set({
                        xp: sql`CASE
                            WHEN ${users.xp} < ${TASK_XP_AMOUNT} AND ${users.level} > 1
                            THEN ((${users.level} - 1) * 100) + ${users.xp} - ${TASK_XP_AMOUNT}
                            ELSE GREATEST(${users.xp} - ${TASK_XP_AMOUNT}, 0)
                        END`,
                        level: sql`CASE
                            WHEN ${users.xp} < ${TASK_XP_AMOUNT} AND ${users.level} > 1
                            THEN ${users.level} - 1
                            ELSE ${users.level}
                        END`,
                    })
                    .where(eq(users.id, userId));
            }

            for (const affectedDate of affectedDates) {
                await syncUserDailyStreakInTransaction(
                    tx as unknown as typeof db,
                    userId,
                    affectedDate
                );
            }

            return true;
        });

        if (!deleted) {
            return res.status(404).json({ success: false, message: "Task not found" });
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
        const { startDate, endDate } = loggedDatesQuerySchema.parse(req.query);
        const { start } = getTaskDateRange(startDate);
        const { end } = getTaskDateRange(endDate);
        const filters = and(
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

TaskRouter.get("/get-tasks", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const dateKey = resolveDateKey(req.query.date);
        const currentDateKey = getRequestDateKey(req.headers["x-timezone-offset"]);
        const isCurrentDate = dateKey === currentDateKey;
        const { start, end } = getTaskDateRange(dateKey);

        if (isCurrentDate) {
            await resetDailyTasksIfNeeded(userId, currentDateKey);
        }

        const [taskList, logList] = await Promise.all([
            db
            .select()
            .from(tasks)
            .where(eq(tasks.userId, userId))
            // Always return tasks in their creation order. Status changes must
            // not reshuffle cards after an optimistic update is reconciled.
            .orderBy(asc(tasks.createdAt), asc(tasks.id)),
            db
                .select({
                    taskId: tasklogs.taskId,
                    createdAt: tasklogs.createdAt,
                })
                .from(tasklogs)
                .where(and(
                    eq(tasklogs.userId, userId),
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
// This reset does NOT adjust XP or the combined streak — it only clears the `status` flag so
// users start a new day with tasks unchecked. Intended to be idempotent and
// safe to call daily.
TaskRouter.post("/reset-daily", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const reset = await resetDailyTasksIfNeeded(userId);
        return res.status(200).json({
            success: true,
            reset,
            message: reset ? "Tasks reset for the day" : "Tasks were already reset today",
        });
    } catch (error) {
        console.error("Failed to reset tasks:", error);
        return res.status(500).json({ success: false, message: "Failed to reset tasks" });
    }
});
