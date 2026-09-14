import { sql } from "drizzle-orm";
import {
    check,
    pgTable,
    pgEnum,
    uuid,
    text,
    timestamp,
    integer,
    jsonb,
    uniqueIndex,
    index,
    numeric,
    date,
} from "drizzle-orm/pg-core";

import { users } from "./schema.js";
import { coinTransactions } from "./shop.schema.js";

/* -------------------- ENUMS -------------------- */

export const gpsActivityType = pgEnum("gps_activity_type", ["run", "ride"]);

/* -------------------- ACTIVITY TABLE -------------------- */

/**
 * A finished GPS activity (run or ride).
 *
 * Activities are recorded on the device and uploaded once, when the user
 * finishes. There is no "active" row here on purpose: a live activity lives in
 * the client's SQLite database until it is completed, so a run in progress
 * costs the API nothing and survives losing connectivity entirely.
 *
 * Units are SI throughout -- metres, seconds, metres per second -- and the
 * clients format them. Mixing km here and m there is how pace maths goes wrong
 * in one place and not the other.
 */
export const gpsActivities = pgTable("gps_activities", {
        id: uuid("gps_activity_id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        type: gpsActivityType("type").notNull(),
        title: text("title").notNull().default(""),

        /**
         * The device's id for this upload, unique per user.
         *
         * Deliberately a column here rather than only a `processed_mutations`
         * claim. A phone that loses the response to a successful upload retries
         * it, and this lets the retry be answered with the activity that was
         * actually stored -- the completion screen needs the real id, and a bare
         * "already processed" would strand it.
         */
        clientMutationId: text("client_mutation_id").notNull(),

        startedAt: timestamp("started_at").notNull(),
        endedAt: timestamp("ended_at").notNull(),
        // Wall-clock time between start and finish, including pauses.
        elapsedSeconds: integer("elapsed_seconds").notNull().default(0),
        // Time actually spent moving. Pace and average speed are derived from
        // this, which is why it is stored rather than recomputed: the samples
        // that produced it are simplified away before upload.
        movingSeconds: integer("moving_seconds").notNull().default(0),

        distanceMeters: numeric("distance_meters", { precision: 12, scale: 2 })
            .notNull()
            .default("0"),
        calories: numeric("calories", { precision: 10, scale: 2 })
            .notNull()
            .default("0"),
        averageSpeed: numeric("average_speed", { precision: 8, scale: 3 })
            .notNull()
            .default("0"),
        maxSpeed: numeric("max_speed", { precision: 8, scale: 3 })
            .notNull()
            .default("0"),
        // Null when the device never reported usable altitude. Left null rather
        // than defaulted to 0 so the clients can omit the metric instead of
        // claiming a flat route they never measured.
        elevationGainMeters: numeric("elevation_gain_meters", {
            precision: 8,
            scale: 1,
        }),
        elevationLossMeters: numeric("elevation_loss_meters", {
            precision: 8,
            scale: 1,
        }),

        startLatitude: numeric("start_latitude", { precision: 9, scale: 6 }),
        startLongitude: numeric("start_longitude", { precision: 9, scale: 6 }),
        endLatitude: numeric("end_latitude", { precision: 9, scale: 6 }),
        endLongitude: numeric("end_longitude", { precision: 9, scale: 6 }),

        /**
         * The route, Douglas-Peucker simplified on the device and stored as an
         * encoded polyline (the Google algorithm, precision 5).
         *
         * A one-hour ride produces thousands of fixes. Kept as raw JSON that is
         * roughly 60 bytes per point and unreadable to Postgres either way;
         * encoded it is closer to 6, and it is still exactly the points that
         * were recorded -- simplification drops redundant collinear fixes, it
         * does not invent or smooth any.
         */
        routePolyline: text("route_polyline").notNull().default(""),
        routePointCount: integer("route_point_count").notNull().default(0),
        // Recorded before simplification, so the clients can tell a sparse route
        // from a heavily simplified one.
        sampleCount: integer("sample_count").notNull().default(0),

        // Map framing without decoding the polyline first.
        boundsMinLatitude: numeric("bounds_min_latitude", { precision: 9, scale: 6 }),
        boundsMinLongitude: numeric("bounds_min_longitude", { precision: 9, scale: 6 }),
        boundsMaxLatitude: numeric("bounds_max_latitude", { precision: 9, scale: 6 }),
        boundsMaxLongitude: numeric("bounds_max_longitude", { precision: 9, scale: 6 }),

        /** Recording provenance: platform, whether background tracking ran, and
         *  how many GPS fixes were rejected as implausible. Diagnostic only. */
        metadata: jsonb("metadata").$type<Record<string, unknown>>(),

        // The user's local calendar day, resolved from their timezone offset the
        // same way workout sessions resolve theirs, so history groups by the day
        // they actually ran rather than by UTC.
        activityDate: date("activity_date").notNull(),
        createdAt: timestamp("created_at").notNull().defaultNow(),
        updatedAt: timestamp("updated_at").notNull().defaultNow(),
    },
    (table) => [
        uniqueIndex("gps_activities_user_mutation_unique").on(
            table.userId,
            table.clientMutationId
        ),
        index("gps_activities_user_started_idx").on(table.userId, table.startedAt),
        index("gps_activities_user_type_idx").on(table.userId, table.type),
        index("gps_activities_user_date_idx").on(table.userId, table.activityDate),
    ]
);

/* -------------------- SPLITS TABLE -------------------- */

/**
 * Per-kilometre splits, computed on the device from the full sample set before
 * it is simplified away.
 *
 * A separate table rather than a JSON column because splits are read on their
 * own (the detail screen's timeline) and their row count is bounded by the
 * distance -- a marathon is 42 rows, not an unbounded blob.
 */
export const gpsActivitySplits = pgTable("gps_activity_splits", {
        id: uuid("gps_activity_split_id").primaryKey().defaultRandom(),
        activityId: uuid("gps_activity_id")
            .references(() => gpsActivities.id, { onDelete: "cascade" })
            .notNull(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        // 1-based. The final split is usually a partial kilometre.
        splitIndex: integer("split_index").notNull(),
        distanceMeters: numeric("distance_meters", { precision: 10, scale: 2 })
            .notNull()
            .default("0"),
        movingSeconds: integer("moving_seconds").notNull().default(0),
        elevationGainMeters: numeric("elevation_gain_meters", {
            precision: 8,
            scale: 1,
        }),
        createdAt: timestamp("created_at").notNull().defaultNow(),
    },
    (table) => [
        uniqueIndex("gps_activity_splits_activity_index_unique").on(
            table.activityId,
            table.splitIndex
        ),
        index("gps_activity_splits_user_idx").on(table.userId),
    ]
);

/* -------------------- START CHARGES -------------------- */

/**
 * One paid start of a run or a ride.
 *
 * The free tier pays a small coin toll per activity. This table is the
 * user-facing half of that debit: the matching `coin_transactions` row is the
 * money, and this row is what it bought. They are written in one transaction,
 * because a debit without a charge would take coins for nothing and a charge
 * without a debit would be free.
 *
 * Rows are never deleted, and are not consumed either. A charge buys the act of
 * starting, not a token to be redeemed later -- the client is already recording
 * by the time the response lands, and refusing to record a run someone has begun
 * because a receipt went missing would be the worst possible failure here.
 *
 * `activityId` is filled in when the activity is finally uploaded, which is what
 * lets a charge be reconciled with the run it paid for. It stays null for a run
 * that was started and then discarded; that is a real outcome, not an error.
 */
export const activityStartCharges = pgTable(
    "activity_start_charges",
    {
        id: uuid("charge_id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        activityType: gpsActivityType("activity_type").notNull(),
        coinsSpent: integer("coins_spent").notNull(),
        transactionId: uuid("transaction_id")
            .references(() => coinTransactions.id, { onDelete: "restrict" })
            .notNull(),
        activityId: uuid("activity_id").references(() => gpsActivities.id, {
            onDelete: "set null",
        }),
        createdAt: timestamp("created_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    },
    (table) => [
        index("activity_start_charges_user_created_idx").on(
            table.userId,
            table.createdAt
        ),
        check("activity_start_charges_coins_positive", sql`${table.coinsSpent} > 0`),
    ]
);
