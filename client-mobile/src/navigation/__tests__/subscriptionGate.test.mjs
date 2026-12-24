import test from "node:test";
import assert from "node:assert/strict";

import { resolveAppNavigationGate, resolveFirstLogOffer } from "../subscriptionGate.ts";

test("guests only see authentication and onboarding", () =>
    assert.equal(
        resolveAppNavigationGate({
            authenticated: false,
            accessPhase: "ready",
            serverAuthorized: true,
        }),
        "guest"
    ));

test("a new account goes straight to the access check, not onboarding", () =>
    // Onboarding now happens before signup, so nothing sits between
    // authenticating and verifying access.
    assert.equal(
        resolveAppNavigationGate({
            authenticated: true,
            accessPhase: "idle",
            serverAuthorized: false,
        }),
        "checking-access"
    ));

test("unknown access fails closed while checking", () =>
    assert.equal(
        resolveAppNavigationGate({
            authenticated: true,
            accessPhase: "checking",
            serverAuthorized: false,
        }),
        "checking-access"
    ));

test("only a ready server authorization unlocks main routes", () => {
    assert.equal(
        resolveAppNavigationGate({
            authenticated: true,
            accessPhase: "ready",
            serverAuthorized: true,
        }),
        "authorized"
    );
    assert.equal(
        resolveAppNavigationGate({
            authenticated: true,
            accessPhase: "ready",
            serverAuthorized: false,
        }),
        "paywall"
    );
    assert.equal(
        resolveAppNavigationGate({
            authenticated: true,
            accessPhase: "error",
            serverAuthorized: true,
        }),
        "paywall"
    );
});

test("the plans follow a new user's first log, once, on Home", () => {
    const logged = { pending: true, onHome: true, hasLogged: true, accessKnown: true, isPremium: false };
    assert.equal(resolveFirstLogOffer(logged), "show");
    assert.equal(resolveFirstLogOffer({ ...logged, hasLogged: false }), "wait");
    assert.equal(resolveFirstLogOffer({ ...logged, onHome: false }), "wait");
    assert.equal(resolveFirstLogOffer({ ...logged, pending: false }), "wait");
    assert.equal(resolveFirstLogOffer({ ...logged, accessKnown: false }), "wait");
    assert.equal(resolveFirstLogOffer({ ...logged, isPremium: true }), "drop");
});
