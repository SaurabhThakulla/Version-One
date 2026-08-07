import AsyncStorage from "@react-native-async-storage/async-storage";

import type { SubscriptionAccess } from "../api/subscriptionAccess";
import { parseSubscriptionAccessEnvelope } from "../api/subscriptionAccess";
import {
    evaluateCachedAccess,
    type CachedAccessEntry,
    type CachedAccessResult,
} from "./subscriptionAccessCachePolicy";

/**
 * Persists the last server-verified access so a cold start without
 * connectivity does not strand a paying member behind the paywall.
 *
 * This is only ever consulted when the network call fails. A reachable server
 * always wins, including when it revokes access. The expiry rules live in
 * subscriptionAccessCachePolicy.
 */
const CACHE_KEY_PREFIX = "aura_subscription_access_v1:";

export const subscriptionAccessCacheKey = (userId: string) =>
    `${CACHE_KEY_PREFIX}${userId}`;

export const isSubscriptionAccessCacheKey = (key: string) =>
    key.startsWith(CACHE_KEY_PREFIX);

export async function saveSubscriptionAccessToCache(
    userId: string,
    access: SubscriptionAccess,
    verifiedAt = new Date()
): Promise<void> {
    try {
        if (!access.authorized) {
            // Losing access must drop the cache rather than preserve the last yes.
            await AsyncStorage.removeItem(subscriptionAccessCacheKey(userId));
            return;
        }

        const entry: CachedAccessEntry = {
            access,
            verifiedAt: verifiedAt.toISOString(),
        };
        await AsyncStorage.setItem(
            subscriptionAccessCacheKey(userId),
            JSON.stringify(entry)
        );
    } catch {
        // The cache is an optimisation; failing to write it must never break an
        // otherwise successful verification.
    }
}

export async function readSubscriptionAccessFromCache(
    userId: string,
    now = new Date()
): Promise<CachedAccessResult | null> {
    try {
        const raw = await AsyncStorage.getItem(
            subscriptionAccessCacheKey(userId)
        );
        if (!raw) return null;

        const parsed = JSON.parse(raw) as Partial<CachedAccessEntry>;
        if (!parsed || typeof parsed.verifiedAt !== "string") return null;

        // Reuse the network parser so a tampered or outdated entry is held to
        // exactly the same shape rules as a real server response.
        const { access } = parseSubscriptionAccessEnvelope({
            success: true,
            access: parsed.access,
        });

        const result = evaluateCachedAccess(
            { access, verifiedAt: parsed.verifiedAt },
            now
        );
        if (!result) {
            await AsyncStorage.removeItem(subscriptionAccessCacheKey(userId));
            return null;
        }

        return result;
    } catch {
        return null;
    }
}

export async function clearSubscriptionAccessCache(
    userId: string
): Promise<void> {
    try {
        await AsyncStorage.removeItem(subscriptionAccessCacheKey(userId));
    } catch {
        // Best effort: logout must not fail because storage is unavailable.
    }
}
