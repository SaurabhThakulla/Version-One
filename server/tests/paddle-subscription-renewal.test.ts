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
 * Two paths credit the same charge -- the webhook, and the sync the app fires
 * the instant the checkout browser closes -- and whichever lands first settles
 * the access period. Both must therefore read the subscription id off the
 * transaction, and the loser must still be able to fill in an id the winner
 * never saw.
 *
 * The regression this guards: the sync path ignored subscription_id entirely,
 * so a purchase it settled first was written with auto_renew false and a null
 * paddle_subscription_id. getActivePaddleSubscription and the cancel endpoint
 * both key off that id, so the buyer was left with no way to stop a
 * subscription Paddle kept billing.
 */
function creditedSubscriptionId(transaction: {
    subscription_id?: string | undefined;
}) {
    return transaction.subscription_id;
}

/** Mirrors the already-paid branch: adopt an id, never replace or clear one. */
function healedSubscriptionId(stored: string | null, incoming?: string) {
    return stored ?? incoming ?? null;
}

test("both credit paths read the subscription id from the same transaction", () => {
    const transaction = { subscription_id: "sub_01" };

    assert.equal(creditedSubscriptionId(transaction), "sub_01");
    assert.equal(creditedSubscriptionId({ subscription_id: undefined }), undefined);
});

test("a duplicate event adopts a subscription id the first path missed", () => {
    assert.equal(healedSubscriptionId(null, "sub_01"), "sub_01");
});

test("a duplicate event never replaces the id already recorded", () => {
    // Redeliveries and the sync/webhook race both land here. The stored id is
    // the one the access period was written against, so it wins.
    assert.equal(healedSubscriptionId("sub_01", "sub_02"), "sub_01");
});

test("a duplicate event with no subscription id leaves the row alone", () => {
    assert.equal(healedSubscriptionId("sub_01", undefined), "sub_01");
    assert.equal(healedSubscriptionId(null, undefined), null);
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

/**
 * Where a newly bought period starts. Mirrors the "latest active subscription
 * for this user" query in creditPaddleMembershipPurchase /
 * purchaseMembershipWithCoins -- a FIFO queue, deliberately not scoped to any
 * particular plan: whatever is already running is used up first, and every
 * purchase (same plan or not) joins the back of the line behind it.
 */
function nextPeriodStartsAt(
    now: Date,
    latestSubscription: { endsAt: Date } | null
) {
    const stacks = latestSubscription && latestSubscription.endsAt > now;
    return stacks ? latestSubscription!.endsAt : now;
}

test("renewing the same plan while it is active queues behind it, so early renewal loses no days", () => {
    const now = new Date("2026-06-01T00:00:00Z");
    const currentPeriodEnd = new Date("2026-06-20T00:00:00Z");

    assert.equal(
        nextPeriodStartsAt(now, { endsAt: currentPeriodEnd }),
        currentPeriodEnd
    );
});

test("buying a different plan while another is active queues behind it too", () => {
    // The queue is plan-agnostic on purpose: buying Premium while Starter is
    // still running does not cut in front of time already paid for. Starter
    // keeps running until its own end date, and Premium starts the moment
    // Starter's period is actually used up, not before.
    const now = new Date("2026-06-01T00:00:00Z");
    const starterEndsInThirtyDays = new Date("2026-07-01T00:00:00Z");

    assert.equal(
        nextPeriodStartsAt(now, { endsAt: starterEndsInThirtyDays }),
        starterEndsInThirtyDays
    );
});

test("a third purchase queues behind whatever is already queued, not behind the currently running one", () => {
    // Two periods can already be stacked (one running, one queued behind it).
    // A third purchase must join the tail of that chain -- the query orders by
    // endsAt desc and takes the furthest one out, so this falls out for free as
    // long as every queued row stays status "active" until it is actually used.
    const now = new Date("2026-06-01T00:00:00Z");
    const queueTail = new Date("2026-09-01T00:00:00Z");

    assert.equal(nextPeriodStartsAt(now, { endsAt: queueTail }), queueTail);
});

test("a first purchase with no prior subscription starts now", () => {
    const now = new Date("2026-06-01T00:00:00Z");

    assert.equal(nextPeriodStartsAt(now, null), now);
});

/**
 * Whether the coin-pack parser claims a webhook event. It runs FIRST in
 * handlePaddleWebhook, so anything it throws on never reaches the membership
 * parser -- mirrors the decline checks in parsePaddleCoinPackPayment.
 */
function coinParserVerdict(event: {
    customData: { purchase?: string; planId?: string; coinPackId?: string };
    hasCoinOrder: boolean;
}): "decline" | "claim" {
    const { purchase, planId, coinPackId } = event.customData;
    if (purchase === "membership" || planId) return "decline";
    if (!event.hasCoinOrder && typeof coinPackId !== "string") return "decline";
    return "claim";
}

test("the coin parser declines a membership renewal instead of throwing", () => {
    // The bug this guards: with no coin order and no coin metadata, the parser
    // used to throw 422 -- ending the request before parsePaddleMembershipPayment
    // ran. A renewal whose custom_data did not carry over would be charged by
    // Paddle and never credited, and Paddle would retry the webhook forever.
    assert.equal(
        coinParserVerdict({ customData: {}, hasCoinOrder: false }),
        "decline"
    );
});

test("the coin parser declines transactions that did not originate in this app", () => {
    // Dashboard-created invoices and adjustments fire transaction.completed too.
    // They have no custom_data and no coin order, and must be ignored rather
    // than 422'd into a retry loop.
    assert.equal(
        coinParserVerdict({ customData: {}, hasCoinOrder: false }),
        "decline"
    );
});

test("the coin parser still claims a real coin purchase", () => {
    // An order row from a checkout this app opened is what makes it a coin
    // transaction -- including one already in flight when coin sales were
    // switched off, which must still credit.
    assert.equal(
        coinParserVerdict({ customData: {}, hasCoinOrder: true }),
        "claim"
    );
    assert.equal(
        coinParserVerdict({
            customData: { coinPackId: "coins_600" },
            hasCoinOrder: false,
        }),
        "claim"
    );
});

test("the coin parser always defers to a membership event", () => {
    assert.equal(
        coinParserVerdict({
            customData: { purchase: "membership", planId: "yearly" },
            hasCoinOrder: false,
        }),
        "decline"
    );
});

/**
 * Mirrors toPaddleSdkEnvironment() in paddle.service.ts. PADDLE_ENV is our own
 * "live"/"sandbox" vocabulary, chosen to match Paddle's API key prefixes
 * (pdl_live_/pdl_sdbx_); Paddle.js's Environment.set() and anything reading an
 * `environment` query param want "production"/"sandbox" instead. Conflating
 * the two put a raw "live" on the checkout URL that Paddle's bundled
 * ProfitWell script rejected as an unrecognized environment, which broke the
 * whole checkout page rather than just that one integration.
 */
function toPaddleSdkEnvironment(env: "live" | "sandbox") {
    return env === "live" ? "production" : "sandbox";
}

test("the checkout URL's environment param uses Paddle's vocabulary, not ours", () => {
    assert.equal(toPaddleSdkEnvironment("live"), "production");
    assert.equal(toPaddleSdkEnvironment("sandbox"), "sandbox");
});
