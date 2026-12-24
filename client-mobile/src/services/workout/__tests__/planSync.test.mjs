import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import test, { beforeEach } from "node:test";

// The real queue and tables, on Node's SQLite, against a fake server.
const server = { calls: [], reply: null, splits: [], nextId: 0 };
const newServerId = () =>
    `00000000-0000-4000-8000-${String((server.nextId += 1)).padStart(12, "0")}`;

const request = async (method, url, body) => {
    server.calls.push({ method, url, body });
    const override = await server.reply?.(method, url, body);
    if (override) return override;
    if (method === "GET") return { data: { success: true, splits: server.splits } };
    if (method !== "POST") return { data: { success: true } };
    const id = newServerId();
    if (url.endsWith("/exercises")) {
        return { data: { exercise: { id, sets: [{ id: newServerId() }] } } };
    }
    return { data: url.endsWith("/sets") ? { set: { id } } : { split: { id } } };
};

globalThis.__planSyncFakes = {
    api: {
        get: (url) => request("GET", url),
        post: (url, body) => request("POST", url, body),
        put: (url, body) => request("PUT", url, body),
        patch: (url, body) => request("PATCH", url, body),
        delete: (url) => request("DELETE", url),
    },
    openDatabaseAsync: async () => {
        const db = new DatabaseSync(":memory:");
        return {
            execAsync: async (sql) => db.exec(sql),
            runAsync: async (sql, params = []) => db.prepare(sql).run(...params),
            getAllAsync: async (sql, params = []) => db.prepare(sql).all(...params),
            getFirstAsync: async (sql, params = []) => db.prepare(sql).get(...params) ?? null,
            withTransactionAsync: async (run) => {
                db.exec("BEGIN");
                try {
                    await run();
                    db.exec("COMMIT");
                } catch (error) {
                    db.exec("ROLLBACK");
                    throw error;
                }
            },
        };
    },
};

const FAKE_MODULES = {
    "expo-sqlite": "export const openDatabaseAsync = globalThis.__planSyncFakes.openDatabaseAsync;",
    "./axios": "export default globalThis.__planSyncFakes.api;",
    "./exerciseMediaCache": "export const prefetchExerciseMedia = async () => ({});",
    "../data/bundledCatalog.json": "export default { exercises: [] };",
    "@react-native-async-storage/async-storage":
        "export default { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} };",
};

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier in FAKE_MODULES) {
            return {
                url: `data:text/javascript,${encodeURIComponent(FAKE_MODULES[specifier])}`,
                shortCircuit: true,
            };
        }
        // The app's imports leave the extension to Metro.
        if (/^\.{1,2}\//.test(specifier) && !/\.\w+$/.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
});

const plan = await import("../../../db/workoutPlanEdits.ts");
const { pushWorkoutPlanEdits } = await import("../planSync.ts");
const { downloadWorkoutSplits } = await import("../workoutCatalogSync.ts");
const { getWorkoutSplitsLocal } = await import("../../../db/workoutSplitsLocal.ts");
const { getSQLiteDb } = await import("../../../db/sqlite.ts");
const { useActiveWorkoutDraftStore } = await import("../../../store/activeWorkoutDraftStore.ts");

const SERVER_SET = "11111111-0000-4000-8000-000000000001";
let userId;
let userCount = 0;

const sync = () => pushWorkoutPlanEdits("token", userId);
const sent = () => server.calls.map(({ method, url }) => `${method} ${url}`);
const setDraft = (draft) => useActiveWorkoutDraftStore.setState({ draft, hydratedUserId: userId });
const makeRoutine = async () => {
    const split = await plan.createSplitLocal({ userId, title: "Push Day" });
    const exercise = await plan.createExerciseLocal({ userId, splitId: split.id, title: "Bench" });
    const set = await plan.createSetLocal({
        userId, splitId: split.id, exerciseId: exercise.id, setNumber: 1, reps: 10, weight: 60,
    });
    return { split, exercise, set };
};
const fail = (status) => {
    throw Object.assign(new Error("failed"), status ? { response: { status } } : { code: "ERR_NETWORK" });
};
const endBackoff = async () =>
    (await getSQLiteDb()).runAsync("UPDATE workout_plan_edits_local SET nextAttemptAt = NULL");

