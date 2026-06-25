import { eq, sql } from "drizzle-orm";

import { db } from "../db/index.js";
import { tasks } from "../db/schema.js";

export type TaskSummary = {
    total: number;
    completed: number;
};

export const getTaskSummary = async (userId: string): Promise<TaskSummary> => {
    const [summary] = await db
        .select({
            total: sql<number>`count(*)`,
            completed: sql<number>`COALESCE(SUM(CASE WHEN ${tasks.status} THEN 1 ELSE 0 END), 0)`,
        })
        .from(tasks)
        .where(eq(tasks.userId, userId));

    return {
        total: Number(summary?.total ?? 0),
        completed: Number(summary?.completed ?? 0),
    };
};
