import test from "node:test";
import assert from "node:assert/strict";

import { resolveAppNavigationGate } from "../subscriptionGate.ts";

test("guests only see authentication", () =>
    assert.equal(
        resolveAppNavigationGate({
            authenticated: false,
            pendingOnboarding: false,
            accessPhase: "ready",
            serverAuthorized: true,
        }),
        "guest"
    ));

test("onboarding precedes subscription access", () =>
    assert.equal(
        resolveAppNavigationGate({
            authenticated: true,
            pendingOnboarding: true,
            accessPhase: "ready",
            serverAuthorized: false,
        }),
        "onboarding"
    ));

test("unknown access fails closed while checking", () =>
    assert.equal(
        resolveAppNavigationGate({
            authenticated: true,
            pendingOnboarding: false,
            accessPhase: "idle",
            serverAuthorized: false,
        }),
        "checking-access"
    ));

test("only a ready server authorization unlocks main routes", () => {
    assert.equal(
        resolveAppNavigationGate({
            authenticated: true,
            pendingOnboarding: false,
            accessPhase: "ready",
            serverAuthorized: true,
        }),
        "authorized"
    );
    assert.equal(
        resolveAppNavigationGate({
            authenticated: true,
            pendingOnboarding: false,
            accessPhase: "ready",
            serverAuthorized: false,
        }),
        "paywall"
    );
    assert.equal(
        resolveAppNavigationGate({
            authenticated: true,
            pendingOnboarding: false,
            accessPhase: "error",
            serverAuthorized: true,
        }),
        "paywall"
    );
});
