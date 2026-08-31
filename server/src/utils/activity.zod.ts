import { z } from "zod";

/**
 * An activity is recorded entirely on the device, so everything here is
 * untrusted input. The bounds below are deliberately generous -- they exist to
 * reject impossible or abusive payloads, not to second-guess an unusually long
 * ride. Derived values (average speed, pace) are recomputed on the server from
 * distance and moving time rather than accepted from the client.
 */

const MAX_ELAPSED_SECONDS = 24 * 60 * 60;
const MAX_DISTANCE_METERS = 1_000_000;
/** ~800 simplified points at the widest realistic encoding cost per point. */
const MAX_POLYLINE_LENGTH = 24_000;
const MAX_SPLITS = 500;

const latitudeSchema = z.number().finite().min(-90).max(90);
const longitudeSchema = z.number().finite().min(-180).max(180);

const isoDateTimeSchema = z
    .string()
    .trim()
    .min(1)
    .refine(
        (value) => !Number.isNaN(Date.parse(value)),
        { message: "Invalid timestamp" }
    );

const coordinateSchema = z.object({
    latitude: latitudeSchema,
    longitude: longitudeSchema,
});

const splitSchema = z.object({
    splitIndex: z.number().int().min(1).max(MAX_SPLITS),
    distanceMeters: z.number().finite().min(0).max(MAX_DISTANCE_METERS),
    movingSeconds: z.number().int().min(0).max(MAX_ELAPSED_SECONDS),
    elevationGainMeters: z.number().finite().min(0).max(20_000).nullable().optional(),
});

export const activityCreateSchema = z
    .object({
        // Required: it is what makes a retried upload return the activity that
        // was already saved instead of creating a duplicate run.
        clientMutationId: z.string().trim().min(8).max(120),
        type: z.enum(["run", "ride"]),
        title: z.string().trim().max(80).optional().default(""),

        startedAt: isoDateTimeSchema,
        endedAt: isoDateTimeSchema,
        elapsedSeconds: z.number().int().min(0).max(MAX_ELAPSED_SECONDS),
        movingSeconds: z.number().int().min(0).max(MAX_ELAPSED_SECONDS),

        distanceMeters: z.number().finite().min(0).max(MAX_DISTANCE_METERS),
        calories: z.number().finite().min(0).max(50_000).optional().default(0),
        maxSpeed: z.number().finite().min(0).max(60).optional().default(0),
        // Null means "the device never gave us usable altitude", which is a
        // different answer from zero and is stored as such.
        elevationGainMeters: z.number().finite().min(0).max(20_000).nullable().optional(),
        elevationLossMeters: z.number().finite().min(0).max(20_000).nullable().optional(),

        startCoordinate: coordinateSchema.nullable().optional(),
        endCoordinate: coordinateSchema.nullable().optional(),

        routePolyline: z.string().max(MAX_POLYLINE_LENGTH).optional().default(""),
        routePointCount: z.number().int().min(0).max(100_000).optional().default(0),
        sampleCount: z.number().int().min(0).max(1_000_000).optional().default(0),
        bounds: z
            .object({
                minLatitude: latitudeSchema,
                minLongitude: longitudeSchema,
                maxLatitude: latitudeSchema,
                maxLongitude: longitudeSchema,
            })
            .nullable()
            .optional(),

        splits: z.array(splitSchema).max(MAX_SPLITS).optional().default([]),
        metadata: z.record(z.string(), z.unknown()).nullable().optional(),
    })
    .refine(
        (payload) => Date.parse(payload.endedAt) > Date.parse(payload.startedAt),
        { message: "endedAt must be after startedAt", path: ["endedAt"] }
    )
    .refine(
        (payload) => payload.movingSeconds <= payload.elapsedSeconds,
        { message: "movingSeconds cannot exceed elapsedSeconds", path: ["movingSeconds"] }
    )
    .refine(
        (payload) => {
            const bounds = payload.bounds;
            if (!bounds) return true;
            return (
                bounds.minLatitude <= bounds.maxLatitude &&
                bounds.minLongitude <= bounds.maxLongitude
            );
        },
        { message: "Invalid route bounds", path: ["bounds"] }
    )
    .refine(
        (payload) => {
            // A distance with no moving time is not a rounding artefact, it is a
            // teleport. Anything that claims metres covered has to claim seconds
            // spent covering them.
            if (payload.distanceMeters < 1) return true;
            return payload.movingSeconds > 0;
        },
        { message: "A route with distance needs moving time", path: ["movingSeconds"] }
    )
    .refine(
        (payload) => {
            // Upper bound on average speed by activity type. Well clear of a
            // world-record pace, so it only catches spoofed or corrupt uploads.
            if (payload.movingSeconds <= 0) return true;
            const averageSpeed = payload.distanceMeters / payload.movingSeconds;
            const limit = payload.type === "run" ? 12.5 : 30;
            return averageSpeed <= limit;
        },
        { message: "Average speed is not plausible for this activity", path: ["distanceMeters"] }
    );

export const activityListQuerySchema = z.object({
    type: z.enum(["run", "ride"]).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional().default(30),
    offset: z.coerce.number().int().min(0).max(100_000).optional().default(0),
});

export type ActivityCreateInput = z.infer<typeof activityCreateSchema>;
