import {
    getSubscriptionAccess,
    redeemSubscriptionAccessCode,
    refreshSubscriptionAccess as refreshSubscriptionAccessFromServer,
    type SubscriptionAccess,
} from "../api/subscriptionAccess";
import { getUserFriendlyApiErrorMessage } from "../api/axios";
import { useAuthStore } from "../store/authStore";
import { useSubscriptionAccessStore } from "../store/subscriptionAccessStore";
import {
    readSubscriptionAccessFromCache,
    saveSubscriptionAccessToCache,
} from "./subscriptionAccessCache";

const retryDelaysMs = [0, 750, 1_500, 3_000, 5_000];
const wait = (milliseconds: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

function operationIsCurrent(userId: string) {
    const auth = useAuthStore.getState();
    const access = useSubscriptionAccessStore.getState();
    return Boolean(
        auth.accessToken &&
            auth.user?.id === userId &&
            access.sessionUserId === userId
    );
}

export async function refreshSubscriptionAccess(
    userId: string,
    options: { attempts?: number; authoritative?: boolean } = {}
): Promise<SubscriptionAccess | null> {
    const attempts = Math.max(
        1,
        Math.min(options.attempts ?? 1, retryDelaysMs.length)
    );
    const store = useSubscriptionAccessStore.getState();
    store.beginSession(userId);
    const revision = useSubscriptionAccessStore
        .getState()
        .beginRequest(userId);

    // Open on the last verified grant while the check runs, rather than holding
    // every launch behind a network round trip. The store is not persisted, so
    // without this a returning member sat on "Checking membership" on every
    // cold start, and a start with no connectivity sat there until the request
    // finally timed out.
    //
    // The server stays the authority: its answer overwrites this the moment it
    // arrives, including a revocation, which also drops the cache. What is
    // replayed here is bounded exactly as the offline fallback below is -- by
    // the grant's own expiry and by OFFLINE_GRACE_MS since it was last
    // verified (see subscriptionAccessCachePolicy) -- so it can never extend
    // real access, only repeat an answer the server already gave.
    if (!useSubscriptionAccessStore.getState().access) {
        const seed = await readSubscriptionAccessFromCache(userId);
        if (seed && operationIsCurrent(userId)) {
            useSubscriptionAccessStore
                .getState()
                .adoptCachedAccess(userId, seed.access);
        }
    }

    for (let attempt = 0; attempt < attempts; attempt += 1) {
        if (attempt > 0) {
            await wait(retryDelaysMs[attempt]!);
        }
        if (!operationIsCurrent(userId)) {
            return null;
        }

        try {
            const access =
                options.authoritative && attempt === 0
                    ? await refreshSubscriptionAccessFromServer()
                    : await getSubscriptionAccess();
            if (!operationIsCurrent(userId)) {
                return null;
            }
            // The server answered, so it is the authority: record it, including
            // a revocation, which clears any cached grant.
            await saveSubscriptionAccessToCache(userId, access);
            useSubscriptionAccessStore
                .getState()
                .completeRequest(userId, revision, access);
            if (access.authorized || attempt === attempts - 1) {
                return access;
            }
        } catch (error) {
            if (attempt === attempts - 1) {
                // Unreachable server only. Re-read rather than trusting the
                // seed above: the read re-checks the expiry and grace window,
                // so a grant that aged out while the app was open is dropped
                // here and the failure below takes over.
                const cached = await readSubscriptionAccessFromCache(userId);
                if (cached && operationIsCurrent(userId)) {
                    // A no-op when the seed already applied this grant, or when
                    // an overlapping refresh moved the revision on -- which is
                    // why this is not completeRequest. See adoptCachedAccess.
                    useSubscriptionAccessStore
                        .getState()
                        .adoptCachedAccess(userId, cached.access);
                    return cached.access;
                }

                useSubscriptionAccessStore.getState().failRequest(
                    userId,
                    revision,
                    getUserFriendlyApiErrorMessage(
                        error,
                        "Access could not be verified. Check your connection and try again."
                    )
                );
                return null;
            }
        }
    }

    return null;
}

export async function redeemAccessCodeForCurrentUser(
    userId: string,
    code: string
) {
    const store = useSubscriptionAccessStore.getState();
    store.beginSession(userId);
    const revision = useSubscriptionAccessStore
        .getState()
        .beginRequest(userId);

    try {
        const access = await redeemSubscriptionAccessCode(code);
        if (!operationIsCurrent(userId)) {
            return null;
        }
        await saveSubscriptionAccessToCache(userId, access);
        useSubscriptionAccessStore
            .getState()
            .completeRequest(userId, revision, access);
        return access;
    } catch (error) {
        useSubscriptionAccessStore.getState().failRequest(
            userId,
            revision,
            getUserFriendlyApiErrorMessage(
                error,
                "The access code could not be redeemed."
            )
        );
        throw error;
    }
}
