/**
 * UPI money paths against a real PostgreSQL: what a credit unlocks, and that it
 * unlocks it once. Local test database only, as in workout-finish.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import fs from "node:fs";

import { parse } from "dotenv";
import { eq, inArray } from "drizzle-orm";

const env = fs.existsSync(".env.local-test") ? parse(fs.readFileSync(".env.local-test")) : {};
const url = env.DATABASE_URL ?? "";
const isLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(url);

describe("UPI orders", { skip: isLocal ? false : "no local test database configured" }, () => {
    let upi: typeof import("../src/services/upi.service.js");
    let db: typeof import("../src/db/index.js")["db"];
    let pool: typeof import("../src/db/index.js")["pool"];
    let schema: typeof import("../src/db/schema.js");
    let access: typeof import("../src/services/membership.service.js");
    const alice = "00000000-0000-4000-8000-00000000f0a1";
    const bob = "00000000-0000-4000-8000-00000000f0b1";
    const utr = () => String(Math.floor(Math.random() * 9e11) + 1e11);
    const clean = async () => {
        const mine = inArray(schema.userSubscriptions.userId, [alice, bob]);
        await db.delete(schema.userSubscriptions).where(mine);
        await db.delete(schema.membershipOrders).where(inArray(schema.membershipOrders.userId, [alice, bob]));
        await db.delete(schema.users).where(inArray(schema.users.id, [alice, bob]));
    };
    const plansOf = (userId: string) =>
        db.select().from(schema.userSubscriptions).where(eq(schema.userSubscriptions.userId, userId));

    before(async () => {
        process.env.DATABASE_URL = url;
        process.env.NODE_ENV = "development";
        process.env.REVENUECAT_ALLOWED_ENVIRONMENTS = "SANDBOX";
        process.env.ACCESS_OVERRIDE_ENVIRONMENT = "SANDBOX";
        ({ db, pool } = await import("../src/db/index.js"));
        schema = await import("../src/db/schema.js");
        upi = await import("../src/services/upi.service.js");
        access = await import("../src/services/membership.service.js");
        await clean();
        await db.insert(schema.users).values([alice, bob].map((id, i) => ({
            id,
            username: `upi-test-${i}`,
            email: `upi-test-${i}@example.test`,
            password: "x",
        })));
    });
    after(async () => {
        await clean();
        await pool.end();
    });

    it("gives each buyer their own amount and pays only the matching one, once", async () => {
        const [a, b] = await Promise.all([upi.createUpiOrder(alice, "yearly"), upi.createUpiOrder(bob, "yearly")]);
        assert.notEqual(a.amountMinor, b.amountMinor);
        assert.equal((await upi.createUpiOrder(alice, "yearly")).id, a.id);

        const credit = { amountMinor: a.amountMinor, utr: utr(), receivedAt: new Date() };
        assert.equal(await upi.matchUpiCredit({ ...credit, amountMinor: 69900 }), false);
        assert.equal(await upi.matchUpiCredit(credit), true);
        assert.equal(await upi.matchUpiCredit(credit), false);
        // The same payment cannot pay another order either.
        assert.equal(await upi.matchUpiCredit({ ...credit, amountMinor: b.amountMinor }), false);

        assert.equal((await upi.getUpiOrder(alice, a.id)).status, "paid");
        const [plan, ...rest] = await plansOf(alice);
        assert.equal(rest.length, 0);
        assert.equal(Math.round((plan!.endsAt.getTime() - plan!.startsAt.getTime()) / 864e5), 365);
        assert.equal(plan!.autoRenew, false);
        assert.equal((await access.resolveSubscriptionAccess(alice))?.tier, "premium");
        assert.equal((await plansOf(bob)).length, 0);
    });

    it("ignores a credit that arrives more than an hour later", async () => {
        const b = await upi.createUpiOrder(bob, "yearly");
        const late = { amountMinor: b.amountMinor, utr: utr(), receivedAt: new Date(Date.now() + 61 * 60_000) };
        assert.equal(await upi.matchUpiCredit(late), false);
    });

    it("a reported payment grants nothing until an admin approves it", async () => {
        const order = await upi.createUpiOrder(bob, "monthly");
        assert.equal(order.confirmsByItself, false);
        await assert.rejects(upi.reviewUpiPayment(order.id, true), /No reported payment/);
        await assert.rejects(upi.reportUpiPayment(alice, order.id, utr()), /not found/);

        assert.equal((await upi.reportUpiPayment(bob, order.id, utr())).reported, true);
        assert.equal((await plansOf(bob)).length, 0);
        assert.ok((await upi.listReportedUpiPayments()).some((row) => row.id === order.id));

        await upi.reviewUpiPayment(order.id, true);
        const [plan] = await plansOf(bob);
        assert.equal(Math.round((plan!.endsAt.getTime() - plan!.startsAt.getTime()) / 864e5), 30);
        await assert.rejects(upi.reviewUpiPayment(order.id, true), /No reported payment/);
    });

    it("rejecting grants nothing", async () => {
        const order = await upi.createUpiOrder(alice, "monthly");
        await upi.reportUpiPayment(alice, order.id, utr());
        await upi.reviewUpiPayment(order.id, false);
        assert.equal((await upi.getUpiOrder(alice, order.id)).status, "failed");
        assert.equal((await plansOf(alice)).length, 1);
    });
});
