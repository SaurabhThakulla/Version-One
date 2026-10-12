import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { parseQuickLog, parseQuickLogLine } from "../quickLog/parseQuickLog.ts";
import { matchExercise, normalizeExerciseText, searchExercisesForQuickLog } from "../quickLog/matchExercise.ts";
import { planQuickLogSets } from "../quickLog/planQuickLogSets.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const catalog = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, "../../../data/bundledCatalog.json"), "utf8")
).exercises.map((exercise) => ({
    id: exercise.id,
    name: exercise.name,
    trackingType: exercise.trackingType,
}));

const byName = (name) => {
    const exercise = catalog.find((item) => item.name === name);
    assert.ok(exercise, `catalog has ${name}`);
    return exercise;
};

const routineOf = (...names) => names.map((name, index) => ({
    id: `workout-exercise-${index}`,
    title: name,
    exerciseCatalogId: byName(name).id,
    trackingType: byName(name).trackingType,
}));

const reps = (entry) => entry.sets.map((set) => set.reps);
const weights = (entry) => entry.sets.map((set) => set.weightKg);

// --- Parser -------------------------------------------------------------

test("reads the example from the feature request", () => {
    const entry = parseQuickLogLine("3 sets of incline dumble press each 12 10 and 9");
    assert.equal(entry.exerciseText, "incline dumble press");
    assert.deepEqual(reps(entry), [12, 10, 9]);
    assert.deepEqual(weights(entry), [null, null, null]);
});

test("sets x reps notation", () => {
    for (const line of ["incline press 3x10", "incline press 3 x 10", "incline press 3×10", "incline press 3 sets of 10"]) {
        const entry = parseQuickLogLine(line);
        assert.equal(entry.exerciseText, "incline press", line);
        assert.deepEqual(reps(entry), [10, 10, 10], line);
    }
});

test("one weight for every set", () => {
    const entry = parseQuickLogLine("bench 12,10,8 @ 60kg");
    assert.equal(entry.exerciseText, "bench");
    assert.deepEqual(reps(entry), [12, 10, 8]);
    assert.deepEqual(weights(entry), [60, 60, 60]);

    assert.deepEqual(weights(parseQuickLogLine("ohp 4x8 @40")), [40, 40, 40, 40]);
    assert.deepEqual(weights(parseQuickLogLine("bench 3x10 60")), [60, 60, 60]);
    assert.deepEqual(weights(parseQuickLogLine("curl 3x12 at 12.5 kg")), [12.5, 12.5, 12.5]);
});

test("a weight per set", () => {
    const entry = parseQuickLogLine("bench 60kg 12, 65kg 10, 70kg 8");
    assert.deepEqual(reps(entry), [12, 10, 8]);
    assert.deepEqual(weights(entry), [60, 65, 70]);

    const xNotation = parseQuickLogLine("bench 100x5 100x5 90x6");
    assert.deepEqual(reps(xNotation), [5, 5, 6]);
    assert.deepEqual(weights(xNotation), [100, 100, 90]);

    const unitFirst = parseQuickLogLine("bench 60kg x 12 65kg x 10");
    assert.deepEqual(reps(unitFirst), [12, 10]);
    assert.deepEqual(weights(unitFirst), [60, 65]);
});

test("a weight written without a unit is still the weight", () => {
    const cases = [
        ["incline press 3 sets 12 10 9 with 20", [12, 10, 9], 20],
        ["incline press 3 sets 12 10 9 20", [12, 10, 9], 20],
        ["bench 12 10 8 60", [12, 10, 8], 60],
        ["squat 100 5 5 5", [5, 5, 5], 100],
        ["bench 10 reps 60", [10], 60],
        ["bench 3 sets 10 reps 60", [10, 10, 10], 60],
        ["bench 3x10 weight 60", [10, 10, 10], 60],
        ["bench wt 60 3x10", [10, 10, 10], 60],
        ["bench 3x10 at 60", [10, 10, 10], 60],
    ];
    for (const [line, expectedReps, weight] of cases) {
        const entry = parseQuickLogLine(line);
        assert.equal(entry.exerciseText, line.startsWith("incline") ? "incline press" : line.split(" ")[0], line);
        assert.deepEqual(reps(entry), expectedReps, line);
        assert.deepEqual(weights(entry), expectedReps.map(() => weight), line);
    }

    // Reps alone stay reps: nothing marks any of them out as a weight.
    assert.deepEqual(weights(parseQuickLogLine("pull ups 10 8 6")), [null, null, null]);
    assert.deepEqual(weights(parseQuickLogLine("push ups 30 25 20")), [null, null, null]);
});

