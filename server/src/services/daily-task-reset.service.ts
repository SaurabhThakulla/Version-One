import { and, eq, isNull, ne, or } from "drizzle-orm";

import { db } from "../db/index.js";
import { tasks, users } from "../db/schema.js";
import { getTodayKey } from "../utils/date.js";

export const resetDailyTasksIfNeeded = async (
    userId: string,
    today = getTodayKey()
) => db.transaction(async (tx) => {
    const [resetUser] = await tx
        .update(users)
        .set({ lastTaskResetDate: today })
        .where(and(
            eq(users.id, userId),
            or(
                isNull(users.lastTaskResetDate),
                ne(users.lastTaskResetDate, today)
            )
        ))
        .returning({ id: users.id });

    if (!resetUser) {
        return false;
    }

    await tx
        .update(tasks)
        .set({ status: false })
        .where(eq(tasks.userId, userId));

    return true;
});
