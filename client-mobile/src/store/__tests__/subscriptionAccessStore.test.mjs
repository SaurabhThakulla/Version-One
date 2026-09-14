import test from "node:test";
import assert from "node:assert/strict";

import { useSubscriptionAccessStore } from "../subscriptionAccessStore.ts";

/**
 * The rules deciding when a grant read back from device storage may stand in
 * for the server. The failure mode is expensive in both directions: too strict
 * and a paying member is held on the paywall, too loose and a stale answer
 * outlives a real one.
 */

const grant = (authorized = true) => ({
    authorized,
    tier: authorized ? "premium" : "none",
    source: authorized ? "revenuecat" : "none",
    status: authorized ? "active" : "expired",
    expiresAt: null,
    store: null,
    productId: null,
});

const reset = () => useSubscriptionAccessStore.getState().clearSession();

test("a cached grant opens the app while the check is still running", () => {
    reset();
    const store = useSubscriptionAccessStore.getState();
    store.beginSession("user-1");
    store.beginRequest("user-1");
    assert.equal(useSubscriptionAccessStore.getState().phase, "checking");

    assert.equal(
        useSubscriptionAccessStore
            .getState()
            .adoptCachedAccess("user-1", grant()),
        true
    );

    const state = useSubscriptionAccessStore.getState();
    assert.equal(state.phase, "ready");
    assert.equal(state.access?.authorized, true);
});

test("a cached grant never overwrites an answer the server already gave", () => {
    // Including a denial: the server is the authority, and replaying a stored
    // yes over its no would be the one thing device storage must never do.
    reset();
    const store = useSubscriptionAccessStore.getState();
    store.beginSession("user-1");
    const revision = store.beginRequest("user-1");
    useSubscriptionAccessStore
        .getState()
        .completeRequest("user-1", revision, grant(false));

    assert.equal(
        useSubscriptionAccessStore
            .getState()
            .adoptCachedAccess("user-1", grant(true)),
        false
    );
    assert.equal(useSubscriptionAccessStore.getState().access?.authorized, false);
});

test("a cached grant still applies after an overlapping refresh moved the revision", () => {
    // The regression this guards: the offline fallback used completeRequest,
    // which is revision-guarded, so a second refresh starting while the first
    // was in flight discarded the rescue -- and the second one, failing for the
    // same lack of network, dropped the member on the paywall.
    reset();
    const store = useSubscriptionAccessStore.getState();
    store.beginSession("user-1");
    const staleRevision = store.beginRequest("user-1");
    const freshRevision = useSubscriptionAccessStore
        .getState()
        .beginRequest("user-1");
    assert.notEqual(staleRevision, freshRevision);

    assert.equal(
        useSubscriptionAccessStore
            .getState()
            .adoptCachedAccess("user-1", grant()),
        true
    );
    assert.equal(useSubscriptionAccessStore.getState().phase, "ready");
});

test("a cached grant is ignored once the session belongs to someone else", () => {
    reset();
    useSubscriptionAccessStore.getState().beginSession("user-2");

    assert.equal(
        useSubscriptionAccessStore
            .getState()
            .adoptCachedAccess("user-1", grant()),
        false
    );
    assert.equal(useSubscriptionAccessStore.getState().access, null);
});
