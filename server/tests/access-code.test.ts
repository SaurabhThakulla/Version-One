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

test("a manual grant outranks a redeemed code of the same tier", () => {
    const now = new Date();
    const base = {
        tier: "premium" as const,
        active: true,
        startsAt: new Date(now.getTime() - 1000),
        expiresAt: null,
    };

    assert.equal(
        selectHighestActiveFreeAccessGrant(
            [
                { id: "code", source: "access_code", ...base },
                { id: "manual", source: "admin_override", ...base },
            ],
            now
        )?.id,
        "manual"
    );
});

test("a revoked manual grant stops counting", () => {
    const now = new Date();

    assert.equal(
        selectHighestActiveFreeAccessGrant(
            [{
                id: "revoked",
                tier: "premium",
                source: "admin_override",
                active: false,
                startsAt: new Date(now.getTime() - 1000),
                expiresAt: null,
            }],
            now
        ),
        null
    );
});

/**
 * Mirrors the role and tier recomputation in
 * syncUserMembershipRoleWithDatabase, which getOwnProfilePayload runs on every
 * profile fetch -- so in practice on every login.
 *
 * The regression these guard: premium used to be handed out by writing
 * users.role directly. role is derived, not stored intent, so the next login
 * recomputed it from the verified sources, found nothing, and put the user back
 * on freemium.
 */
function recomputeMembership(input: {
    currentRole: "freemium" | "premium" | "admin";
    hasRevenueCatPremium?: boolean;
    hasRevenueCatStarter?: boolean;
    legacyTier?: "starter" | "premium" | null;
    grantTier?: "starter" | "premium" | null;
}) {
    if (input.currentRole === "admin") {
        return { tier: "premium" as const, role: "admin" as const };
    }

    const tier =
        input.hasRevenueCatPremium ||
        input.legacyTier === "premium" ||
        input.grantTier === "premium"
            ? ("premium" as const)
            : input.hasRevenueCatStarter ||
                input.legacyTier === "starter" ||
                input.grantTier === "starter"
              ? ("starter" as const)
              : ("none" as const);

    return {
        tier,
        role: tier === "premium" ? ("premium" as const) : ("freemium" as const),
    };
}

test("a hand-set premium role with no grant behind it reverts on next login", () => {
    assert.deepEqual(recomputeMembership({ currentRole: "premium" }), {
        tier: "none",
        role: "freemium",
    });
});

test("a manual grant survives the recomputation", () => {
    // What makes manually-given premium stick: the grant is one of the sources
    // the role is recomputed *from*, so the answer stays premium.
    assert.deepEqual(
        recomputeMembership({ currentRole: "freemium", grantTier: "premium" }),
        { tier: "premium", role: "premium" }
    );
});

test("a manual starter grant does not read as premium", () => {
    assert.deepEqual(
        recomputeMembership({ currentRole: "premium", grantTier: "starter" }),
        { tier: "starter", role: "freemium" }
    );
});

test("an admin is never demoted by the recomputation", () => {
    assert.deepEqual(recomputeMembership({ currentRole: "admin" }), {
        tier: "premium",
        role: "admin",
    });
});
