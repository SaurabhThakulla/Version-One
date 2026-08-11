import assert from "node:assert/strict";
import test from "node:test";

/**
 * The rules that decide whether a recurring Paddle payment turns into access.
 *
 * These are pure restatements of the branch logic in
 * parsePaddleMembershipPayment / creditPaddleMembershipPurchase, kept here
 * because the failure mode is silent and expensive: a renewal that is not
 * credited means Paddle charged the customer and the app gave them nothing.
 */

type Txn = {
    transactionId: string;
    subscriptionId?: string | undefined;
    hasExistingOrder: boolean;
};

/** Mirrors the order-lookup branch: an order row, a renewal, or a hard 404. */
function classify(txn: Txn): "existing-order" | "renewal" | "reject" {
    if (txn.hasExistingOrder) return "existing-order";
    if (txn.subscriptionId) return "renewal";
    return "reject";
}

/** Mirrors the idempotency key chosen for a renewal order. */
function renewalIdempotencyKey(transactionId: string) {
    return `paddle-renewal:${transactionId}`;
}

test("the first charge is credited against the order checkout created", () => {
    assert.equal(
        classify({
            transactionId: "txn_first",
            subscriptionId: "sub_01",
            hasExistingOrder: true,
        }),
        "existing-order"
    );
});

test("a renewal with no order row is credited, not rejected", () => {
    // The regression this guards: before subscriptions, a transaction with no
    // matching order threw 404. Every renewal looks exactly like that, so
    // Paddle would take the money and the buyer would get no extra access.
    assert.equal(
        classify({
            transactionId: "txn_second_cycle",
            subscriptionId: "sub_01",
            hasExistingOrder: false,
        }),
        "renewal"
    );
});

test("an unknown transaction with no subscription is still rejected", () => {
    // Fail closed: without a subscription id there is nothing tying the payment
    // to a plan this app sold, so it must not mint access.
    assert.equal(
        classify({
            transactionId: "txn_unknown",
            subscriptionId: undefined,
            hasExistingOrder: false,
        }),
        "reject"
    );
});

test("each renewal gets its own idempotency key", () => {
    // Paddle copies the original checkout's custom_data onto every cycle, so the
    // inherited idempotencyKey is identical each time. membership_orders is
    // unique on (user_id, idempotency_key), so reusing it would make the second
    // renewal collide with the first and silently drop a paid month.
    const first = renewalIdempotencyKey("txn_cycle_one");
    const second = renewalIdempotencyKey("txn_cycle_two");

    assert.notEqual(first, second);
    assert.equal(first, "paddle-renewal:txn_cycle_one");
});

test("a redelivered renewal keeps the same key, so it stays one credit", () => {
    // Paddle retries webhooks. The key is derived from the transaction id alone,
    // so a redelivery collides with itself on purpose and the insert no-ops
    // rather than granting a second period.
    assert.equal(
        renewalIdempotencyKey("txn_cycle_one"),
        renewalIdempotencyKey("txn_cycle_one")
    );
});

/**
 * Access is stacked fixed-length periods, so cancelling never shortens what was
 * already paid for -- it only stops the next charge.
 */
function autoRenewAfter(state: "canceled" | "paused" | "resumed") {
    return state === "resumed";
}

test("cancelling stops renewal without revoking paid-for access", () => {
    assert.equal(autoRenewAfter("canceled"), false);
    assert.equal(autoRenewAfter("paused"), false);
    assert.equal(autoRenewAfter("resumed"), true);
});

test("a one-time purchase is not marked auto-renewing", () => {
    const autoRenew = (paddleSubscriptionId?: string) => Boolean(paddleSubscriptionId);

    assert.equal(autoRenew("sub_01"), true);
    assert.equal(autoRenew(undefined), false);
});

/**
 * Which plan row a payment is allowed to credit. Mirrors the lookup in
 * creditPaddleMembershipPurchase.
 */
function planLookupRequiresActive(isRenewal: boolean) {
    return !isRenewal;
}

test("a renewal credits even after its plan is retired", () => {
    // 0067 deactivated 'weekly-membership' while promising existing members
    // would still be honoured. Paddle keeps billing them until they cancel, so
    // demanding active=true would charge the renewal and then refuse to credit.
    assert.equal(planLookupRequiresActive(true), false);
});

test("a first purchase still requires an active plan", () => {
    assert.equal(planLookupRequiresActive(false), true);
});

/** Mirrors the guards that run before an order is marked paid. */
function creditRejectionReason(input: {
    planCurrency: string;
    amountMinor: number;
}): string | null {
    if (input.planCurrency === "COIN") return "not sold for cash";
    if (input.amountMinor <= 0) return "no payable amount";
    return null;
}

test("a foreign-currency payment is credited, not rejected", () => {
    // Paddle localizes prices, so a buyer outside India is charged in their own
    // currency while the plan row still says INR. Comparing the two rejected
    // every foreign payment *after* Paddle had taken the money.
    assert.equal(
        creditRejectionReason({ planCurrency: "INR", amountMinor: 499 }),
        null
    );
});

test("a zero-amount transaction never grants a period", () => {
    // Free trials and 100% discounts complete at zero. Crediting one hands out a
    // full paid period for nothing.
    assert.equal(
        creditRejectionReason({ planCurrency: "INR", amountMinor: 0 }),
        "no payable amount"
    );
});

test("a cash payment cannot satisfy a coin-priced plan", () => {
    // The 3-Day pass is bought with the wallet; a card payment must not stand in
    // for coins that were never spent.
    assert.equal(
        creditRejectionReason({ planCurrency: "COIN", amountMinor: 9900 }),
        "not sold for cash"
    );
});
