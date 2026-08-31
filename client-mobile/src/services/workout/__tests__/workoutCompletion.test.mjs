import assert from "node:assert/strict";
import test from "node:test";

import {
    AUTO_FINISH_AFTER_MS,
    buildWorkoutCompletion,
    isWorkoutDraftStale,
    resolveLoggedSet,
    resolveWorkoutDuration,
} from "../workoutCompletion.ts";

const set = (id, overrides = {}) => ({
    id,
    setNumber: 1,
    reps: 0,
    weight: 0,
    distanceKm: 0,
    durationMinutes: 0,
    ...overrides,
});

const split = (exercises) => ({
    id: "split-1",
    title: "Empty Workout",
    description: "__temporary_workout__",
    exercises,
});

const exercise = (id, sets, overrides = {}) => ({
    id,
    exerciseCatalogId: `catalog-${id}`,
    trackingType: "strength",
    title: `Exercise ${id}`,
    targetMuscle: "Chest",
    orderIndex: 0,
    sets,
    ...overrides,
});

/* -------------------- resolveLoggedSet -------------------- */

test("what the user typed beats what the plan stored", () => {
    // The whole reason this exists: during a workout nothing typed is written
    // back to the plan, so the draft is the only record of it. A set added by
    // an empty workout starts at 0/0, and reading the plan would record zeros.
    const logged = resolveLoggedSet(set("s1"), { reps: "10", weight: "60" });

    assert.equal(logged.reps, 10);
    assert.equal(logged.weight, 60);
});

test("an empty field means unchanged, not zero", () => {
    const planned = set("s1", { reps: 8, weight: 40 });
    const logged = resolveLoggedSet(planned, { reps: "", weight: "" });

    assert.equal(logged.reps, 8);
    assert.equal(logged.weight, 40);
});

test("an unparseable field falls back to the stored value", () => {
    const planned = set("s1", { reps: 8, weight: 40 });
    const logged = resolveLoggedSet(planned, { reps: "abc", weight: "--" });

    assert.equal(logged.reps, 8);
    assert.equal(logged.weight, 40);
});

test("no draft at all leaves the set as planned", () => {
    const planned = set("s1", { reps: 12, weight: 25, distanceKm: 3, durationMinutes: 20 });

    assert.deepEqual(resolveLoggedSet(planned, undefined), {
        reps: 12,
        weight: 25,
        distanceKm: 3,
        durationMinutes: 20,
    });
});

test("negative input is clamped rather than recorded", () => {
    const logged = resolveLoggedSet(set("s1"), { reps: "-5", weight: "-20" });

    assert.equal(logged.reps, 0);
    assert.equal(logged.weight, 0);
});

test("reps round to whole numbers, weight keeps its fraction", () => {
    const logged = resolveLoggedSet(set("s1"), { reps: "10.6", weight: "62.5" });

    assert.equal(logged.reps, 11);
    assert.equal(logged.weight, 62.5);
});

/* -------------------- buildWorkoutCompletion -------------------- */

const buildInput = (overrides = {}) => ({
    split: split([
        exercise("e1", [set("s1"), set("s2", { setNumber: 2 })]),
        exercise("e2", [set("s3")]),
    ]),
    checkedSets: { s1: true, s2: true },
    setEditDrafts: {
        s1: { reps: "10", weight: "60" },
        s2: { reps: "8", weight: "60" },
    },
    sessionId: null,
    startedAt: "2026-09-04T08:00:00.000Z",
    finishedAt: "2026-09-04T09:00:00.000Z",
    localDate: "2026-09-04",
    durationMinutes: 60,
    ...overrides,
});

test("only ticked sets are recorded", () => {
    const built = buildWorkoutCompletion(buildInput());

    assert.deepEqual(built.payload.completedSetIds, ["s1", "s2"]);
    assert.equal(built.totals.totalSets, 2);
});

