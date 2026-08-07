import assert from "node:assert/strict";
import test from "node:test";

import {
    MIN_ACCESS_CODE_LENGTH,
    evaluateAccessCode,
    formatAccessCode,
    generateAccessCode,
    getAccessCodePrefix,
    normalizeAccessCode,
    selectHighestActiveFreeAccessGrant,
} from "../src/services/free-access.utils.js";

test("admins can author short shareable codes, but not guessable ones", () => {
    assert.equal(normalizeAccessCode("LAUNCH2026"), "LAUNCH2026");
    // Case, spacing and dashes are all cosmetic: the same code either way.
    assert.equal(normalizeAccessCode("launch 2026"), "LAUNCH2026");
    assert.equal(normalizeAccessCode("LAUN-CH20-26"), "LAUNCH2026");

    for (const tooShort of ["ABC12", "AB", ""]) {
        assert.throws(() => normalizeAccessCode(tooShort), /Invalid access code format/);
    }
    assert.equal(MIN_ACCESS_CODE_LENGTH, 6);

    // Symbols are still rejected so a code stays safe to read aloud or print.
    assert.throws(() => normalizeAccessCode("LAUNCH_2026!"), /Invalid access code format/);
});

test("the stored cleartext prefix never reveals half a code", () => {
    for (const raw of ["LAUNCH2026", "TEAMACCESS", "AURAXTESTCODE2026"]) {
        const normalized = normalizeAccessCode(raw);
        const prefix = getAccessCodePrefix(normalized);
        assert.ok(
            prefix.length <= Math.floor(normalized.length / 2),
            `${raw}: prefix ${prefix} exposes too much of a ${normalized.length}-char code`
        );
        assert.ok(normalized.startsWith(prefix));
    }

    // Generated codes are long enough to keep the full 9-character hint.
    const generated = normalizeAccessCode(generateAccessCode());
    assert.equal(getAccessCodePrefix(generated).length, 9);
});

test("generated codes avoid visually ambiguous characters", () => {
    for (let index = 0; index < 50; index += 1) {
        const generated = generateAccessCode();
        const normalized = normalizeAccessCode(generated);
        assert.match(normalized, /^AURAX[A-Z0-9]{20}$/);
        // I, O, 0 and 1 are excluded so a code cannot be misread.
        assert.doesNotMatch(normalized.slice(5), /[IO01]/);
        assert.equal(formatAccessCode(normalized), generated);
    }
});

test("an unlimited code stays redeemable no matter how many users redeem it", () => {
    const now = new Date();
    const unlimited = { active: true, expiresAt: null, maxUses: null, usedCount: 10_000 };
    assert.equal(evaluateAccessCode(unlimited, now), "available");

    // An explicit cap still applies.
    assert.equal(
        evaluateAccessCode({ ...unlimited, maxUses: 2, usedCount: 1 }, now),
        "available"
    );
    assert.equal(
        evaluateAccessCode({ ...unlimited, maxUses: 2, usedCount: 2 }, now),
        "exhausted"
    );

    // Disabled and expired codes fail closed regardless of the cap.
    assert.equal(evaluateAccessCode({ ...unlimited, active: false }, now), "inactive");
    assert.equal(
        evaluateAccessCode({ ...unlimited, expiresAt: new Date(now.getTime() - 1) }, now),
        "expired"
    );
});

test("a user holding several grants resolves to the highest tier", () => {
    const now = new Date();
    const base = { active: true, startsAt: new Date(now.getTime() - 1000), expiresAt: null };
    const highest = selectHighestActiveFreeAccessGrant(
        [
            { id: "starter", tier: "starter", source: "access_code", ...base },
            { id: "premium", tier: "premium", source: "access_code", ...base },
        ],
        now
    );
    assert.equal(highest?.id, "premium");

    // A grant that has not started, or has expired, is not active.
    assert.equal(
        selectHighestActiveFreeAccessGrant(
            [{
                id: "future",
                tier: "premium",
                source: "access_code",
                active: true,
                startsAt: new Date(now.getTime() + 60_000),
                expiresAt: null,
            }],
            now
        ),
        null
    );
});
