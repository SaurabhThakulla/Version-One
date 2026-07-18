import assert from "node:assert/strict";
import test from "node:test";

import {
    decodePostCommentCursor,
    encodePostCommentCursor,
} from "../src/services/post-comments.service.js";
import { PostCommentBody } from "../src/utils/zod.js";

test("comment cursor round-trips a stable timestamp and id", () => {
    const cursor = {
        createdAt: new Date("2026-07-17T10:20:30.000Z"),
        id: "123e4567-e89b-12d3-a456-426614174000",
    };

    assert.deepEqual(
        decodePostCommentCursor(encodePostCommentCursor(cursor)),
        cursor
    );
});

test("invalid comment cursors are rejected", () => {
    assert.equal(decodePostCommentCursor("not-a-cursor"), null);
});

test("comment content is trimmed and limited to 500 characters", () => {
    assert.equal(PostCommentBody.parse({ content: "  Great work!  " }).content, "Great work!");
    assert.equal(PostCommentBody.safeParse({ content: "   " }).success, false);
    assert.equal(PostCommentBody.safeParse({ content: "a".repeat(501) }).success, false);
});
