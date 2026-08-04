import assert from "node:assert/strict";
import test from "node:test";

import { getAdRewardVerificationMode } from "../src/services/admob-ssv.service.js";
import { canViewPostFromFacts } from "../src/services/post-visibility.service.js";
import {
    appendOAuthReturnParams,
    isAllowedOAuthReturnUrl,
    normalizeOAuthReturnUrl,
    renderOAuthRedirectPage,
} from "../src/utils/oauth-return-url.js";
import { generateOtp, hashOtp, otpMatchesHash } from "../src/utils/otp.js";
import { getRequestDateKey, getTimezoneOffsetMinutes, getTrustedTaskDateKey, isAllowedTaskMutationDate } from "../src/utils/task-security.js";

test("OAuth return URLs require an exact configured target and render without script", () => {
    const allowed = new Set([normalizeOAuthReturnUrl("aurax://auth/google/callback")!]);

    assert.equal(isAllowedOAuthReturnUrl("aurax://auth/google/callback", allowed), true);
    assert.equal(isAllowedOAuthReturnUrl("aurax://evil", allowed), false);
    assert.equal(isAllowedOAuthReturnUrl("aurax://auth/google/callback?next=evil", allowed), false);
    assert.equal(isAllowedOAuthReturnUrl("aurax://auth/google/callback</script><script>alert(1)</script>", allowed), false);

    const redirectUrl = appendOAuthReturnParams("aurax://auth/google/callback", { code: "safe_code" });
    const page = renderOAuthRedirectPage(redirectUrl);
    assert.doesNotMatch(page, /<script/i);
    assert.match(page, /Content-Security-Policy/);
    assert.match(page, /code=safe_code/);
});

test("private posts are visible only to the owner, admins, or users followed by the author", () => {
    const base = {
        authorId: "author",
        viewerId: "viewer",
        authorIsPrivate: true,
        authorFollowsViewer: false,
        viewerIsAdmin: false,
    };

    assert.equal(canViewPostFromFacts(base), false);
    assert.equal(canViewPostFromFacts({ ...base, authorFollowsViewer: true }), true);
    assert.equal(canViewPostFromFacts({ ...base, viewerId: "author" }), true);
    assert.equal(canViewPostFromFacts({ ...base, viewerIsAdmin: true }), true);
    assert.equal(canViewPostFromFacts({ ...base, authorIsPrivate: false }), true);
    assert.equal(canViewPostFromFacts({ ...base, authorIsPrivate: false, usersBlocked: true }), false);
    assert.equal(canViewPostFromFacts({ ...base, viewerIsAdmin: true, usersBlocked: true }), true);
});

test("task mutations reject client-selected historical and future dates", () => {
    const trustedToday = "2026-07-15";

    assert.equal(isAllowedTaskMutationDate(undefined, trustedToday), true);
    assert.equal(isAllowedTaskMutationDate(trustedToday, trustedToday), true);
    assert.equal(isAllowedTaskMutationDate("2026-07-14", trustedToday), false);
    assert.equal(isAllowedTaskMutationDate("2026-07-16", trustedToday), false);
});

test("task mutation day follows the client timezone offset", () => {
    const nearMidnightUtc = new Date("2026-07-15T19:00:00.000Z");

    assert.equal(getTrustedTaskDateKey(nearMidnightUtc), "2026-07-15");
    assert.equal(getTrustedTaskDateKey(nearMidnightUtc, -330), "2026-07-16");
    assert.equal(getTrustedTaskDateKey(nearMidnightUtc, 420), "2026-07-15");
});

test("timezone headers are bounded and derive a local calendar day", () => {
    const now = new Date("2026-07-15T19:00:00.000Z");
    assert.equal(getTimezoneOffsetMinutes("-330"), -330);
    assert.equal(getTimezoneOffsetMinutes("900"), undefined);
    assert.equal(getTimezoneOffsetMinutes("not-a-number"), undefined);
    assert.equal(getRequestDateKey("-330", now), "2026-07-16");
});

const AD_REWARD_ENV_KEYS = [
    "NODE_ENV",
    "ADMOB_SSV_ENABLED",
    "ALLOW_CLIENT_AD_REWARD_CLAIMS",
    "AD_REWARD_CLIENT_CLAIM_USER_IDS",
] as const;