test("a weight per set, reps first or one weight each", () => {
    const repsFirst = parseQuickLogLine("bench 12 reps 20kg, 10 reps 22kg, 8 reps 24kg");
    assert.deepEqual(reps(repsFirst), [12, 10, 8]);
    assert.deepEqual(weights(repsFirst), [20, 22, 24]);

    for (const line of ["bench 12 @ 20, 10 @ 22, 8 @ 24", "bench 12@20 10@22 8@24"]) {
        const entry = parseQuickLogLine(line);
        assert.deepEqual(reps(entry), [12, 10, 8], line);
        assert.deepEqual(weights(entry), [20, 22, 24], line);
    }

    const weightEach = parseQuickLogLine("bench 3x10 60kg 65kg 70kg");
    assert.deepEqual(weights(weightEach), [60, 65, 70]);
});

test("dumbbell shorthand and decimal commas", () => {
    const pair = parseQuickLogLine("db press 3x10 2x20kg");
    assert.deepEqual(reps(pair), [10, 10, 10]);
    assert.deepEqual(weights(pair), [20, 20, 20]);

    assert.deepEqual(weights(parseQuickLogLine("curl 12,5kg 3x10")), [12.5, 12.5, 12.5]);
    assert.equal(parseQuickLogLine("db press 20kg each hand 3x10").exerciseText, "db press");
});

test("pounds are converted to kilograms", () => {
    const entry = parseQuickLogLine("squat 5x5 135 lbs");
    assert.equal(entry.exerciseText, "squat");
    assert.deepEqual(reps(entry), [5, 5, 5, 5, 5]);
    assert.equal(entry.sets[0].weightKg, 61.2);
});

test("sets x reps x weight", () => {
    const entry = parseQuickLogLine("db curl 3 x 12 x 12.5kg");
    assert.equal(entry.exerciseText, "db curl");
    assert.deepEqual(reps(entry), [12, 12, 12]);
    assert.deepEqual(weights(entry), [12.5, 12.5, 12.5]);
});

test("bodyweight and plain rep lists", () => {
    assert.deepEqual(reps(parseQuickLogLine("pull ups 10 8 6")), [10, 8, 6]);
    assert.deepEqual(weights(parseQuickLogLine("dips bw 3x12")), [0, 0, 0]);
    assert.deepEqual(reps(parseQuickLogLine("lat pulldown 12reps 10reps")), [12, 10]);
});

test("a set count pads a short rep list and never trims a long one", () => {
    assert.deepEqual(reps(parseQuickLogLine("4 sets bench 10 8")), [10, 8, 8, 8]);
    assert.deepEqual(reps(parseQuickLogLine("2 sets bench 10 8 6")), [10, 8, 6]);
    assert.deepEqual(reps(parseQuickLogLine("3 sets bench")), [null, null, null]);
});

test("a number that names the exercise is not a rep count", () => {
    const entry = parseQuickLogLine("45 degree leg press 3x12 100kg");
    assert.equal(entry.exerciseText, "45 degree leg press");
    assert.deepEqual(reps(entry), [12, 12, 12]);
});

