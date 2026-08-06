declare namespace Express{
    interface Request{
        userId?: { id: string; role: "freemium" | "premium" | "admin" }
        subscriptionAccess?: {
            authorized: boolean;
            tier: "none" | "starter" | "premium";
            source:
                | "admin"
                | "access_code"
                | "revenuecat"
                | "free_mode"
                | "legacy"
                | "none";
            status: string;
            expiresAt: Date | null;
            store: string | null;
            productId: string | null;
        }
    }
}
