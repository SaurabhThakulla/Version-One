import { and, desc, eq, gt, isNotNull, lte, sql } from "drizzle-orm";
import { ImapFlow } from "imapflow";

import { db } from "../db/index.js";
import { membershipOrders, membershipPlans, users } from "../db/schema.js";
import {
    assertNoRenewingPlan,
    grantPaidPeriod,
    ShopServiceError,
} from "./shop.service.js";
import {
    buildUpiUri,
    confirmsByItself,
    freeUpiAmount,
    getUpiAlertConfig,
    readUpiAlert,
    UPI_PRICES_MINOR,
    type UpiAlertConfig,
    type UpiCredit,
} from "./upi.utils.js";

// UPI orders are membership_orders rows with provider "upi":
//   amount_minor        the exact amount asked for, paise included
//   provider_payment_id the UTR: what the buyer typed, or the bank's once paid
//   provider_order_id   "upi:<UTR>" once paid; unique, so a payment counts once

const MINUTE_MS = 60_000;
/** Reopening the checkout within this time shows the same amount. */
const REUSE_MS = 30 * MINUTE_MS;
/** A credit pays an order opened at most this long before it. */
const MATCH_MS = 60 * MINUTE_MS;
/** Longer than MATCH_MS, so a late payment never lands on someone else's order. */
const HOLD_MS = 120 * MINUTE_MS;
/** Lets the bank's Date header run a little behind our clock. */
const CLOCK_SKEW_MS = 2 * MINUTE_MS;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Order = typeof membershipOrders.$inferSelect;

// Serializes amounts and credits, so two checkouts cannot take the same paise.
const lockUpi = (tx: Tx) => tx.execute(sql`select pg_advisory_xact_lock(7074669)`);
const ago = (ms: number) => new Date(Date.now() - ms);
const isPendingUpi = and(
    eq(membershipOrders.provider, "upi"),
    eq(membershipOrders.status, "pending")
);

const toPublicOrder = (order: Order) => ({
    id: order.id,
    planId: order.planId,
    amountMinor: order.amountMinor,
    status: order.status,
    /** The buyer sent a UTR and an admin has yet to check it. */
    reported: order.status === "pending" && order.providerPaymentId !== null,
    /** False: no bank alert will come, so the buyer has to send the UTR. */
    confirmsByItself: confirmsByItself(order.amountMinor),
    upiUri: buildUpiUri(order.amountMinor),
    createdAt: order.createdAt,
});

export const createUpiOrder = async (userId: string, planId: string) => {
    const base = UPI_PRICES_MINOR[planId];
    if (!base) throw new ShopServiceError("Membership plan not found", 404);
    await assertNoRenewingPlan(userId);

    return db.transaction(async (tx) => {
        await lockUpi(tx);
        const [open] = await tx
            .select()
            .from(membershipOrders)
            .where(and(
                isPendingUpi,
                eq(membershipOrders.userId, userId),
                eq(membershipOrders.planId, planId),
                gt(membershipOrders.createdAt, ago(REUSE_MS))
            ))
            .orderBy(desc(membershipOrders.createdAt))
            .limit(1);
        if (open) return toPublicOrder(open);

        const [plan] = await tx
            .select({ id: membershipPlans.id })
            .from(membershipPlans)
            .where(and(eq(membershipPlans.id, planId), eq(membershipPlans.active, true)));
        if (!plan) throw new ShopServiceError("Membership plan not found", 404);

        const held = await tx
            .select({ amount: membershipOrders.amountMinor })
            .from(membershipOrders)
            .where(and(isPendingUpi, gt(membershipOrders.createdAt, ago(HOLD_MS))));
        const amountMinor = freeUpiAmount(base, held.map((row) => row.amount));
        if (!amountMinor) {
            throw new ShopServiceError("Too many payments are open right now. Please try again in a few minutes.", 503);
        }

        const now = new Date();
        const [order] = await tx
            .insert(membershipOrders)
            .values({
                userId,
                planId,
                amountMinor,
                currency: "INR",
                provider: "upi",
                idempotencyKey: `upi:${crypto.randomUUID()}`,
                createdAt: now,
                updatedAt: now,
            })
            .returning();
        return toPublicOrder(order!);
    });
};

const ownOrder = (userId: string, orderId: string) =>
    and(
        eq(membershipOrders.id, orderId),
        eq(membershipOrders.userId, userId),
        eq(membershipOrders.provider, "upi")
    );

export const getUpiOrder = async (userId: string, orderId: string) => {
    const [order] = await db.select().from(membershipOrders).where(ownOrder(userId, orderId));
    if (!order) throw new ShopServiceError("Payment not found", 404);
    return toPublicOrder(order);
};

/** Saves the UTR a buyer typed, for an admin to check. Grants nothing. */
export const reportUpiPayment = async (userId: string, orderId: string, utr: string) => {
    const [order] = await db
        .update(membershipOrders)
        .set({ providerPaymentId: utr, updatedAt: new Date() })
        .where(and(ownOrder(userId, orderId), isPendingUpi))
        .returning();
    // Already paid or rejected: the current state is the answer.
    return order ? toPublicOrder(order) : getUpiOrder(userId, orderId);
};

