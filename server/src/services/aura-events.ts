import { sql } from "drizzle-orm";

import { POST_VOTE_AURA_AMOUNT, TASK_AURA_AMOUNT } from "../constants/aura.js";

/**
 * The shared source of truth for Aura earned during a time window.
 * Leaderboards and profile charts use this same event list so their totals match.
 */
export const buildAuraEventsSql = (start: Date, end: Date) => sql`
    SELECT
        tasklogs.user_id,
        ${TASK_AURA_AMOUNT}::int AS amount,
        tasklogs.created_at AS occurred_at
    FROM tasklogs
    WHERE tasklogs.xp_awarded = true
      AND tasklogs.created_at >= ${start}
      AND tasklogs.created_at < ${end}

    UNION ALL

    SELECT
        daily_xp_rewards.user_id,
        daily_xp_rewards.xp_awarded::int AS amount,
        daily_xp_rewards.created_at AS occurred_at
    FROM daily_xp_rewards
    WHERE daily_xp_rewards.created_at >= ${start}
      AND daily_xp_rewards.created_at < ${end}

    UNION ALL

    SELECT
        posts.user_id,
        ${POST_VOTE_AURA_AMOUNT}::int AS amount,
        post_votes.created_at AS occurred_at
    FROM post_votes
    INNER JOIN posts ON posts.id = post_votes.post_id
    WHERE post_votes.created_at >= ${start}
      AND post_votes.created_at < ${end}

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
