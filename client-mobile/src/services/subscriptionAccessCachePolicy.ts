import type { SubscriptionAccess } from "../api/subscriptionAccess";

/**
 * Rules deciding when a previously verified grant may stand in for an
 * unreachable server. Kept free of runtime imports so it stays directly
 * testable, and so the security boundary lives in one readable place.
 *
 * The server remains authoritative. A cached entry can only ever repeat an
 * answer the server already gave, and is bounded twice over:
 *
 *   1. the subscription's own expiresAt, so it can never extend real access;
 *   2. OFFLINE_GRACE_MS since the last successful verification, so a refunded
 *      or revoked subscription cannot be ridden indefinitely by staying
 *      offline.
 */
export const OFFLINE_GRACE_MS = 72 * 60 * 60 * 1000;

export type CachedAccessEntry = {
    access: SubscriptionAccess;
    verifiedAt: string;
};

export type CachedAccessResult = {
    access: SubscriptionAccess;
    verifiedAt: Date;
};

export function evaluateCachedAccess(
    entry: CachedAccessEntry,
    now: Date,
    graceMs: number = OFFLINE_GRACE_MS
): CachedAccessResult | null {
    // Only a positive answer is worth replaying. A cached denial would just
    // reproduce the paywall the caller already shows when a request fails.
    if (!entry.access?.authorized) return null;

    const verifiedAt = new Date(entry.verifiedAt);
    if (Number.isNaN(verifiedAt.getTime())) return null;
    // A clock moved backwards should invalidate rather than extend the window.
    if (verifiedAt.getTime() > now.getTime()) return null;
    if (now.getTime() - verifiedAt.getTime() > graceMs) return null;

    if (entry.access.expiresAt) {
        const expiresAt = new Date(entry.access.expiresAt);
        if (Number.isNaN(expiresAt.getTime())) return null;
        if (expiresAt.getTime() <= now.getTime()) return null;
    }

    return { access: entry.access, verifiedAt };
}
