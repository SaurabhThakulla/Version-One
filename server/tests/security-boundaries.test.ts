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

test("ad reward verification fails closed in production", () => {
    const original = {
        nodeEnv: process.env.NODE_ENV,
        ssv: process.env.ADMOB_SSV_ENABLED,
        client: process.env.ALLOW_CLIENT_AD_REWARD_CLAIMS,
    };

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
    } finally {
        if (original.nodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = original.nodeEnv;
        if (original.ssv === undefined) delete process.env.ADMOB_SSV_ENABLED;
        else process.env.ADMOB_SSV_ENABLED = original.ssv;
        if (original.client === undefined) delete process.env.ALLOW_CLIENT_AD_REWARD_CLAIMS;
        else process.env.ALLOW_CLIENT_AD_REWARD_CLAIMS = original.client;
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
