import { getSQLiteDb } from "./sqlite";

export async function clearLocalDatabaseForUser(userId: string): Promise<void> {
    const db = await getSQLiteDb();

    await db.withTransactionAsync(async () => {
        await db.runAsync(
            `DELETE FROM sync_queue
             WHERE clientMutationId IN (
                 SELECT clientMutationId FROM hydration_logs_local WHERE userId = ?
                 UNION
                 SELECT clientMutationId FROM food_logs_local WHERE userId = ?
                 UNION
                 SELECT clientMutationId FROM workout_completions_local WHERE userId = ?
             )`,
            [userId, userId, userId]
        );
        await db.runAsync("DELETE FROM hydration_logs_local WHERE userId = ?", [userId]);
        await db.runAsync("DELETE FROM food_logs_local WHERE userId = ?", [userId]);
        await db.runAsync("DELETE FROM local_food_cache WHERE userId = ?", [userId]);
        await db.runAsync("DELETE FROM workout_completions_local WHERE userId = ?", [userId]);
        await db.runAsync("DELETE FROM food_diary_logged_month_cache WHERE userId = ?", [userId]);
        await db.runAsync("DELETE FROM logged_dates_month_cache WHERE userId = ?", [userId]);
    });
}