beforeEach(() => {
    userId = `user-${(userCount += 1)}`;
    Object.assign(server, { calls: [], reply: null, splits: [] });
    setDraft(null);
});

test("a new routine is uploaded with its exercises and sets, and takes the server's ids", async () => {
    await makeRoutine();
    const outcome = await sync();

    const [split, exercise, set, blankSet] = server.calls;
    assert.equal(server.calls.length, 4);
    assert.equal(split.url, "/workouts/splits");
    const [saved] = await getWorkoutSplitsLocal(userId);
    assert.equal(plan.isLocalPlanId(saved.id), false);
    assert.equal(exercise.url, `/workouts/splits/${saved.id}/exercises`);
    assert.equal(set.url, `/workouts/exercises/${saved.exercises[0].id}/sets`);
    assert.deepEqual([set.body.reps, set.body.weight], [10, 60]);
    // The server's own blank set goes; the one the user made is the only one.
    assert.equal(blankSet.method, "DELETE");
    assert.equal(blankSet.url.endsWith(saved.exercises[0].sets[0].id), false);
    assert.equal(saved.exercises[0].sets.length, 1);
    assert.equal(outcome.remainingCount, 0);
    assert.equal(outcome.idsChanged, true);
});

test("a screen still holding the device ids keeps editing the same routine", async () => {
    const { split, exercise, set } = await makeRoutine();
    await sync();
    server.calls = [];

    await plan.updateSetLocal({ userId, setId: set.id, reps: 12 });
    await plan.createSetLocal({ userId, splitId: split.id, exerciseId: exercise.id, setNumber: 2 });
    const current = await plan.getCurrentWorkoutSplitLocal(userId, split.id);
    assert.deepEqual(current.exercises[0].sets.map((item) => item.reps), [12, 0]);

    await sync();
    assert.equal(server.calls.length, 2);
    assert.equal(sent().some((call) => call.includes("localplan_")), false);
});

test("ids stay put while a workout is running and change once it ends", async () => {
    const { split, set } = await makeRoutine();
    setDraft({ userId, splitId: split.id });
    await sync();

    let [saved] = await getWorkoutSplitsLocal(userId);
    assert.equal(saved.id, split.id);
    assert.equal(saved.exercises[0].sets[0].id, set.id);
    // Counts as pending, so a download cannot replace the running plan.
    assert.ok((await plan.countPendingPlanEdits(userId)) > 0);

    server.calls = [];
    await plan.updateSetLocal({ userId, setId: set.id, reps: 9 });
    await sync();
    assert.equal(server.calls.length, 1);
    assert.equal(sent()[0].includes("localplan_"), false);

    // Finished: the queued workout and the plan both move to the server's ids.
    const db = await getSQLiteDb();
    await db.runAsync(
        `INSERT INTO workout_completions_local
         (clientMutationId, userId, splitId, payloadJson, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, '', '')`,
        [`done-${userId}`, userId, split.id, JSON.stringify({ completedSetIds: [set.id] })]
    );
    setDraft(null);
    await sync();
    [saved] = await getWorkoutSplitsLocal(userId);
    const completion = await db.getFirstAsync(
        "SELECT splitId, payloadJson FROM workout_completions_local WHERE userId = ?", [userId]
    );
    assert.equal(plan.isLocalPlanId(saved.id), false);
    assert.equal(completion.splitId, saved.id);
    assert.deepEqual(JSON.parse(completion.payloadJson).completedSetIds, [saved.exercises[0].sets[0].id]);
    assert.equal(await plan.countPendingPlanEdits(userId), 0);
});

