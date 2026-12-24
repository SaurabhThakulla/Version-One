import { and, desc, eq, gt, inArray, ne } from "drizzle-orm";

import { db } from "../db/index.js";
import { users } from "../db/schema.js";
import { membershipOrders, membershipPlans, paddleCoinOrders } from "../db/shop.schema.js";
import { listReportedUpiPayments } from "./upi.service.js";
import { revenueCatEntitlements, revenueCatWebhookEvents } from "../db/revenuecat.schema.js";

export type BotPurchaseKind =
    | "membership"
    | "coins"
    | "store_new"
    | "store_renewal"
    | "store_one_time"
    /** A UPI payment a buyer says they made; an admin has to check it. */
    | "upi_claim";

export type BotPurchase = {
    /** Stable across polls: the source table's key behind a short prefix. */
    id: string;
    source: "paddle" | "upi" | "play_store" | "app_store" | "store";
    kind: BotPurchaseKind;
    buyer: string;
    product: string;
    /** Null when the store does not tell the server what was charged. */
    amountMinor: number | null;
    currency: string | null;
    at: string;
};

export const BOT_PURCHASES_MAX_LIMIT = 100;

// RevenueCat events that mean money came in. Cancellations, expirations and
// billing issues are lifecycle noise for a sales alert.
const STORE_PURCHASE_EVENT_KINDS: Record<string, BotPurchaseKind> = {
    INITIAL_PURCHASE: "store_new",
    RENEWAL: "store_renewal",
    NON_RENEWING_PURCHASE: "store_one_time",
};

export const storeSourceFor = (store: string | null | undefined): BotPurchase["source"] => {
    const normalized = store?.trim().toUpperCase();
    if (normalized === "PLAY_STORE") return "play_store";
    if (normalized === "APP_STORE" || normalized === "MAC_APP_STORE") return "app_store";
    return "store";
};

/**
 * Newest first, capped. Each source is already limited on its own, so the
 * merge only has to order them and drop the overflow.
 */
export const mergePurchaseFeed = (
    groups: BotPurchase[][],
    limit: number
): BotPurchase[] =>
    groups
        .flat()
        .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.id.localeCompare(b.id)))
        .slice(0, limit);

export const listPurchasesSince = async (
    after: Date,
    limit: number,
    options: { claims?: boolean } = {}
): Promise<BotPurchase[]> => {
    const claims = options.claims ? await listReportedUpiPayments() : [];
    const [membershipRows, coinRows, storeRows] = await Promise.all([
        db
            .select({
                id: membershipOrders.id,
                username: users.username,
                planTitle: membershipPlans.title,
                amountMinor: membershipOrders.amountMinor,
                currency: membershipOrders.currency,
                provider: membershipOrders.provider,
                at: membershipOrders.updatedAt,
            })
            .from(membershipOrders)
            .innerJoin(users, eq(users.id, membershipOrders.userId))
            .innerJoin(membershipPlans, eq(membershipPlans.id, membershipOrders.planId))
            .where(and(
                eq(membershipOrders.status, "paid"),
                // Passes bought with in-app coins bring in no money.
                ne(membershipOrders.currency, "COIN"),
                gt(membershipOrders.updatedAt, after)
            ))
            .orderBy(desc(membershipOrders.updatedAt))
            .limit(limit),
        db
            .select({
                id: paddleCoinOrders.id,
                username: users.username,
                coins: paddleCoinOrders.coins,
                amountMinor: paddleCoinOrders.amountMinor,
                currency: paddleCoinOrders.currency,
                at: paddleCoinOrders.paidAt,
            })
            .from(paddleCoinOrders)
            .innerJoin(users, eq(users.id, paddleCoinOrders.userId))
            .where(and(
                eq(paddleCoinOrders.status, "paid"),
                gt(paddleCoinOrders.paidAt, after)
            ))
            .orderBy(desc(paddleCoinOrders.paidAt))
            .limit(limit),
        db
            .select({
                eventId: revenueCatWebhookEvents.eventId,
                eventType: revenueCatWebhookEvents.eventType,
                appUserId: revenueCatWebhookEvents.appUserId,
                at: revenueCatWebhookEvents.receivedAt,
            })
            .from(revenueCatWebhookEvents)
            .where(and(
                eq(revenueCatWebhookEvents.outcome, "processed"),
                inArray(revenueCatWebhookEvents.eventType, Object.keys(STORE_PURCHASE_EVENT_KINDS)),
                gt(revenueCatWebhookEvents.receivedAt, after)
            ))
            .orderBy(desc(revenueCatWebhookEvents.receivedAt))
            .limit(limit),
    ]);

    // The event row only names the RevenueCat user; the entitlement row holds
    // what they bought and from which store.
    const storeUserIds = [...new Set(
        storeRows
            .map((row) => row.appUserId)
            .filter((id): id is string => Boolean(id && /^[0-9a-f-]{36}$/i.test(id)))
    )];
    const storeBuyers = storeUserIds.length === 0
        ? []
        : await db
            .select({
                userId: users.id,
                username: users.username,
                planTitle: membershipPlans.title,
                productId: revenueCatEntitlements.productId,
                store: revenueCatEntitlements.store,
            })
            .from(users)
            .leftJoin(revenueCatEntitlements, eq(revenueCatEntitlements.userId, users.id))
            .leftJoin(membershipPlans, eq(membershipPlans.id, revenueCatEntitlements.planId))
            .where(inArray(users.id, storeUserIds));
    const storeBuyerById = new Map(storeBuyers.map((buyer) => [buyer.userId, buyer]));

    return mergePurchaseFeed([
        claims
            .filter((row) => row.reportedAt > after)
            .map((row) => ({
                id: `uc:${row.id}:${row.utr}`,
                source: "upi",
                kind: "upi_claim",
                buyer: row.username,
                product: `${row.planTitle} (UTR ${row.utr})`,
                amountMinor: row.amountMinor,
                currency: "INR",
                at: row.reportedAt.toISOString(),
            })),
        membershipRows.map((row) => ({
            id: `mo:${row.id}`,
            source: row.provider === "upi" ? "upi" : "paddle",
            kind: "membership",
            buyer: row.username,
            product: row.planTitle,
            amountMinor: row.amountMinor,
            currency: row.currency,
            at: row.at.toISOString(),
        })),
        coinRows.map((row) => ({
            id: `co:${row.id}`,
            source: "paddle",
            kind: "coins",
            buyer: row.username,
            product: `${row.coins} coins`,
            amountMinor: row.amountMinor,
            currency: row.currency,
            // paidAt is set together with the paid status; the filter above
            // already excluded rows without it.
            at: (row.at as Date).toISOString(),
        })),
        storeRows.map((row) => {
            const buyer = row.appUserId ? storeBuyerById.get(row.appUserId) : undefined;
            return {
                id: `rc:${row.eventId}`,
                source: storeSourceFor(buyer?.store),
                kind: STORE_PURCHASE_EVENT_KINDS[row.eventType]!,
                buyer: buyer?.username ?? "Unknown user",
                product: buyer?.planTitle ?? buyer?.productId ?? "Subscription",
                amountMinor: null,
                currency: null,
                at: row.at.toISOString(),
            };
        }),
    ], limit);
};
