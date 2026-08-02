import type { SubscriptionAccessPhase } from "../store/subscriptionAccessStore";

export type AppNavigationGate =
    | "guest"
    | "onboarding"
    | "checking-access"
    | "paywall"
    | "authorized";

export function resolveAppNavigationGate(input: {
    authenticated: boolean;
    pendingOnboarding: boolean;
    accessPhase: SubscriptionAccessPhase;
    serverAuthorized: boolean;
}): AppNavigationGate {
    if (!input.authenticated) return "guest";
    if (input.pendingOnboarding) return "onboarding";
    if (input.accessPhase === "idle" || input.accessPhase === "checking") {
        return "checking-access";
    }
    return input.accessPhase === "ready" && input.serverAuthorized
        ? "authorized"
        : "paywall";
}