test("an edit made while an earlier one is uploading is sent too", async () => {
    await plan.updateSetLocal({ userId, setId: SERVER_SET, reps: 8 });
    server.reply = async () => {
        server.reply = null;
        await plan.updateSetLocal({ userId, setId: SERVER_SET, reps: 12 });
    };
    await sync();
    assert.deepEqual(server.calls.map((call) => call.body.reps), [8, 12]);
});

test("a rename made while the routine is being created is sent too", async () => {
    const { split } = await makeRoutine();
    server.reply = async () => {
        server.reply = null;
        await plan.updateSplitLocal({ userId, splitId: split.id, title: "Chest Day" });
    };
    await sync();
    assert.equal(server.calls[0].body.title, "Push Day");
    assert.ok(server.calls.some(({ method, body }) => method !== "POST" && body?.title === "Chest Day"));
    assert.equal((await getWorkoutSplitsLocal(userId))[0].title, "Chest Day");
});

test("a routine deleted while it is being created is deleted on the server", async () => {
    const { split } = await makeRoutine();
    server.reply = async () => {
        server.reply = null;
        await plan.deleteSplitLocal(userId, split.id);
    };
    await sync();
    assert.equal(server.calls.length, 2);
    assert.equal(server.calls[1].method, "DELETE");
    assert.equal(sent()[1].includes("localplan_"), false);
});

test("deleting an uploaded routine that has a new exercise still reaches the server", async () => {
    const { split } = await makeRoutine();
    await sync();
    server.calls = [];
    await plan.createExerciseLocal({ userId, splitId: split.id, title: "Dips" });
    await plan.deleteSplitLocal(userId, split.id);
    await sync();
    assert.deepEqual(server.calls.map((call) => call.method), ["DELETE"]);
});

test("a failed upload keeps everything behind it queued, in order", async () => {
    await makeRoutine();
    server.reply = () => fail();
    await sync();
    server.reply = null;

    // Still backing off: nothing behind it may go first, or be dropped.
    await sync();
    assert.equal(server.calls.length, 1);
    assert.equal(await plan.countPendingPlanEdits(userId), 3);

    await endBackoff();
    await sync();
    assert.equal(server.calls.length, 5);
    assert.equal((await getWorkoutSplitsLocal(userId))[0].exercises[0].sets.length, 1);
});

test("creates repeat the same id when their answer was lost", async () => {
    const { split, exercise, set } = await makeRoutine();
    // Each create reaches the server, then its first answer never arrives.
    const seen = new Set();
    server.reply = (method, _url, body) => {
        if (method !== "POST" || seen.has(body.clientMutationId)) return null;
        seen.add(body.clientMutationId);
        return fail();
    };
    for (let run = 0; run < 4; run += 1) {
        await sync();
        await endBackoff();
    }
    assert.deepEqual(
        server.calls.filter(({ method }) => method === "POST").map(({ body }) => body.clientMutationId),
        [split.id, split.id, exercise.id, exercise.id, set.id, set.id]
    );
    assert.equal(await plan.countPendingPlanEdits(userId), 0);
});

test("a routine the server rejects takes its own exercises with it, not later edits", async () => {
    await makeRoutine();
    await plan.updateSetLocal({ userId, setId: SERVER_SET, reps: 5 });
    server.reply = (_method, url) => (url === "/workouts/splits" ? fail(422) : null);
    await sync();
    assert.equal(server.calls.length, 2);
    assert.equal(server.calls[1].body.reps, 5);
    assert.equal(await plan.countPendingPlanEdits(userId), 0);
});

test("a download never replaces a routine made before or during it", async () => {
    await makeRoutine();
    await downloadWorkoutSplits("token", userId);
    assert.equal(server.calls.length, 0);

    await sync();
    server.reply = async () => {
        server.reply = null;
        await plan.createSplitLocal({ userId, title: "Leg Day" });
    };
    await downloadWorkoutSplits("token", userId);
    assert.equal((await getWorkoutSplitsLocal(userId)).length, 2);
});
