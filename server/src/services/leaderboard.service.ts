import { sql } from "drizzle-orm";

import { POST_VOTE_AURA_AMOUNT, TASK_AURA_AMOUNT } from "../constants/aura.js";
import { db } from "../db/index.js";
import {
    getLeaderboardWindow,
    type LeaderboardPeriod,
    type LeaderboardWindow,
} from "./leaderboard-period.js";

const LEADERBOARD_LIMIT = 10;

export type LeaderboardEntry = {
    userId: string;
    username: string;
    avatarUrl: string | null;
    bannerUrl: string | null;
    activeFrame: {
        id: string;
        name: string;
        imageUrl: string;
        priceCoins: number;
    } | null;
    rank: number;
    aura: number;
};

export type LeaderboardPeriodSnapshot = {
    period: LeaderboardPeriod;
    windowStart: string;
    windowEnd: string;
    nextResetAt: string;
    leaders: LeaderboardEntry[];
    currentUser: LeaderboardEntry;
};

export type LeaderboardSnapshot = Record<LeaderboardPeriod, LeaderboardPeriodSnapshot>;

export type LeaderboardStoreInput = {
    period: LeaderboardPeriod;
    window: LeaderboardWindow;
    currentUserId: string;
    limit: number;
};

/**
 * This is the only storage contract used by the leaderboard service.
 * A future Redis implementation can use sorted sets and hashes while the
 * controller and mobile response stay unchanged.
 */
export interface LeaderboardStore {
    getPeriod(input: LeaderboardStoreInput): Promise<LeaderboardPeriodSnapshot>;
}

type LeaderboardDatabaseRow = {
    user_id: string;
    username: string;
    avatar_url: string | null;
    banner_url: string | null;
    frame_id: string | null;
    frame_name: string | null;
    frame_image_url: string | null;
    frame_price_coins: number | null;
    leaderboard_rank: number;
    aura: number;
};

const mapDatabaseRow = (row: LeaderboardDatabaseRow): LeaderboardEntry => ({
    userId: row.user_id,
    username: row.username,
    avatarUrl: row.avatar_url,
    bannerUrl: row.banner_url,
    activeFrame:
        row.frame_id && row.frame_name && row.frame_image_url
            ? {
                id: row.frame_id,
                name: row.frame_name,
                imageUrl: row.frame_image_url,
                priceCoins: Number(row.frame_price_coins ?? 0),
            }
            : null,
    rank: Number(row.leaderboard_rank),
    aura: Number(row.aura),
});

/**
 * Aura currently comes from existing source-of-truth tables. Keeping the
 * aggregation here avoids duplicating balances or changing the reward system.
 */
export const databaseLeaderboardStore: LeaderboardStore = {
    async getPeriod({ period, window, currentUserId, limit }) {
        const result = await db.execute<LeaderboardDatabaseRow>(sql`
            WITH aura_events AS (
                SELECT
                    tasklogs.user_id,
                    ${TASK_AURA_AMOUNT}::int AS amount
                FROM tasklogs
                WHERE tasklogs.xp_awarded = true
                  AND tasklogs.created_at >= ${window.start}
                  AND tasklogs.created_at < ${window.end}

                UNION ALL

                SELECT
                    daily_xp_rewards.user_id,
                    daily_xp_rewards.xp_awarded::int AS amount
                FROM daily_xp_rewards
                WHERE daily_xp_rewards.created_at >= ${window.start}
                  AND daily_xp_rewards.created_at < ${window.end}

                UNION ALL

                SELECT
                    posts.user_id,
                    ${POST_VOTE_AURA_AMOUNT}::int AS amount
                FROM post_votes
                INNER JOIN posts ON posts.id = post_votes.post_id
                WHERE post_votes.created_at >= ${window.start}
                  AND post_votes.created_at < ${window.end}

                UNION ALL

                SELECT
                    food_storage.created_by AS user_id,
                    food_storage.verification_reward_xp::int AS amount
                FROM food_storage
                WHERE food_storage.verification_rewarded_at >= ${window.start}
                  AND food_storage.verification_rewarded_at < ${window.end}
                  AND food_storage.verification_reward_xp > 0
            ),
            aura_totals AS (
                SELECT
                    aura_events.user_id,
                    SUM(aura_events.amount)::int AS aura
                FROM aura_events
                GROUP BY aura_events.user_id
            ),
            ranked_users AS (
                SELECT
                    users.id AS user_id,
                    users.username,
                    user_profile.avatar_url,
                    user_profile.banner_url,
                    profile_frames.id AS frame_id,
                    profile_frames.name AS frame_name,
                    profile_frames.image_url AS frame_image_url,
                    profile_frames.price_coins AS frame_price_coins,
                    COALESCE(aura_totals.aura, 0)::int AS aura,
                    (ROW_NUMBER() OVER (
                        ORDER BY
                            COALESCE(aura_totals.aura, 0) DESC,
                            users.created_at ASC,
                            users.id ASC
                    ))::int AS leaderboard_rank
                FROM users
                LEFT JOIN aura_totals ON aura_totals.user_id = users.id
                LEFT JOIN user_profile ON user_profile.user_id = users.id
                LEFT JOIN profile_frames ON profile_frames.id = user_profile.active_frame_id
            )
            SELECT
                ranked_users.user_id,
                ranked_users.username,
                ranked_users.avatar_url,
                ranked_users.banner_url,
                ranked_users.frame_id,
                ranked_users.frame_name,
                ranked_users.frame_image_url,
                ranked_users.frame_price_coins,
                ranked_users.leaderboard_rank,
                ranked_users.aura
            FROM ranked_users
            WHERE ranked_users.leaderboard_rank <= ${limit}
               OR ranked_users.user_id = ${currentUserId}
            ORDER BY ranked_users.leaderboard_rank ASC
        `);

        const entries = result.rows.map(mapDatabaseRow);
        const currentUser = entries.find((entry) => entry.userId === currentUserId);

        if (!currentUser) {
            throw new Error("Authenticated user is missing from the leaderboard");
        }

        return {
            period,
            windowStart: window.start.toISOString(),
            windowEnd: window.end.toISOString(),
            nextResetAt: window.end.toISOString(),
            leaders: entries.filter((entry) => entry.rank <= limit),
            currentUser,
        };
    },
};

// Redis can become the active store later without changing the API response,
// controller, or mobile client. Keep the database store as its fallback.
export const leaderboardStore: LeaderboardStore = databaseLeaderboardStore;

export async function getLeaderboardSnapshot(
    currentUserId: string,
    store: LeaderboardStore = leaderboardStore,
    now: Date = new Date()
): Promise<LeaderboardSnapshot> {
    const getPeriod = (period: LeaderboardPeriod) => store.getPeriod({
        period,
        window: getLeaderboardWindow(period, now),
        currentUserId,
        limit: LEADERBOARD_LIMIT,
    });

    const [daily, weekly, monthly] = await Promise.all([
        getPeriod("daily"),
        getPeriod("weekly"),
        getPeriod("monthly"),
    ]);

    return { daily, weekly, monthly };
}
