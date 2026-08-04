export const HARD_PAYWALL_PROTECTED_PREFIXES = [
    "/workouts",
    "/posts",
    "/profile",
    "/follows",
    "/safety",
    "/shop",
    "/food",
    "/foods",
    "/app",
    "/home",
    "/leaderboard",
    "/challenges",
    "/notifications",
    "/dashboard",
] as const;

export const isHardPaywallProtectedPath = (path: string) => {
    const pathname = path.split("?", 1)[0] || "/";
    return HARD_PAYWALL_PROTECTED_PREFIXES.some(
        (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    );
};

export const paidAccessSatisfiesRoute = (
    access: {
        authorized: boolean;
        tier: "none" | "starter" | "premium";
    } | null,
    requiredTier: "starter" | "premium" = "starter"
) =>
    Boolean(
        access?.authorized &&
        (
            access.tier === "premium" ||
            (requiredTier === "starter" && access.tier === "starter")
        )
    );
