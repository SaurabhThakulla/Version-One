import assert from "node:assert/strict";
import test from "node:test";

import {
    calculatePostsFeedScore,
    decodePostsFeedCursor,
    encodePostsFeedCursor,
} from "../src/services/posts-feed.service.js";

test("feed cursor round-trips its ranking snapshot and composite tie-breaker", () => {
    const cursor = {
        snapshotAt: new Date("2026-07-21T10:00:00.000Z"),
        score: 0.125,
        id: "123e4567-e89b-12d3-a456-426614174000",
    };

    assert.deepEqual(decodePostsFeedCursor(encodePostsFeedCursor(cursor)), cursor);
    assert.equal(decodePostsFeedCursor("0"), null);
});

test("zero-vote posts retain a positive, snapshot-stable ranking score", () => {
    const createdAt = new Date("2026-07-20T10:00:00.000Z");
    const snapshotAt = new Date("2026-07-21T10:00:00.000Z");
    const first = calculatePostsFeedScore(0, createdAt, snapshotAt);
    const second = calculatePostsFeedScore(0, createdAt, snapshotAt);

    assert.ok(first > 0);
    assert.equal(first, second);
});
