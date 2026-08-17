import { sql } from "drizzle-orm";

/**
 * The shared source of truth for Aura earned during a time window.
 * Leaderboards and profile charts use this same event list so their totals match.
 *
 * The tasks feature was removed, so tasklogs no longer contributes here. Totals
 * are recomputed from this list on every read rather than stored, so Aura that
 * was previously earned from tasks no longer counts towards any window.
 */
export const buildAuraEventsSql = (start: Date, end: Date) => sql`
    SELECT
        daily_xp_rewards.user_id,
        daily_xp_rewards.xp_awarded::int AS amount,
        daily_xp_rewards.created_at AS occurred_at
    FROM daily_xp_rewards
    WHERE daily_xp_rewards.created_at >= ${start}
      AND daily_xp_rewards.created_at < ${end}

    UNION ALL

    SELECT
        food_storage.created_by AS user_id,
        food_storage.verification_reward_xp::int AS amount,
        food_storage.verification_rewarded_at AS occurred_at
    FROM food_storage
    WHERE food_storage.verification_rewarded_at >= ${start}
      AND food_storage.verification_rewarded_at < ${end}
      AND food_storage.verification_reward_xp > 0
`;