test("an exercise with nothing ticked is dropped entirely", () => {
    // Recording it with zero sets would make a workout where two of three
    // exercises were done read as three.
    const built = buildWorkoutCompletion(buildInput());

    assert.equal(built.performedExercises.length, 1);
    assert.equal(built.performedExercises[0].workoutExerciseId, "e1");
});

test("the performed snapshot carries the typed values, not the plan's zeros", () => {
    // This is the regression that made finished workouts score zero volume:
    // the queue carried only set ids, and the server read 0/0 off the plan.
    const built = buildWorkoutCompletion(buildInput());
    const sets = built.performedExercises[0].sets;

    assert.deepEqual(sets.map((s) => [s.reps, s.weight]), [[10, 60], [8, 60]]);
    assert.equal(built.totals.totalVolume, 10 * 60 + 8 * 60);
});

test("the catalog link is preserved so the muscle breakdown can attribute it", () => {
    const built = buildWorkoutCompletion(buildInput());

    assert.equal(built.performedExercises[0].exerciseCatalogId, "catalog-e1");
});

test("only sets that differ from the plan need correcting", () => {
    const built = buildWorkoutCompletion(
        buildInput({
            split: split([exercise("e1", [set("s1", { reps: 10, weight: 60 })])]),
            checkedSets: { s1: true },
            setEditDrafts: { s1: { reps: "10", weight: "60" } },
        })
    );

    assert.deepEqual(built.payload.setUpdates, []);
});

test("a workout with nothing ticked produces an empty completion", () => {
    const built = buildWorkoutCompletion(buildInput({ checkedSets: {} }));

    assert.deepEqual(built.payload.completedSetIds, []);
    assert.equal(built.performedExercises.length, 0);
    assert.equal(built.totals.totalVolume, 0);
});

test("cardio work is totalled without inventing volume", () => {
    const built = buildWorkoutCompletion(
        buildInput({
            split: split([exercise("e1", [set("s1")])]),
            checkedSets: { s1: true },
            setEditDrafts: { s1: { reps: "0", weight: "0", distanceKm: "5", durationMinutes: "30" } },
        })
    );

    assert.equal(built.totals.totalDistanceKm, 5);
    assert.equal(built.totals.totalCardioMinutes, 30);
    assert.equal(built.totals.totalVolume, 0);
});

/* -------------------- staleness and duration -------------------- */

const START = "2026-09-04T08:00:00.000Z";
const at = (msFromStart) => new Date(Date.parse(START) + msFromStart);

test("a workout still running is not stale", () => {
    assert.equal(isWorkoutDraftStale(START, at(2 * 60 * 60 * 1000)), false);
});

test("a workout past six hours is stale", () => {
    assert.equal(isWorkoutDraftStale(START, at(AUTO_FINISH_AFTER_MS + 1)), true);
});

test("the six-hour boundary itself is stale", () => {
    assert.equal(isWorkoutDraftStale(START, at(AUTO_FINISH_AFTER_MS)), true);
});

test("an unreadable start time never auto-finishes", () => {
    // Better to leave a workout open than to finish one the user is still doing
    // because its timestamp could not be parsed.
    assert.equal(isWorkoutDraftStale("not a date", at(AUTO_FINISH_AFTER_MS)), false);
});

test("duration is capped so an overnight session is not reported as one", () => {
    const capMs = 2 * 60 * 60 * 1000;
    const duration = resolveWorkoutDuration(
        START,
        at(14 * 60 * 60 * 1000).toISOString(),
        { capMs }
    );

    assert.equal(duration, 120);
});

test("a normal duration is not affected by the cap", () => {
    const duration = resolveWorkoutDuration(
        START,
        at(45 * 60 * 1000).toISOString(),
        { capMs: 2 * 60 * 60 * 1000 }
    );

    assert.equal(duration, 45);
});

test("a finish before the start reports zero, not a negative", () => {
    assert.equal(resolveWorkoutDuration("2026-09-04T09:00:00.000Z", START), 0);
});