test("cardio distance and time", () => {
    const treadmill = parseQuickLogLine("treadmill 2 km 15 min");
    assert.equal(treadmill.exerciseText, "treadmill");
    assert.equal(treadmill.distanceKm, 2);
    assert.equal(treadmill.durationMinutes, 15);
    assert.deepEqual(treadmill.sets, []);

    const rower = parseQuickLogLine("row 500m 2:05");
    assert.equal(rower.distanceKm, 0.5);
    assert.equal(rower.durationMinutes, 2.1);

    assert.equal(parseQuickLogLine("run 3 miles 25 mins").distanceKm, 4.83);
    assert.equal(parseQuickLogLine("plank 90s").durationMinutes, 1.5);
    assert.equal(parseQuickLogLine("bike 1h 10min").durationMinutes, 70);
});

test("several exercises: new lines and semicolons split, commas do not", () => {
    const entries = parseQuickLog("bench 3x10\nsquat 5x5; curls 12,10,8");
    assert.deepEqual(entries.map((entry) => entry.exerciseText), ["bench", "squat", "curls"]);
    assert.deepEqual(reps(entries[2]), [12, 10, 8]);
    assert.deepEqual(parseQuickLog("  \n "), []);
});

test("junk does not invent sets", () => {
    const entry = parseQuickLogLine("felt great today");
    assert.deepEqual(entry.sets, []);
    assert.equal(entry.distanceKm, null);
    assert.deepEqual(parseQuickLogLine("bench 9999").sets, []);
});

// --- Matcher ------------------------------------------------------------

const confidentMatch = (query, routine = []) => {
    const result = matchExercise(query, { routine, catalog });
    assert.ok(result.confident, `"${query}" should be a confident match, got ${result.best?.name}`);
    return result.best.name;
};

test("typos and shorthand reach the right exercise", () => {
    assert.equal(confidentMatch("incline dumble press"), "Incline Dumbbell Press");
    assert.equal(confidentMatch("incline db press"), "Incline Dumbbell Press");
    assert.equal(confidentMatch("ohp"), "Overhead Press");
    assert.equal(confidentMatch("rdl"), "Romanian Deadlift");
    assert.equal(confidentMatch("pull ups"), "Pull Up");
    assert.equal(confidentMatch("pullups"), "Pull Up");
    assert.equal(confidentMatch("lat pull down"), "Lat Pulldown");
    assert.equal(confidentMatch("skullcrushers"), "Skull Crusher");
    assert.equal(confidentMatch("hammer curls"), "Hammer Curl");
    assert.equal(confidentMatch("cable flys"), "Cable Fly");
    assert.equal(confidentMatch("cg bench"), "Close Grip Bench Press");
    assert.equal(confidentMatch("bench"), "Bench Press");
    assert.equal(confidentMatch("squat"), "Back Squat");
    assert.equal(confidentMatch("45 degree leg press"), "45 Degree Leg Press");
});

test("today's routine wins a close call", () => {
    const loose = matchExercise("incline press", { routine: [], catalog });
    assert.equal(loose.confident, false, "without a routine, 'incline press' is a real choice");
    assert.ok(loose.candidates.length >= 2);

    const routine = routineOf("Incline Dumbbell Press", "Cable Fly");
    const result = matchExercise("incline press", { routine, catalog });
    assert.equal(result.confident, true);
    assert.equal(result.best.name, "Incline Dumbbell Press");
    assert.equal(result.best.workoutExerciseId, "workout-exercise-0");
});

test("an exercise in the routine is offered once, as the routine's", () => {
    const routine = routineOf("Bench Press");
    const result = matchExercise("bench press", { routine, catalog });
    assert.equal(result.candidates.filter((item) => item.name === "Bench Press").length, 1);
    assert.equal(result.best.workoutExerciseId, "workout-exercise-0");
});

test("unclear words offer choices instead of guessing", () => {
    for (const query of ["row", "dips", "treadmill"]) {
        const result = matchExercise(query, { routine: [], catalog });
        assert.equal(result.confident, false, query);
        assert.ok(result.candidates.length >= 2, query);
    }
    assert.equal(matchExercise("xyz qwerty", { routine: [], catalog }).best, null);
});

test("a learned correction wins next time", () => {
    const aliases = {
        [normalizeExerciseText("incline press")]: { catalogId: byName("Machine Incline Press").id, title: "Machine Incline Press" },
    };
    const result = matchExercise("Incline Presses", { routine: [], catalog, aliases });
    assert.equal(result.confident, true);
    assert.equal(result.best.name, "Machine Incline Press");
});