const snapshotAdRewardEnv = () => {
    const original = AD_REWARD_ENV_KEYS.map(
        (key) => [key, process.env[key]] as const
    );

    return function restoreAdRewardEnv() {
        for (const [key, value] of original) {
            if (value === undefined) {
                delete process.env[key];
            } else {
                process.env[key] = value;
            }
        }
    };
};

test("ad reward verification fails closed in production", () => {
    const restore = snapshotAdRewardEnv();

    try {
        process.env.NODE_ENV = "production";
        process.env.ADMOB_SSV_ENABLED = "false";
        process.env.ALLOW_CLIENT_AD_REWARD_CLAIMS = "true";
        assert.equal(getAdRewardVerificationMode(), "disabled");

        process.env.ADMOB_SSV_ENABLED = "true";
        assert.equal(getAdRewardVerificationMode(), "ssv");

        process.env.NODE_ENV = "development";
        process.env.ADMOB_SSV_ENABLED = "false";
        assert.equal(getAdRewardVerificationMode(), "client");

        // Outside production the client fallback outranks SSV, so a dev server
        // still credits rewards that AdMob could never call back to deliver.
        process.env.ADMOB_SSV_ENABLED = "true";
        assert.equal(getAdRewardVerificationMode(), "client");

        process.env.ALLOW_CLIENT_AD_REWARD_CLAIMS = "false";
        assert.equal(getAdRewardVerificationMode(), "ssv");
    } finally {
        restore();
    }
});

test("ad reward tester allowlist is scoped to the accounts it names", () => {
    const restore = snapshotAdRewardEnv();
    const tester = "3f8b1c22-5d4e-4a19-9b70-2c6de1f0a4b8";
    const otherUser = "9a1d0e77-2b34-4c58-8f61-7e0ab3c9d512";

    try {
        process.env.NODE_ENV = "production";
        process.env.ADMOB_SSV_ENABLED = "true";
        process.env.ALLOW_CLIENT_AD_REWARD_CLAIMS = "false";

        // Internal test builds use Google's test ad units, which can never
        // deliver an SSV callback, so named testers fall back to client claims.
        process.env.AD_REWARD_CLIENT_CLAIM_USER_IDS = tester;
        assert.equal(getAdRewardVerificationMode(tester), "client");
        assert.equal(getAdRewardVerificationMode(tester.toUpperCase()), "client");

        // Everyone else, and any request without a user, stays on SSV.
        assert.equal(getAdRewardVerificationMode(otherUser), "ssv");
        assert.equal(getAdRewardVerificationMode(), "ssv");

        // An unset or malformed allowlist grants nothing.
        process.env.AD_REWARD_CLIENT_CLAIM_USER_IDS = "";
        assert.equal(getAdRewardVerificationMode(tester), "ssv");

        process.env.AD_REWARD_CLIENT_CLAIM_USER_IDS = "not-a-uuid, *";
        assert.equal(getAdRewardVerificationMode(tester), "ssv");

        // The allowlist cannot resurrect rewards when SSV is off entirely.
        process.env.AD_REWARD_CLIENT_CLAIM_USER_IDS = tester;
        process.env.ADMOB_SSV_ENABLED = "false";
        assert.equal(getAdRewardVerificationMode(otherUser), "disabled");
    } finally {
        restore();
    }
});

test("OTP generation uses six digits and stored hashes do not expose the code", () => {
    const originalSecret = process.env.OTP_HASH_SECRET;
    process.env.OTP_HASH_SECRET = "test-only-otp-secret-that-is-at-least-32-bytes";
    try {
        const otp = generateOtp();
        assert.match(otp, /^\d{6}$/);
        const hash = hashOtp("User@Example.com", otp);
        assert.notEqual(hash, otp);
        assert.equal(otpMatchesHash("user@example.com", otp, hash), true);
        assert.equal(otpMatchesHash("user@example.com", "000000", hash), false);
    } finally {
        if (originalSecret === undefined) delete process.env.OTP_HASH_SECRET;
        else process.env.OTP_HASH_SECRET = originalSecret;
    }
});
