import { sql } from "drizzle-orm";

import { db } from "../db/index.js";
import {
    buildProfileAuraActivity,
    getAuraActivityQueryStart,
    type AuraActivityBucket,
} from "./aura-activity-period.js";
import { buildAuraEventsSql } from "./aura-events.js";

type AuraActivityBucketRow = {
    bucket_start: Date | string;
    aura: number;
};

const toBucket = (row: AuraActivityBucketRow): AuraActivityBucket => ({
    start: row.bucket_start instanceof Date
        ? row.bucket_start
        : new Date(row.bucket_start),
    aura: Number(row.aura),
});

export const getProfileAuraActivity = async (
    userId: string,
    includePremium: boolean,
    now: Date = new Date()
) => {
    const queryStart = getAuraActivityQueryStart(now, includePremium);
    const result = await db.execute<AuraActivityBucketRow>(sql`
        WITH aura_events AS (
            ${buildAuraEventsSql(queryStart, now)}
        )
        SELECT
            date_trunc('day', aura_events.occurred_at) AS bucket_start,
            SUM(aura_events.amount)::int AS aura
        FROM aura_events
        WHERE aura_events.user_id = ${userId}
        GROUP BY date_trunc('day', aura_events.occurred_at)

        ORDER BY bucket_start ASC
    `);

    const dailyBuckets = result.rows.map(toBucket);

    return buildProfileAuraActivity(dailyBuckets, includePremium, now);
};