test("the change-exercise search finds by substring too", () => {
    const names = searchExercisesForQuickLog("pushdown", { routine: [], catalog }).map((item) => item.name);
    assert.ok(names.includes("Tricep Pushdown"));
    assert.deepEqual(searchExercisesForQuickLog("  ", { routine: [], catalog }), []);
});

// --- Planning sets ------------------------------------------------------

const set = (id, setNumber, overrides = {}) => ({
    id,
    setNumber,
    reps: 10,
    weight: 20,
    distanceKm: 0,
    durationMinutes: 0,
    ...overrides,
});

test("fills the next unticked sets, then adds sets", () => {
    const exercise = { trackingType: "strength", sets: [set("a", 1), set("b", 2), set("c", 3)] };
    const result = planQuickLogSets(
        parseQuickLogLine("bench 12 10 9 8"),
        exercise,
        { drafts: {}, checked: { a: true } }
    );

    assert.equal(result.ok, true);
    assert.deepEqual(result.plan.fills.map((fill) => [fill.setId, fill.values.reps]), [["b", 12], ["c", 10]]);
    assert.deepEqual(result.plan.creates.map((values) => values.reps), [9, 8]);
});

test("a missing weight keeps what the set holds, typed value first", () => {
    const exercise = { trackingType: "strength", sets: [set("a", 1), set("b", 2)] };
    const result = planQuickLogSets(
        parseQuickLogLine("bench 12 10 8"),
        exercise,
        { drafts: { b: { reps: "", weight: "25" } }, checked: {} }
    );

    assert.deepEqual(result.plan.fills.map((fill) => fill.values.weight), [20, 25]);
    // The added set carries on from the last one.
    assert.deepEqual(result.plan.creates.map((values) => values.weight), [25]);
});

test("'3 sets bench' uses the planned reps, but not on a new exercise", () => {
    const planned = planQuickLogSets(
        parseQuickLogLine("3 sets bench"),
        { trackingType: "strength", sets: [set("a", 1, { reps: 8 }), set("b", 2, { reps: 8 }), set("c", 3, { reps: 8 })] },
        { drafts: {}, checked: {} }
    );
    assert.deepEqual(planned.plan.fills.map((fill) => fill.values.reps), [8, 8, 8]);

    const fresh = planQuickLogSets(
        parseQuickLogLine("3 sets bench"),
        { trackingType: "strength", sets: [] },
        { drafts: {}, checked: {} }
    );
    assert.deepEqual(fresh, { ok: false, reason: "no-reps" });
});

test("nothing to log is reported, not guessed", () => {
    const strength = { trackingType: "strength", sets: [set("a", 1)] };
    assert.deepEqual(
        planQuickLogSets(parseQuickLogLine("bench"), strength, { drafts: {}, checked: {} }),
        { ok: false, reason: "no-sets" }
    );

    const cardio = { trackingType: "cardio", sets: [] };
    assert.deepEqual(
        planQuickLogSets(parseQuickLogLine("treadmill"), cardio, { drafts: {}, checked: {} }),
        { ok: false, reason: "no-cardio" }
    );
});

test("cardio fills one interval", () => {
    const cardio = { trackingType: "cardio", sets: [set("a", 1, { reps: 0, weight: 0, distanceKm: 1, durationMinutes: 10 })] };
    const result = planQuickLogSets(parseQuickLogLine("treadmill 2 km 15 min"), cardio, { drafts: {}, checked: {} });
    assert.deepEqual(result.plan.fills, [{ setId: "a", values: { reps: 0, weight: 0, distanceKm: 2, durationMinutes: 15 } }]);

    const timeOnly = planQuickLogSets(parseQuickLogLine("treadmill 20 min"), cardio, { drafts: {}, checked: {} });
    assert.equal(timeOnly.plan.fills[0].values.distanceKm, 1, "an unmentioned distance keeps the plan's");
});
