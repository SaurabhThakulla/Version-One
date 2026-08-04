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
