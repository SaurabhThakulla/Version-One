import { pgTable, pgEnum, uuid, text, timestamp, integer, boolean, index, uniqueIndex, primaryKey, check, date, jsonb } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { workoutSessions } from "./workout.schema.js";

export const userRole = pgEnum("user_role", ["freemium", "premium", "admin"]);
export const membershipTier = pgEnum("membership_tier", [
    "none",
    "starter",
    "premium",
]);
export type SubscriptionStatus =
    | "none"
    | "active"
    | "cancelled"
    | "grace_period"
    | "billing_issue"
    | "account_hold"
    | "paused"
    | "expired"
    | "refunded"
    | "revoked";
export const postType = pgEnum("post_type", ["community", "workout"]);
export const reportTargetType = pgEnum("report_target_type", ["post", "comment", "user"]);
export const reportReason = pgEnum("report_reason", [
    "spam",
    "harassment",
    "hate_speech",
    "sexual_content",
    "violence",
    "self_harm",
    "misinformation",
    "other",
]);
export const reportStatus = pgEnum("report_status", ["pending", "reviewing", "resolved", "dismissed"]);
export const appPlatform = pgEnum("app_platform", ["ios", "android"]);

export const users = pgTable("users", {
        id: uuid("id").primaryKey().defaultRandom(),
        username: text("username").notNull(),
        email: text("email").notNull().unique(),
        password: text("password"),
        googleId: text("google_id").unique(),
        facebookId: text("facebook_id").unique(),
        role: userRole("role").notNull().default("freemium"),
        membershipTier: membershipTier("membership_tier")
            .notNull()
            .default("none"),
        // Denormalized, server-owned subscription projection. RevenueCat (or
        // an explicit server-side override) remains authoritative; clients
        // never write these columns.
        subscriptionStatus: text("subscription_status")
            .$type<SubscriptionStatus>()
            .notNull()
            .default("none"),
        entitlementExpiresAt: timestamp("entitlement_expires_at"),
        store: text("subscription_store"),
        productId: text("subscription_product_id"),
        originalAppUserId: text("revenuecat_original_app_user_id"),
        lastRevenueCatEventAt: timestamp("last_revenuecat_event_at"),
        // Grandfathering flag for the paywall rollout. Everyone who already had
        // an account when the paywall was switched on keeps the free access they
        // signed up under; anyone created afterwards defaults to false and must
        // subscribe. Server-owned: never written from a client.
        paywallExempt: boolean("paywall_exempt").notNull().default(false),
        tokenVersion: integer("token_version").notNull().default(0),
        xp: integer("xp").notNull().default(0),
        level: integer("level").notNull().default(1),
        isPrivate: boolean("is_private").notNull().default(false),
        onboardingCompleted: boolean("onboarding_completed").notNull().default(false),
        // Tutorial ids the user has finished or skipped (see TUTORIAL_IDS in
        // profile.controller). Client-writable through PATCH /profile/me/tutorials.
        completedTutorials: jsonb("completed_tutorials")
            .$type<string[]>()
            .notNull()
            .default(sql`'[]'::jsonb`),
        lastTaskResetDate: date("last_task_reset_date"),
        // Last day this user was served their challenge list. Doubles as the
        // watermark for the uncollected-Aura sweep and as the only proof that
        // the app was actually opened on that day, which the daily_login
        // challenge has no other record of.
        lastChallengeSeenDate: date("last_challenge_seen_date"),
        lastLoginAt: timestamp("last_login_at"),
        lastActiveAt: timestamp("last_active_at"),
        createdAt: timestamp("created_at").notNull().defaultNow(),
    },
    (table) => [
        index("users_created_at_idx").on(table.createdAt),
        index("users_role_idx").on(table.role),
        index("users_last_login_at_idx").on(table.lastLoginAt),
        index("users_last_active_at_idx").on(table.lastActiveAt),
        index("users_membership_tier_idx").on(table.membershipTier),
        check(
            "users_subscription_status_valid",
            sql`${table.subscriptionStatus} in ('none', 'active', 'cancelled', 'grace_period', 'billing_issue', 'account_hold', 'paused', 'expired', 'refunded', 'revoked')`
        ),
    ]
);

