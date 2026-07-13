import assert from "node:assert/strict";
import test from "node:test";

import {
    buildSharedWorkoutSnapshot,
    getWorkoutPostCaption,
    getWorkoutPostSummary,
} from "../src/services/workout-post.service.js";
import { WorkoutPostCaption, WorkoutPostShare } from "../src/utils/zod.js";

const completedSession = {
    durationMinutes: 42,
    caloriesBurned: "321.50",
    finishedAt: new Date("2026-07-11T10:00:00Z"),
    startedAt: new Date("2026-07-11T09:00:00Z"),
    activityDate: "2026-07-11",
    snapshot: {
        title: "Push Day",
        category: "Strength",
        exercises: [
            {
                id: "exercise-1",
                exerciseCatalogId: null,
                trackingType: "strength",
                title: "Bench Press",
                targetMuscle: "Chest",
                orderIndex: 0,
                sets: [
                    {
                        id: "set-1",
                        setNumber: 1,
                        reps: 10,
                        weight: 50,
                        distanceKm: 0,
                        durationMinutes: 0,
                        completed: true,
                    },
                    {
                        id: "set-2",
                        setNumber: 2,
                        reps: 8,
                        weight: 55,
                        distanceKm: 0,
                        durationMinutes: 0,
                        completed: false,
                    },
                ],
            },
            {
                id: "exercise-2",
                exerciseCatalogId: null,
                trackingType: "cardio",
                title: "Run",
                targetMuscle: "Cardio",
                orderIndex: 1,
                sets: [
                    {
                        id: "set-3",
                        setNumber: 1,
                        reps: 0,
                        weight: 0,
                        distanceKm: 2.5,
                        durationMinutes: 15,
                        completed: true,
                    },
                ],
            },
        ],
        totalSets: 3,
        totalReps: 18,
        totalVolume: 940,
        totalDistanceKm: 2.5,
        totalCardioMinutes: 15,
        muscleGroups: [
            { name: "Chest", sets: 1, volume: 500 },
            { name: "Unused", sets: 0, volume: 0 },
        ],
    },
} as Parameters<typeof buildSharedWorkoutSnapshot>[0];

test("builds a frozen mixed-workout snapshot from completed sets only", () => {
    const snapshot = buildSharedWorkoutSnapshot(completedSession);

    assert.ok(snapshot);
    assert.equal(snapshot.totalSets, 2);
    assert.equal(snapshot.totalReps, 10);
    assert.equal(snapshot.totalVolume, 500);
    assert.equal(snapshot.totalDistanceKm, 2.5);
    assert.equal(snapshot.totalCardioMinutes, 15);
    assert.equal(snapshot.completedExerciseCount, 2);
    assert.equal(snapshot.exercises[0]?.sets.length, 1);
    assert.deepEqual(snapshot.muscleGroups, [
        { name: "Chest", sets: 1, volume: 500 },
    ]);
    assert.deepEqual(getWorkoutPostSummary(snapshot), {
        workoutTitle: "Push Day",
        durationMinutes: 42,
        caloriesBurned: 321.5,
        totalSets: 2,
        totalVolume: 500,
        totalDistanceKm: 2.5,
        completedExerciseCount: 2,
    });
});

test("requires at least one completed set", () => {
    const session = structuredClone(completedSession) as any;
    session.startedAt = new Date(completedSession.startedAt);
    session.finishedAt = new Date(completedSession.finishedAt!);
    session.snapshot!.exercises.forEach((exercise: { sets: Array<{ completed: boolean }> }) => {
        exercise.sets.forEach((set: { completed: boolean }) => {
            set.completed = false;
        });
    });

    assert.equal(buildSharedWorkoutSnapshot(session), null);
});

test("shares cardio-only workouts even when lifted volume is zero", () => {
    const session = structuredClone(completedSession) as any;
    session.startedAt = new Date(completedSession.startedAt);
    session.finishedAt = new Date(completedSession.finishedAt!);
    session.snapshot!.exercises = session.snapshot!.exercises.filter(
        (exercise: { trackingType: string }) => exercise.trackingType === "cardio"
    );
    session.snapshot!.muscleGroups = [];

    const snapshot = buildSharedWorkoutSnapshot(session);

    assert.ok(snapshot);
    assert.equal(snapshot.totalVolume, 0);
    assert.equal(snapshot.totalDistanceKm, 2.5);
    assert.equal(snapshot.totalCardioMinutes, 15);
    assert.equal(snapshot.completedExerciseCount, 1);
});

test("calculates strength volume as completed reps times weight", () => {
    const session = structuredClone(completedSession) as any;
    session.startedAt = new Date(completedSession.startedAt);
    session.finishedAt = new Date(completedSession.finishedAt!);
    session.snapshot!.exercises = session.snapshot!.exercises.filter(
        (exercise: { trackingType: string }) => exercise.trackingType === "strength"
    );

    const snapshot = buildSharedWorkoutSnapshot(session);

    assert.ok(snapshot);
    assert.equal(snapshot.totalSets, 1);
    assert.equal(snapshot.totalReps, 10);
    assert.equal(snapshot.totalVolume, 500);
    assert.equal(snapshot.totalDistanceKm, 0);
});

test("trims captions and restores the generated fallback", () => {
    assert.equal(getWorkoutPostCaption("  Great work  ", "Push Day"), "Great work");
    assert.equal(getWorkoutPostCaption("   ", "Push Day"), "Completed Push Day.");
    assert.equal(getWorkoutPostCaption(undefined, "Push Day"), "Completed Push Day.");
});

test("accepts 500 characters and rejects longer captions", () => {
    const sessionId = "00000000-0000-4000-8000-000000000000";

    assert.equal(WorkoutPostShare.safeParse({
        sessionId,
        caption: "x".repeat(500),
    }).success, true);
    assert.equal(WorkoutPostShare.safeParse({
        sessionId,
        caption: "x".repeat(501),
    }).success, false);
    assert.equal(WorkoutPostCaption.safeParse({ caption: "x".repeat(501) }).success, false);
    assert.equal(WorkoutPostShare.safeParse({
        sessionId,
        image: "base64-image",
        mimeType: "image/jpeg",
    }).success, true);
    assert.equal(WorkoutPostShare.parse({
        sessionId,
        caption: "   ",
    }).caption, "");
});
