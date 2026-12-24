import assert from "node:assert/strict";
import test from "node:test";

import { askBedrock } from "../src/services/bedrock.service.js";

const answer = (content: string) =>
    Response.json({ choices: [{ message: { content } }] });

const ask = async (responses: Response[]) => {
    const realFetch = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = async () => responses[calls++]!;
    try {
        const outcome = await askBedrock(
            { model: "test", content: "hi" },
            Date.now() + 20_000,
            (json) => {
                assert.equal((json as any).ok, true);
                return json;
            }
        ).then(({ result }) => result, (error: Error) => error);
        return { outcome, calls };
    } finally {
        globalThis.fetch = realFetch;
    }
};

test("reads the JSON after gpt-oss reasoning, even when that contains braces", async () => {
    const { outcome, calls } = await ask([
        answer('<reasoning>Shape is {"items":[]}</reasoning>{"ok":true}'),
    ]);
    assert.deepEqual(outcome, { ok: true });
    assert.equal(calls, 1);
});

test("retries once after a throttle, a 5xx or an unusable answer", async () => {
    for (const bad of [
        new Response("slow down", { status: 429 }),
        new Response("oops", { status: 503 }),
        answer("not json"),
        answer('{"ok":false}'),
    ]) {
        const { outcome, calls } = await ask([bad, answer('{"ok":true}')]);
        assert.deepEqual(outcome, { ok: true });
        assert.equal(calls, 2);
    }
});

test("gives up after the second failure, and at once on a rejected request", async () => {
    const twice = await ask([answer("no"), answer("no")]);
    assert.ok(twice.outcome instanceof Error);
    assert.equal(twice.calls, 2);

    const denied = await ask([new Response("bad key", { status: 403 })]);
    assert.match((denied.outcome as Error).message, /403/);
    assert.equal(denied.calls, 1);
});
