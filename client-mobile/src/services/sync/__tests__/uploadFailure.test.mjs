import assert from "node:assert/strict";
import test from "node:test";

import {
    classifyUploadFailure,
    shouldAbortRun,
    shouldDiscardUpload,
} from "../uploadFailure.ts";

/** An axios-shaped rejection carrying a status. */
const withStatus = (status) => ({ response: { status } });

test("an expired session is never discarded", () => {
    // The bug this exists to stop: a workout finished offline, uploaded against an
    // expired token, marked synced and deleted without ever reaching the server.
    assert.equal(classifyUploadFailure(withStatus(401)), "auth");
    assert.equal(shouldDiscardUpload(withStatus(401)), false);
});

test("a lapsed subscription is never discarded", () => {
    // Workouts sit behind requirePaidAccess. A trial ending between the workout
    // and its upload must not cost the user the workout.
    assert.equal(classifyUploadFailure(withStatus(403)), "auth");
    assert.equal(shouldDiscardUpload(withStatus(403)), false);
});

test("a rejected payload is discarded so it cannot block the queue", () => {
    for (const status of [400, 404, 409, 410, 413, 415, 422]) {
        assert.equal(
            classifyUploadFailure(withStatus(status)),
            "discard",
            `${status} should be discarded`
        );
    }
});

test("server failures and rate limits are retried", () => {
    for (const status of [429, 500, 502, 503, 504]) {
        assert.equal(
            classifyUploadFailure(withStatus(status)),
            "retry",
            `${status} should be retried`
        );
    }
});

test("a request that never got an answer is retried", () => {
    assert.equal(classifyUploadFailure(new Error("boom")), "retry");
    assert.equal(classifyUploadFailure({ code: "ERR_NETWORK" }), "retry");
    assert.equal(classifyUploadFailure({ code: "ECONNABORTED" }), "retry");
    assert.equal(classifyUploadFailure(null), "retry");
});

test("a network code wins over any status riding along with it", () => {
    // A timeout that also carries a stale status must not be read as a verdict
    // on the payload -- nobody ever judged it.
    assert.equal(
        classifyUploadFailure({ code: "ECONNABORTED", response: { status: 400 } }),
        "retry"
    );
});

test("an unrecognised status keeps the user's data", () => {
    // The whitelist has to fail towards keeping work, not dropping it.
    assert.equal(classifyUploadFailure(withStatus(418)), "retry");
    assert.equal(classifyUploadFailure(withStatus(451)), "retry");
});

test("only a discardable failure lets the run continue", () => {
    assert.equal(shouldAbortRun(withStatus(422)), false);
    assert.equal(shouldAbortRun(withStatus(401)), true);
    assert.equal(shouldAbortRun(withStatus(503)), true);
    assert.equal(shouldAbortRun({ code: "ERR_NETWORK" }), true);
});
