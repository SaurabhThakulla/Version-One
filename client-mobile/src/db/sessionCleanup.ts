import { getSQLiteDb } from "./sqlite";

export async function clearLocalDatabaseForUser(userId: string): Promise<void> {
    const db = await getSQLiteDb();

    await db.withTransactionAsync(async () => {
        await db.runAsync(
            `DELETE FROM sync_queue
             WHERE clientMutationId IN (
                 SELECT clientMutationId FROM food_logs_local WHERE userId = ?
                 UNION
                 SELECT clientMutationId FROM workout_completions_local WHERE userId = ?
                 UNION
                 SELECT clientMutationId FROM activity_uploads_local WHERE userId = ?
             )`,
            [userId, userId, userId]
        );
        await db.runAsync("DELETE FROM food_logs_local WHERE userId = ?", [userId]);
        await db.runAsync("DELETE FROM local_food_cache WHERE userId = ?", [userId]);
        await db.runAsync("DELETE FROM workout_completions_local WHERE userId = ?", [userId]);
        await db.runAsync("DELETE FROM food_diary_logged_month_cache WHERE userId = ?", [userId]);
        await db.runAsync("DELETE FROM logged_dates_month_cache WHERE userId = ?", [userId]);
        // Location history is the most sensitive thing this database holds. A
        // signed-out account must not leave a recorded route, or an in-progress
        // recording, sitting on a shared device.
        await db.runAsync(
            `DELETE FROM activity_samples
             WHERE recordingId IN (
                 SELECT recordingId FROM activity_recordings WHERE userId = ?
             )`,
            [userId]
        );
        await db.runAsync("DELETE FROM activity_recordings WHERE userId = ?", [userId]);
        await db.runAsync("DELETE FROM activity_uploads_local WHERE userId = ?", [userId]);
    });
}
