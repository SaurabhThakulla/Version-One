import assert from "node:assert/strict";
import test from "node:test";

import {
    calculateStreakStatus,
    findSessionPersonalRecords,
    getBestSetLine,
} from "../workoutStats.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

const daysAgo = (days) =>
    new Date(Date.now() - days * DAY_MS).toISOString();

const set = (weight, reps, completed = true) => ({
    id: `set-${weight}-${reps}-${Math.random()}`,
    setNumber: 1,
    reps,
    weight,
    distanceKm: 0,
    durationMinutes: 0,
    completed,
});

const exercise = (title, sets) => ({
    id: `exercise-${title}`,
    exerciseCatalogId: null,
    trackingType: "strength",
    title,
    targetMuscle: "Chest",
    orderIndex: 0,
    sets,
});

const session = (id, finishedAt, exercises) => ({
    id,
    splitId: "split-1",
    userId: "user-1",
    status: "completed",
    notes: "",
    durationMinutes: 45,
    caloriesBurned: 300,
    startedAt: finishedAt,
    finishedAt,
    activityDate: finishedAt.slice(0, 10),
    snapshot: {
        splitId: "split-1",
        title: "Push",
        category: "Workout",
        exercises,
        totalSets: exercises.reduce((sum, item) => sum + item.sets.length, 0),
        totalReps: 0,
        totalVolume: 0,
        totalDistanceKm: 0,
        totalCardioMinutes: 0,
        muscleGroups: [],
    },
    totalVolume: 0,
    totalDistanceKm: 0,
    totalCardioMinutes: 0,
});

/* -------------------- streaks -------------------- */

test("no sessions means no streak", () => {
    assert.deepEqual(calculateStreakStatus([]), {
        streak: 0,
        restDaysRemaining: 0,
    });
});

test("consecutive training days build a streak", () => {
    const sessions = [0, 1, 2].map((day) =>
        session(`s${day}`, daysAgo(day), [])
    );

    assert.equal(calculateStreakStatus(sessions).streak, 3);
});

test("a rest day inside the allowance keeps the streak alive", () => {
    // Trained today, skipped yesterday, trained the two days before that.
    const sessions = [0, 2, 3].map((day) =>
        session(`s${day}`, daysAgo(day), [])
    );

    assert.equal(calculateStreakStatus(sessions).streak, 4);
});

test("going quiet for longer than the allowance ends the streak", () => {
    const sessions = [4, 5, 6].map((day) =>
        session(`s${day}`, daysAgo(day), [])
    );

    assert.deepEqual(calculateStreakStatus(sessions), {
        streak: 0,
        restDaysRemaining: 0,
    });
});

test("two sessions on the same day count as one day", () => {
    const sessions = [
        session("a", daysAgo(0), []),
        session("b", daysAgo(0), []),
    ];

    assert.equal(calculateStreakStatus(sessions).streak, 1);
});

/* -------------------- personal records -------------------- */

test("a first-time exercise is a record with no previous best", () => {
    const current = session("now", daysAgo(0), [
        exercise("Bench Press", [set(60, 8)]),
    ]);

    const records = findSessionPersonalRecords(current, [current]);

    assert.equal(records.length, 1);
    assert.equal(records[0].exerciseTitle, "Bench Press");
    assert.equal(records[0].weight, 60);
    assert.equal(records[0].previousBest, null);
});

test("beating a previous top set is a record", () => {
    const past = session("past", daysAgo(7), [
        exercise("Bench Press", [set(60, 8)]),
    ]);
    const current = session("now", daysAgo(0), [
        exercise("Bench Press", [set(65, 5)]),
    ]);

    const records = findSessionPersonalRecords(current, [past, current]);

    assert.equal(records.length, 1);
    assert.equal(records[0].weight, 65);
    assert.equal(records[0].previousBest, 60);
});

test("matching a previous top set is not a record", () => {
    const past = session("past", daysAgo(7), [
        exercise("Bench Press", [set(60, 8)]),
    ]);
    const current = session("now", daysAgo(0), [
        exercise("Bench Press", [set(60, 10)]),
    ]);

    assert.deepEqual(findSessionPersonalRecords(current, [past, current]), []);
});

test("a later session cannot be beaten by an earlier one", () => {
    const future = session("future", daysAgo(0), [
        exercise("Bench Press", [set(100, 3)]),
    ]);
    const current = session("earlier", daysAgo(3), [
        exercise("Bench Press", [set(70, 5)]),
    ]);

    // The 100 kg set happened after this session, so it does not disqualify it.
    const records = findSessionPersonalRecords(current, [future, current]);

    assert.equal(records.length, 1);
    assert.equal(records[0].weight, 70);
});

test("bodyweight and uncompleted sets never produce records", () => {
    const current = session("now", daysAgo(0), [
        exercise("Push Up", [set(0, 20)]),
        exercise("Bench Press", [set(80, 5, false)]),
    ]);

    assert.deepEqual(findSessionPersonalRecords(current, [current]), []);
});

test("the best set line names the heaviest lift of the session", () => {
    const current = session("now", daysAgo(0), [
        exercise("Bench Press", [set(60, 8), set(70, 5)]),
        exercise("Overhead Press", [set(40, 8)]),
    ]);

    assert.equal(getBestSetLine(current), "Bench Press · 70 kg × 5");
});

test("a session with nothing weighted has no best set line", () => {
    const current = session("now", daysAgo(0), [
        exercise("Push Up", [set(0, 20)]),
    ]);

    assert.equal(getBestSetLine(current), null);
});