export const passwordResetOtps = pgTable("password_reset_otps", {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    otp: text("otp").notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at").notNull(),
    used: boolean("used").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const signupOtps = pgTable("signup_otps", {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    otp: text("otp").notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at").notNull(),
    used: boolean("used").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const passwordResetGrants = pgTable(
    "password_reset_grants",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        tokenHash: text("token_hash").notNull().unique(),
        expiresAt: timestamp("expires_at").notNull(),
        consumedAt: timestamp("consumed_at"),
        createdAt: timestamp("created_at").notNull().defaultNow(),
    },
    (table) => [
        index("password_reset_grants_user_idx").on(table.userId),
        index("password_reset_grants_expires_idx").on(table.expiresAt),
    ]
);

export const oauthLoginCodes = pgTable(
    "oauth_login_codes",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        codeHash: text("code_hash").notNull().unique(),
        expiresAt: timestamp("expires_at").notNull(),
        consumedAt: timestamp("consumed_at"),
        createdAt: timestamp("created_at").notNull().defaultNow(),
    },
    (table) => [
        index("oauth_login_codes_user_idx").on(table.userId),
        index("oauth_login_codes_expires_idx").on(table.expiresAt),
    ]
);

export const pushNotificationTokens = pgTable(
    "push_notification_tokens",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        expoPushToken: text("expo_push_token").notNull().unique(),
        platform: text("platform").notNull(),
        createdAt: timestamp("created_at").notNull().defaultNow(),
        updatedAt: timestamp("updated_at").notNull().defaultNow(),
    },
    (table) => [
        index("push_notification_tokens_user_idx").on(table.userId),
    ]
);

// The posts/feed feature was removed from the app. These three definitions are
// retained so drizzle-kit does not generate a DROP for them and the existing
// rows survive. Only `posts.imagePublicId` is still read, by the account
// deletion paths, so a deleted user's legacy post images leave Cloudinary too.
export const posts = pgTable("posts", {
        id: uuid("id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        title: text("title").notNull(),
        description: text("description").notNull(),
        imageUrl: text("image_url"),
        imagePublicId: text("image_public_id"),
        postType: postType("post_type").notNull().default("community"),
        workoutSessionId: uuid("workout_session_id").references(() => workoutSessions.id, {
            onDelete: "set null",
        }),
        workoutSnapshot: jsonb("workout_snapshot"),
        votes: integer("votes").notNull().default(0),
        createdAt: timestamp("created_at").defaultNow().notNull(),
        updatedAt: timestamp("updated_at").defaultNow().notNull(),
    },
    (table) => [
        index("posts_user_idx").on(table.userId),
        index("posts_created_at_idx").on(table.createdAt),
        index("posts_user_created_at_idx").on(table.userId, table.createdAt),
        uniqueIndex("posts_workout_session_unique")
            .on(table.workoutSessionId)
            .where(sql`${table.workoutSessionId} IS NOT NULL`),
        check(
            "posts_workout_snapshot_required",
            sql`${table.postType} <> 'workout' OR ${table.workoutSnapshot} IS NOT NULL`
        ),
        check("posts_votes_nonnegative", sql`${table.votes} >= 0`),
    ]
);

export const postVotes = pgTable(
    "post_votes",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        postId: uuid("post_id")
            .references(() => posts.id, { onDelete: "cascade" })
            .notNull(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        createdAt: timestamp("created_at").notNull().defaultNow(),
    },
    (table) => [
        uniqueIndex("post_votes_post_user_unique").on(table.postId, table.userId),
        index("post_votes_user_idx").on(table.userId),
    ]
);

export const postComments = pgTable(
    "post_comments",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        postId: uuid("post_id")
            .references(() => posts.id, { onDelete: "cascade" })
            .notNull(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        content: text("content").notNull(),
        createdAt: timestamp("created_at").notNull().defaultNow(),
    },
    (table) => [
        index("post_comments_post_created_idx").on(
            table.postId,
            table.createdAt,
            table.id
        ),
        index("post_comments_user_idx").on(table.userId),
        check(
            "post_comments_content_length",
            sql`char_length(btrim(${table.content})) BETWEEN 1 AND 500`
        ),
    ]
);

export const profileFrames = pgTable(
    "profile_frames",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        name: text("name").notNull(),
        imageUrl: text("image_url").notNull(),
        priceCoins: integer("price_coins").notNull().default(0),
        isActive: boolean("is_active").notNull().default(true),
        createdAt: timestamp("created_at").notNull().defaultNow(),
        updatedAt: timestamp("updated_at").notNull().defaultNow(),
    },
    (table) => [
        index("profile_frames_active_idx").on(table.isActive),
        check(
            "profile_frames_price_coins_nonnegative",
            sql`${table.priceCoins} >= 0`
        ),
    ]
);

export const userProfile = pgTable("user_profile", {
    userId: uuid("user_id")
        .primaryKey()
        .references(() => users.id, { onDelete: "cascade" }),
    avatarUrl: text("avatar_url"),
    avatarPublicId: text("avatar_public_id"),
    bannerUrl: text("banner_url"),
    bannerPublicId: text("banner_public_id"),
    activeFrameId: uuid("active_frame_id").references(() => profileFrames.id, {
        onDelete: "set null",
    }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const userOwnedFrames = pgTable(
    "user_owned_frames",
    {
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        frameId: uuid("frame_id")
            .references(() => profileFrames.id, { onDelete: "cascade" })
            .notNull(),
        purchasedAt: timestamp("purchased_at").notNull().defaultNow(),
    },
    (table) => [
        primaryKey({ columns: [table.userId, table.frameId] }),
        index("user_owned_frames_user_idx").on(table.userId),
    ]
);

// The tasks feature was removed from the app. These two definitions are
// retained so drizzle-kit does not generate a DROP for them and the existing
// tasks/tasklogs rows survive. Nothing reads or writes them at runtime.
export const tasks = pgTable("tasks", {
        id: uuid("task_id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        title: text("title").notNull(),
        status: boolean("done").default(false).notNull(),
        createdAt: timestamp("created_at").notNull().defaultNow(),
    },
    (table) => [
        index("tasks_user_idx").on(table.userId),
        index("tasks_user_status_idx").on(table.userId, table.status),
    ]
);

export const tasklogs = pgTable("tasklogs", {
    id: uuid("tasklog_id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
        .references(() => users.id, { onDelete: "cascade" })
        .notNull(),
    taskId: uuid("task_id")
        .references(() => tasks.id, { onDelete: "cascade" }) 
        .notNull(),
    log: text("log").notNull(),
    xpAwarded: boolean("xp_awarded").default(false).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const streaks = pgTable("streaks", {
        id: uuid("streak_id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        taskId: uuid("task_id")
            .references(() => tasks.id, { onDelete: "cascade" })
            .notNull(),
        currentStreak: integer("current_streak").notNull().default(0),
        longestStreak: integer("longest_streak").notNull().default(0),
    },
    (table) => [
        index("streaks_user_idx").on(table.userId),
        index("streaks_task_idx").on(table.taskId),
    ]
);

export const userStreakDays = pgTable(
    "user_streak_days",
    {
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        streakDate: date("streak_date").notNull(),
        createdAt: timestamp("created_at").notNull().defaultNow(),
    },
    (table) => [
        primaryKey({ columns: [table.userId, table.streakDate] }),
        index("user_streak_days_date_idx").on(table.streakDate),
    ]
);

export const userStreakStats = pgTable(
    "user_streak_stats",
    {
        userId: uuid("user_id")
            .primaryKey()
            .references(() => users.id, { onDelete: "cascade" }),
        currentStreak: integer("current_streak").notNull().default(0),
        longestStreak: integer("longest_streak").notNull().default(0),
        lastQualifiedDate: date("last_qualified_date"),
        createdAt: timestamp("created_at").notNull().defaultNow(),
        updatedAt: timestamp("updated_at").notNull().defaultNow(),
    },
    (table) => [
        check("user_streak_stats_current_nonnegative", sql`${table.currentStreak} >= 0`),
        check("user_streak_stats_longest_nonnegative", sql`${table.longestStreak} >= 0`),
        index("user_streak_stats_last_qualified_idx").on(table.lastQualifiedDate),
    ]
);


export const userFollows = pgTable("user_follows",{
        followerId: uuid("follower_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        followingId: uuid("following_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        createdAt: timestamp("created_at").defaultNow().notNull(),
    },
    (table) => [
        primaryKey({ columns: [table.followerId, table.followingId] }),
        check("user_follows_not_self", sql`${table.followerId} <> ${table.followingId}`),
        index("user_follows_follower_idx").on(table.followerId),
        index("user_follows_following_idx").on(table.followingId),
    ]
);

export const userBlocks = pgTable(
    "user_blocks",
    {
        blockerId: uuid("blocker_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        blockedId: uuid("blocked_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        createdAt: timestamp("created_at").notNull().defaultNow(),
    },
    (table) => [
        primaryKey({ columns: [table.blockerId, table.blockedId] }),
        check("user_blocks_not_self", sql`${table.blockerId} <> ${table.blockedId}`),
        index("user_blocks_blocker_idx").on(table.blockerId),
        index("user_blocks_blocked_idx").on(table.blockedId),
    ]
);

export const contentReports = pgTable(
    "content_reports",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        reporterId: uuid("reporter_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        targetType: reportTargetType("target_type").notNull(),
        targetId: uuid("target_id").notNull(),
        targetAuthorId: uuid("target_author_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        reason: reportReason("reason").notNull(),
        details: text("details"),
        status: reportStatus("status").notNull().default("pending"),
        reviewedBy: uuid("reviewed_by").references(() => users.id, {
            onDelete: "set null",
        }),
        reviewedAt: timestamp("reviewed_at"),
        createdAt: timestamp("created_at").notNull().defaultNow(),
        updatedAt: timestamp("updated_at").notNull().defaultNow(),
    },
    (table) => [
        uniqueIndex("content_reports_reporter_target_unique").on(
            table.reporterId,
            table.targetType,
            table.targetId
        ),
        index("content_reports_status_created_idx").on(table.status, table.createdAt),
        index("content_reports_target_author_idx").on(table.targetAuthorId),
        check(
            "content_reports_details_length",
            sql`${table.details} IS NULL OR char_length(${table.details}) <= 1000`
        ),
    ]
);

// Force-update gate: one row per platform. The mobile app is blocked from
// launching whenever its bundled version is below minimumVersion. Deliberately
// minimal - just what the block screen needs - so it can be edited via the
// admin API without a server redeploy, which is the entire point of the
// feature (ship a hard-blocking version bump without waiting on a new build).
export const appVersionRequirements = pgTable("app_version_requirements", {
    platform: appPlatform("platform").primaryKey(),
    minimumVersion: text("minimum_version").notNull(),
    updateUrl: text("update_url"),
    message: text("message"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export * from "./workout.schema.js";
export * from "./activity.schema.js";
export * from "./hydration.schema.js";
export * from "./food.schema.js";
export * from "./shop.schema.js";
export * from "./mutations.schema.js";
export * from "./xp.schema.js";
export * from './revenuecat.schema.js';
export * from "./free-access.schema.js";
export * from "./usage-credits.schema.js";
