/**
 * End-to-end: does a workout actually reach the profile graph?
 *
 * The unit tests around this cover pure arithmetic. They cannot answer the
 * question that mattered -- whether a finished workout produces the muscle
 * impacts the radar is drawn from -- because that happens inside a database
 * transaction in the finish controller. Every bug found in this area so far
 * lived exactly there, so this drives the real routers against a real
 * PostgreSQL and asserts on the rows that come out.
 *
 * Runs only when a local test database is configured. It writes and deletes
 * rows, so it refuses to run against anything that is not localhost -- the
 * repository's default DATABASE_URL points at production.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import fs from "node:fs";
import path from "node:path";

import express from "express";
import type { Express } from "express";

const TEST_ENV_FILE = ".env.local-test";

const readTestDatabaseUrl = (): string | null => {
    const file = path.resolve(process.cwd(), TEST_ENV_FILE);
    if (!fs.existsSync(file)) {
        return null;
    }

    for (const line of fs.readFileSync(file, "utf-8").split("\n")) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
        const [key, ...rest] = trimmed.split("=");
        if (key?.trim() !== "DATABASE_URL") continue;
        const value = rest.join("=").trim().replace(/^["']|["']$/g, "");
        // A production connection string must never reach a test that writes.
        return /@(localhost|127\.0\.0\.1)[:/]/.test(value) ? value : null;
    }

    return null;
};

const testDatabaseUrl = readTestDatabaseUrl();

describe(
    "workout finish -> muscle impacts",
    { skip: testDatabaseUrl ? false : "no local test database configured" },
    () => {
        let app: Express;
        let db: any;
        let schema: any;
        let server: import("node:http").Server;
        let request: (
            method: "get" | "post",
            url: string,
            body?: unknown
        ) => Promise<{ status: number; body: any }>;

        const userId = "00000000-0000-4000-8000-00000000f001";
        let role = "premium";
        const catalogId = "00000000-0000-4000-8000-00000000f002";
        const muscleId = "00000000-0000-4000-8000-00000000f003";
        // Slugs are unique across the catalogue, and a developer database
        // usually has the real seed in it. Namespacing the fixtures keeps this
        // from colliding with a real "lats" or a real exercise.
        const runId = `it${Date.now()}`;
        const muscleName = `Lats ${runId}`;

        before(async () => {
            process.env.DATABASE_URL = testDatabaseUrl!;

            // Imported after DATABASE_URL is set: the pool is built at module
            // load, so an earlier import would bind to the default connection.
            ({ db } = await import("../src/db/index.js"));
            schema = await import("../src/db/workout.schema.js");
            const { users } = await import("../src/db/schema.js");
            const { workoutRouter } = await import(
                "../src/controllers/workout/workout.controller.js"
            );

            app = express();
            app.use(express.json());
            // Stands in for the auth middleware. The routers read `req.userId`
            // and nothing else, so this exercises the real handlers without
            // needing a signed token or the paid-access gate.
            app.use((req, _res, next) => {
                (req as any).userId = { id: userId, role };
                next();
            });
            app.use("/workouts", workoutRouter);

            const { eq } = await import("drizzle-orm");
            await db.delete(users).where(eq(users.id, userId));
            await db.insert(users).values({
                id: userId,
                username: "integration-test",
                email: `integration-${Date.now()}@test.local`,
                password: "not-a-real-hash",
            });

            await db.delete(schema.muscleGroups).where(eq(schema.muscleGroups.id, muscleId));
            await db.insert(schema.muscleGroups).values({
                id: muscleId,
                name: muscleName,
                slug: `lats-${runId}`,
                parentSlug: "back",
                level: "muscle",
            });

            await db
                .delete(schema.exerciseCatalog)
                .where(eq(schema.exerciseCatalog.id, catalogId));
            await db.insert(schema.exerciseCatalog).values({
                id: catalogId,
                name: "Integration Pull Up",
                slug: `integration-pull-up-${runId}`,
                equipment: "Bodyweight",
                trackingType: "strength",
            });
            await db.insert(schema.exerciseMuscleTargets).values({
                exerciseId: catalogId,
                muscleGroupId: muscleId,
                percentage: 100,
            });

            const { default: http } = await import("node:http");
            server = http.createServer(app);
            // Bound explicitly to loopback: an ephemeral port on the default
            // interface is not always what 127.0.0.1 resolves to on Windows.
            await new Promise<void>((resolve) =>
                server.listen(0, "127.0.0.1", () => resolve())
            );
            const port = (server.address() as any).port;

            request = async (method, url, body) => {
                const response = await fetch(`http://127.0.0.1:${port}${url}`, {
                    method: method.toUpperCase(),
                    headers: { "content-type": "application/json" },
                    ...(body ? { body: JSON.stringify(body) } : {}),
                });
                const text = await response.text();
                return {
                    status: response.status,
                    body: text ? JSON.parse(text) : null,
                };
            };

        });

        after(async () => {
            if (server) {
                await new Promise<void>((resolve) => server.close(() => resolve()));
            }
            if (!db) {
                return;
            }

            // Cascades clear the splits, sessions, sets and impacts this made.
            const { eq } = await import("drizzle-orm");
            const { users } = await import("../src/db/schema.js");
            await db.delete(users).where(eq(users.id, userId));
            await db
                .delete(schema.exerciseCatalog)
                .where(eq(schema.exerciseCatalog.id, catalogId));
            await db
                .delete(schema.muscleGroups)
                .where(eq(schema.muscleGroups.id, muscleId));
            const { pool } = await import("../src/db/index.js");
            await pool.end();
        });

        /**
         * The exact flow the app performs for "Empty Workout": create a
         * throwaway split, add an exercise to it (which the server gives a
         * default set of 0 reps / 0 weight), then upload the finish.
         */
        const runEmptyWorkout = async (
            finishPayload: (setId: string, exerciseId: string) => unknown
        ) => {
            const splitResponse = await request("post", "/workouts/splits", {
                title: "Empty Workout",
                description: "__temporary_workout__",
            });
            assert.equal(splitResponse.status, 201, "split should be created");
            const splitId = splitResponse.body.split?.id ?? splitResponse.body.splitId;

            const exerciseResponse = await request(
                "post",
                `/workouts/splits/${splitId}/exercises`,
                {
                    exerciseCatalogId: catalogId,
                    title: "Integration Pull Up",
                    targetMuscle: "Lats",
                    orderIndex: 0,
                }
            );
            assert.equal(exerciseResponse.status, 201, "exercise should be created");
            const exercise = exerciseResponse.body.exercise;
            const defaultSet = exercise.sets[0];

            // The default set is the crux: it exists on the server as 0/0, and
            // the reps and weight the user typed live only on the device.
            assert.equal(defaultSet.reps, 0);
            assert.equal(defaultSet.weight, 0);

            const startResponse = await request("post", "/workouts/sessions/start", {
                splitId,
                notes: "",
            });
            assert.ok(
                startResponse.status === 200 || startResponse.status === 201,
                `session should start, got ${startResponse.status}`
            );
            const sessionId = startResponse.body.session.id;

            const finishResponse = await request(
                "post",
                `/workouts/sessions/${sessionId}/finish`,
                finishPayload(defaultSet.id, exercise.id)
            );

            return { splitId, sessionId, exercise, defaultSet, finishResponse };
        };

        const readImpacts = async (sessionId: string) => {
            const { and, eq } = await import("drizzle-orm");
            return db
                .select()
                .from(schema.workoutMuscleImpacts)
                .where(
                    and(
                        eq(schema.workoutMuscleImpacts.sessionId, sessionId),
                        eq(schema.workoutMuscleImpacts.userId, userId)
                    )
                );
        };

        const readSessionSets = async (sessionId: string) => {
            const { and, eq } = await import("drizzle-orm");
            return db
                .select()
                .from(schema.workoutSessionSets)
                .where(
                    and(
                        eq(schema.workoutSessionSets.sessionId, sessionId),
                        eq(schema.workoutSessionSets.userId, userId)
                    )
                );
        };

        it("an empty workout carrying its performed sets reaches the graph", async () => {
            const { sessionId, finishResponse } = await runEmptyWorkout(
                (setId, exerciseId) => ({
                    clientMutationId: `integration-performed-${Date.now()}`,
                    durationMinutes: 42,
                    localDate: new Date().toISOString().slice(0, 10),
                    completedSetIds: [setId],
                    // What the device actually logged, which is what the app now
                    // sends. Deliberately different from the plan's 0/0.
                    exercises: [
                        {
                            workoutExerciseId: exerciseId,
                            exerciseCatalogId: catalogId,
                            nameSnapshot: "Integration Pull Up",
                            orderIndex: 0,
                            sets: [
                                {
                                    setNumber: 1,
                                    reps: 10,
                                    weight: 60,
                                    distanceKm: 0,
                                    durationMinutes: 0,
                                    isCompleted: true,
                                },
                            ],
                        },
                    ],
                })
            );

            assert.equal(finishResponse.status, 200, "finish should succeed");
            assert.equal(finishResponse.body.session.status, "completed");

            const sets = await readSessionSets(sessionId);
            assert.equal(sets.length, 1);
            assert.equal(sets[0].reps, 10, "the logged reps must be recorded");
            assert.equal(
                Number(sets[0].weight),
                60,
                "the logged weight must be recorded, not the plan's zero"
            );

            const impacts = await readImpacts(sessionId);
            assert.equal(impacts.length, 1, "the workout must produce a muscle impact");
            assert.equal(
                Number(impacts[0].volume),
                600,
                "volume is what the radar scores; zero here is an invisible workout"
            );
            assert.equal(impacts[0].muscleNameSnapshot, muscleName);
        });

        it("the same workout sent the old way records nothing to score", async () => {
            // The regression this whole investigation started from: sending only
            // the ticked set ids makes the server read reps and weight back off
            // the plan, where an empty workout's default set is still 0/0.
            const { sessionId, finishResponse } = await runEmptyWorkout((setId) => ({
                clientMutationId: `integration-legacy-${Date.now()}`,
                durationMinutes: 42,
                localDate: new Date().toISOString().slice(0, 10),
                completedSetIds: [setId],
            }));

            assert.equal(finishResponse.status, 200);

            const impacts = await readImpacts(sessionId);
            const volume = impacts.reduce(
                (sum: number, row: any) => sum + Number(row.volume),
                0
            );

            assert.equal(
                volume,
                0,
                "documents the old behaviour: no volume, so nothing for the radar"
            );
        });

        it("a stale session is closed out and its throwaway split reclaimed", async () => {
            const { splitId, sessionId } = await runEmptyWorkout((setId) => ({
                clientMutationId: `integration-stale-${Date.now()}`,
                completedSetIds: [setId],
            }));

            const { and, eq } = await import("drizzle-orm");
            const { cancelStaleWorkoutSessions } = await import(
                "../src/controllers/workout/workout.service.js"
            );

            // Re-open it and backdate the start past the six-hour window.
            await db
                .update(schema.workoutSessions)
                .set({
                    status: "active",
                    finishedAt: null,
                    startedAt: new Date(Date.now() - 7 * 60 * 60 * 1000),
                })
                .where(eq(schema.workoutSessions.id, sessionId));
            await db.insert(schema.workoutSplits).values({
                id: splitId,
                userId,
                title: "Empty Workout",
                description: "__temporary_workout__",
            }).onConflictDoNothing();
            await db
                .update(schema.workoutSessions)
                .set({ splitId })
                .where(eq(schema.workoutSessions.id, sessionId));

            await cancelStaleWorkoutSessions(userId);

            const [session] = await db
                .select()
                .from(schema.workoutSessions)
                .where(eq(schema.workoutSessions.id, sessionId));
            assert.equal(
                session.status,
                "cancelled",
                "a session stuck past six hours must be closed, not left active"
            );

            const splits = await db
                .select()
                .from(schema.workoutSplits)
                .where(
                    and(
                        eq(schema.workoutSplits.id, splitId),
                        eq(schema.workoutSplits.userId, userId)
                    )
                );
            assert.equal(
                splits.length,
                0,
                "the one-time split should be reclaimed with its session"
            );
        });

        it("a create sent again returns the first row instead of a second one", async () => {
            const { eq } = await import("drizzle-orm");
            const send = async (url: string, body: object) => {
                // Two at once, as when a timed-out request is still running.
                const results = await Promise.all([
                    request("post", url, body),
                    request("post", url, body),
                ]);
                const later = await request("post", url, body);
                assert.deepEqual(results.map((result) => result.status).sort(), [200, 201]);
                assert.equal(later.status, 200);
                assert.equal(later.body.replayed, true);
                return [...results, later].map((result) => result.body);
            };
            const onlyId = (ids: string[]) => {
                assert.equal(new Set(ids).size, 1);
                return ids[0]!;
            };

            const splitBody = { title: "Repeat Day", clientMutationId: `${runId}-split` };
            const splitId = onlyId((await send("/workouts/splits", splitBody)).map((body) => body.split.id));

            const exercises = await send(`/workouts/splits/${splitId}/exercises`, {
                title: "Bench Press",
                clientMutationId: `${runId}-exercise`,
            });
            const exerciseId = onlyId(exercises.map((body) => body.exercise.id));
            // The app removes this blank set, so a retry has to name it as well.
            onlyId(exercises.map((body) => body.exercise.sets[0].id));

            const setId = onlyId((await send(`/workouts/exercises/${exerciseId}/sets`, {
                setNumber: 1,
                reps: 10,
                weight: 60,
                clientMutationId: `${runId}-set`,
            })).map((body) => body.set.id));

            const exerciseRows = await db.select().from(schema.workoutExercises)
                .where(eq(schema.workoutExercises.splitId, splitId));
            const setRows = await db.select().from(schema.workoutSets)
                .where(eq(schema.workoutSets.exerciseId, exerciseId));
            assert.equal(exerciseRows.length, 1);
            assert.equal(setRows.length, 2, "the blank set and the one that was sent");
            assert.ok(setRows.some((row: any) => row.id === setId));

            // Deleted since: a late retry must not bring it back.
            await db.delete(schema.workoutSplits).where(eq(schema.workoutSplits.id, splitId));
            assert.equal((await request("post", "/workouts/splits", splitBody)).status, 404);
        });

        it("the routine limit refuses a new routine but not a repeat of the last one", async () => {
            const { eq } = await import("drizzle-orm");
            role = "user";
            try {
                const body = (n: number) => ({ title: `Routine ${n}`, clientMutationId: `${runId}-limit-${n}` });
                const ids: string[] = [];
                for (let n = 1; n <= 5; n += 1) {
                    const created = await request("post", "/workouts/splits", body(n));
                    assert.equal(created.status, 201);
                    ids.push(created.body.split.id);
                }
                const repeat = await request("post", "/workouts/splits", body(5));
                assert.equal(repeat.status, 200);
                assert.equal(repeat.body.split.id, ids[4]);

                const refused = await request("post", "/workouts/splits", body(6));
                assert.equal(refused.status, 422);
                assert.equal(refused.body.code, "ROUTINE_LIMIT_REACHED");

                // The refusal left no claim behind, so it works once there is room.
                await db.delete(schema.workoutSplits).where(eq(schema.workoutSplits.id, ids[0]!));
                assert.equal((await request("post", "/workouts/splits", body(6))).status, 201);
            } finally {
                role = "premium";
            }
        });

        it("creates without an id still make a row each time", async () => {
            const first = await request("post", "/workouts/splits", { title: "Older App" });
            const second = await request("post", "/workouts/splits", { title: "Older App" });
            assert.deepEqual([first.status, second.status], [201, 201]);
            assert.notEqual(first.body.split.id, second.body.split.id);
        });

        it("an abandoned empty-workout split is collected", async () => {
            // Tapping Empty Workout creates the split before anything is done
            // with it, so backing out leaves one behind. Nothing collected them
            // and they are invisible in the app, which is how they piled up.
            const { eq, and } = await import("drizzle-orm");
            const { deleteAbandonedTemporarySplits } = await import(
                "../src/controllers/workout/workout.service.js"
            );

            const created = await request("post", "/workouts/splits", {
                title: "Empty Workout",
                description: "__temporary_workout__",
            });
            const splitId = created.body.split?.id ?? created.body.splitId;

            await db
                .update(schema.workoutSplits)
                .set({ createdAt: new Date(Date.now() - 7 * 60 * 60 * 1000) })
                .where(eq(schema.workoutSplits.id, splitId));

            await deleteAbandonedTemporarySplits(userId);

            const remaining = await db
                .select()
                .from(schema.workoutSplits)
                .where(and(
                    eq(schema.workoutSplits.id, splitId),
                    eq(schema.workoutSplits.userId, userId)
                ));
            assert.equal(remaining.length, 0, "the abandoned split should be gone");
        });

        it("a fresh empty-workout split is not collected", async () => {
            const { eq, and } = await import("drizzle-orm");
            const { deleteAbandonedTemporarySplits } = await import(
                "../src/controllers/workout/workout.service.js"
            );

            const created = await request("post", "/workouts/splits", {
                title: "Empty Workout",
                description: "__temporary_workout__",
            });
            const splitId = created.body.split?.id ?? created.body.splitId;

            await deleteAbandonedTemporarySplits(userId);

            const remaining = await db
                .select()
                .from(schema.workoutSplits)
                .where(and(
                    eq(schema.workoutSplits.id, splitId),
                    eq(schema.workoutSplits.userId, userId)
                ));
            assert.equal(
                remaining.length,
                1,
                "deleting a split someone just started on would lose their workout"
            );
        });

        it("a session inside the window is left alone", async () => {
            const { sessionId } = await runEmptyWorkout((setId) => ({
                clientMutationId: `integration-fresh-${Date.now()}`,
                completedSetIds: [setId],
            }));

            const { eq } = await import("drizzle-orm");
            const { cancelStaleWorkoutSessions } = await import(
                "../src/controllers/workout/workout.service.js"
            );

            await db
                .update(schema.workoutSessions)
                .set({
                    status: "active",
                    finishedAt: null,
                    startedAt: new Date(Date.now() - 60 * 60 * 1000),
                })
                .where(eq(schema.workoutSessions.id, sessionId));

            await cancelStaleWorkoutSessions(userId);

            const [session] = await db
                .select()
                .from(schema.workoutSessions)
                .where(eq(schema.workoutSessions.id, sessionId));
            assert.equal(
                session.status,
                "active",
                "reaping a workout someone is still doing would be worse than the bug"
            );
        });
    }
);