const settle = async (tx: Tx, order: Order, utr: string) => {
    const providerOrderId = `upi:${utr}`;
    const [used] = await tx
        .select({ id: membershipOrders.id })
        .from(membershipOrders)
        .where(eq(membershipOrders.providerOrderId, providerOrderId));
    if (used) return false;

    const [plan] = await tx
        .select()
        .from(membershipPlans)
        .where(eq(membershipPlans.id, order.planId));
    const [user] = await tx
        .select({ role: users.role })
        .from(users)
        .where(eq(users.id, order.userId))
        .for("update");
    if (!plan || !user) throw new ShopServiceError("Payment not found", 404);

    await tx
        .update(membershipOrders)
        .set({ status: "paid", providerOrderId, providerPaymentId: utr, updatedAt: new Date() })
        .where(eq(membershipOrders.id, order.id));
    await grantPaidPeriod(tx, { userId: order.userId, role: user.role, plan, orderId: order.id });
    return true;
};

/** Pays the waiting order whose exact amount the bank reports. A UTR pays once. */
export const matchUpiCredit = (credit: UpiCredit) =>
    db.transaction(async (tx) => {
        await lockUpi(tx);
        const received = credit.receivedAt.getTime();
        const [order] = await tx
            .select()
            .from(membershipOrders)
            .where(and(
                isPendingUpi,
                eq(membershipOrders.amountMinor, credit.amountMinor),
                lte(membershipOrders.createdAt, new Date(received + CLOCK_SKEW_MS)),
                gt(membershipOrders.createdAt, new Date(received - MATCH_MS))
            ))
            .orderBy(desc(membershipOrders.createdAt))
            .limit(1)
            .for("update");
        return order ? settle(tx, order, credit.utr) : false;
    });

/** Orders whose buyer sent a UTR, oldest first. */
export const listReportedUpiPayments = () =>
    db
        .select({
            id: membershipOrders.id,
            username: users.username,
            planTitle: membershipPlans.title,
            amountMinor: membershipOrders.amountMinor,
            utr: membershipOrders.providerPaymentId,
            reportedAt: membershipOrders.updatedAt,
        })
        .from(membershipOrders)
        .innerJoin(users, eq(users.id, membershipOrders.userId))
        .innerJoin(membershipPlans, eq(membershipPlans.id, membershipOrders.planId))
        .where(and(isPendingUpi, isNotNull(membershipOrders.providerPaymentId)))
        .orderBy(membershipOrders.updatedAt);

/** An admin's answer after looking for the UTR on the bank statement. */
export const reviewUpiPayment = (orderId: string, approve: boolean) =>
    db.transaction(async (tx) => {
        await lockUpi(tx);
        const [order] = await tx
            .select()
            .from(membershipOrders)
            .where(and(eq(membershipOrders.id, orderId), isPendingUpi))
            .for("update");
        if (!order?.providerPaymentId) {
            throw new ShopServiceError("No reported payment is waiting under that id", 404);
        }
        if (!approve) {
            await tx
                .update(membershipOrders)
                .set({ status: "failed", updatedAt: new Date() })
                .where(eq(membershipOrders.id, orderId));
            return;
        }
        if (!(await settle(tx, order, order.providerPaymentId))) {
            throw new ShopServiceError("That UTR already paid for another order", 409);
        }
    });

const POLL_MS = 15_000;

/** Reads new bank mail while an order is waiting and pays the orders it names. */
const pollAlerts = async (config: UpiAlertConfig, handled: Set<string>) => {
    const [waiting] = await db
        .select({ id: membershipOrders.id })
        .from(membershipOrders)
        .where(and(isPendingUpi, gt(membershipOrders.createdAt, ago(MATCH_MS))))
        .limit(1);
    if (!waiting) return;

    const client = new ImapFlow({
        host: "imap.gmail.com",
        port: 993,
        secure: true,
        auth: { user: config.user, pass: config.password },
        logger: false,
        socketTimeout: 30_000,
    });
    // Without a listener a dropped connection would end the process.
    client.on("error", () => undefined);
    await client.connect();
    try {
        // Read-only: Prepyo reads the same inbox.
        await client.mailboxOpen("INBOX", { readOnly: true });
        const uids = new Set<number>();
        for (const domain of config.domains) {
            const found = await client.search({ since: ago(24 * 60 * MINUTE_MS), from: domain }, { uid: true });
            for (const uid of found || []) if (!handled.has(String(uid))) uids.add(uid);
        }
        for (const uid of uids) {
            const message = await client.fetchOne(String(uid), { source: { maxLength: 2 << 20 } }, { uid: true });
            const credit = message && message.source ? await readUpiAlert(message.source, config) : null;
            if (credit) {
                const matched = await matchUpiCredit(credit);
                console.log(`UPI alert read: ${credit.amountMinor} paise, ${matched ? "order paid" : "no order"}`);
            }
            handled.add(String(uid));
        }
    } finally {
        await client.logout().catch(() => client.close());
    }
};

export const watchUpiAlerts = () => {
    const config = getUpiAlertConfig();
    if (!config) {
        console.log("UPI alerts are off: UPI payments wait for a manual check");
        return;
    }
    // Starts empty, so a restart reads the last day again; the UTR check makes that harmless.
    const handled = new Set<string>();
    const tick = async () => {
        try {
            await pollAlerts(config, handled);
        } catch (error) {
            console.warn("UPI alerts could not be read:", error instanceof Error ? error.message : error);
        }
        setTimeout(() => void tick(), POLL_MS);
    };
    void tick();
};
