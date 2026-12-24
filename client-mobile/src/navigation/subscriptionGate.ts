import type { SubscriptionAccessPhase } from "../store/subscriptionAccessStore";

export type AppNavigationGate =
    | "guest"
    | "checking-access"
    | "paywall"
    | "authorized";

/**
 * Onboarding now runs before an account exists, so it lives entirely inside the
 * guest stack. Once a user is authenticated there is nothing between them and
 * the access check: signing up leads straight to the paywall.
 */
export function resolveAppNavigationGate(input: {
    authenticated: boolean;
    accessPhase: SubscriptionAccessPhase;
    serverAuthorized: boolean;
}): AppNavigationGate {
    if (!input.authenticated) return "guest";
    if (input.accessPhase === "idle" || input.accessPhase === "checking") {
        return "checking-access";
    }
    return input.accessPhase === "ready" && input.serverAuthorized
        ? "authorized"
        : "paywall";
}

/**
 * A new user sees the plans once, on Home, after their first log: the value
 * before the price. "drop" clears the offer without showing it.
 */
export function resolveFirstLogOffer(input: {
    pending: boolean;
    onHome: boolean;
    hasLogged: boolean;
    accessKnown: boolean;
    isPremium: boolean;
}): "wait" | "show" | "drop" {
    if (!input.pending || !input.accessKnown) return "wait";
    if (input.isPremium) return "drop";
    return input.onHome && input.hasLogged ? "show" : "wait";
}
