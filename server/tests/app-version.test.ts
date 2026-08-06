import assert from "node:assert/strict";
import test from "node:test";

import { compareVersions } from "../src/services/app-version.service.js";

test("compares equal versions as 0", () => {
    assert.equal(compareVersions("1.0.2", "1.0.2"), 0);
    assert.equal(compareVersions("1.0", "1.0.0"), 0);
    assert.equal(compareVersions("1", "1.0.0"), 0);
});

test("treats missing segments as zero", () => {
    assert.ok(compareVersions("1.2", "1.2.1") < 0);
    assert.ok(compareVersions("1.2.1", "1.2") > 0);
});

test("compares major, minor, and patch in order", () => {
    assert.ok(compareVersions("1.0.2", "1.0.3") < 0);
    assert.ok(compareVersions("1.1.0", "1.0.9") > 0);
    assert.ok(compareVersions("2.0.0", "1.9.9") > 0);
    assert.ok(compareVersions("0.9.9", "1.0.0") < 0);
});

test("does not compare segments as strings (10 > 9, not '10' < '9')", () => {
    assert.ok(compareVersions("1.10.0", "1.9.0") > 0);
});

test("treats a malformed segment as zero rather than throwing", () => {
    assert.equal(compareVersions("1.x.0", "1.0.0"), 0);
});
