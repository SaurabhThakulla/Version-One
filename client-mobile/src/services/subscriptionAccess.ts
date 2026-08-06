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
                // Unreachable server only. Replay the last verified grant if it
                // is still inside both its own expiry and the offline grace
                // window, so a paying member is not stranded behind the paywall
                // by a cold start with no connectivity.
                const cached = await readSubscriptionAccessFromCache(userId);
                if (cached && operationIsCurrent(userId)) {
                    useSubscriptionAccessStore
                        .getState()
                        .completeRequest(userId, revision, cached.access);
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
