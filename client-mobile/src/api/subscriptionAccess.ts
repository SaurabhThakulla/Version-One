import api, { type ApiRequestOptions } from "./axios";

export type MembershipTier = "none" | "starter" | "premium";
export type SubscriptionAccessSource =
    | "admin"
    | "access_code"
    | "revenuecat"
    // Granted to everyone by the server while the paywall is switched off.
    | "free_mode"
    // A pre-RevenueCat Paddle or coin membership, honoured until it expires.
    | "legacy"
    | "none";

export type SubscriptionAccess = {
    authorized: boolean;
    tier: MembershipTier;
    source: SubscriptionAccessSource;
    status: string;
    expiresAt: string | null;
    store: string | null;
    productId: string | null;
};

type SubscriptionAccessEnvelope = {
    success: boolean;
    access: SubscriptionAccess;
};

const membershipTiers = new Set(["none", "starter", "premium"]);
const accessSources = new Set([
    "admin",
    "access_code",
    "revenuecat",
    "free_mode",
    "legacy",
    "none",
]);

/**
 * True while the server is handing out access for free. Purchase and upgrade
 * surfaces hide themselves on this, so the switch lives in one place on the
 * server and the app follows without a second flag to keep in sync.
 */
export const isFreeModeAccess = (
    access: Pick<SubscriptionAccess, "source"> | null | undefined
) => access?.source === "free_mode";

const nullableString = (value: unknown) =>
    typeof value === "string" && value.trim() ? value : null;

export function parseSubscriptionAccessEnvelope(
    value: unknown
): { success: true; access: SubscriptionAccess } {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw new Error("Invalid subscription access response.");
    }

    const envelope = value as Record<string, unknown>;
    const rawAccess = envelope.access;
    if (
        envelope.success !== true ||
        !rawAccess ||
        typeof rawAccess !== "object" ||
        Array.isArray(rawAccess)
    ) {
        throw new Error("Subscription access could not be verified.");
    }

    const access = rawAccess as Record<string, unknown>;
    if (
        typeof access.tier !== "string" ||
        !membershipTiers.has(access.tier) ||
        typeof access.source !== "string" ||
        !accessSources.has(access.source) ||
        typeof access.status !== "string" ||
        !access.status.trim()
    ) {
        throw new Error("Subscription access response is incomplete.");
    }

    const authorized = access.authorized === true;
    if (
        (authorized && access.tier === "none") ||
        (!authorized && access.tier !== "none") ||
        (authorized && access.source === "none")
    ) {
        throw new Error("Subscription access response is inconsistent.");
    }

    return {
        success: true,
        access: {
            authorized,
            tier: access.tier as MembershipTier,
            source: access.source as SubscriptionAccessSource,
            status: access.status.trim(),
            expiresAt: nullableString(access.expiresAt),
            store: nullableString(access.store),
            productId: nullableString(access.productId),
        },
    };
}

/**
 * The navigation gate blocks the entire app on this call, so it fails fast
 * instead of riding the default 30s timeout with cold-start retries stacked on
 * top -- together those could hold a user on "Checking membership" for over a
 * minute on a connected-but-dead network. Failing is cheap here: the caller
 * falls back to the last verified grant, and SubscriptionAccessBridge re-checks
 * every five minutes and on every foreground.
 */
const gateRequestConfig: ApiRequestOptions = {
    timeout: 15_000,
    _skipColdStartRetry: true,
};

export async function getSubscriptionAccess() {
    const { data } = await api.get<SubscriptionAccessEnvelope>(
        "/subscription/access",
        gateRequestConfig
    );
    return parseSubscriptionAccessEnvelope(data).access;
}

export async function refreshSubscriptionAccess() {
    const { data } = await api.post<SubscriptionAccessEnvelope>(
        "/subscription/refresh"
    );
    return parseSubscriptionAccessEnvelope(data).access;
}

export async function redeemSubscriptionAccessCode(code: string) {
    const normalized = code.trim();
    if (!normalized) {
        throw new Error("Enter an access code.");
    }

    const { data } = await api.post<
        SubscriptionAccessEnvelope & { redeemed: boolean }
    >("/subscription/access-codes/redeem", { code: normalized });
    const parsed = parseSubscriptionAccessEnvelope(data);
    if (data.redeemed !== true) {
        throw new Error("The access code was not redeemed.");
    }
    return parsed.access;
}

export type PaidMembershipTier = Exclude<MembershipTier, "none">;

export type AdminAccessCode = {
    id: string;
    code?: string;
    codePrefix: string;
    tier: PaidMembershipTier;
    expiresAt: string | null;
    maxUses: number | null;
    usedCount: number;
    active: boolean;
    createdAt: string;
};

export type AdminAccessGrant = {
    id: string;
    codeId: string;
    userId: string;
    tier: PaidMembershipTier;
    expiresAt: string | null;
    active: boolean;
    redeemedAt: string;
    revokedAt: string | null;
    user?: { id: string; email: string; username: string };
};

export type CreateAdminAccessCodeInput = {
    code?: string;
    tier: PaidMembershipTier;
    expiresAt: string | null;
    maxUses: number | null;
};

export async function listAdminAccessCodes() {
    const { data } = await api.get<{
        success: boolean;
        codes: AdminAccessCode[];
    }>("/admin/access-codes");
    if (!data.success || !Array.isArray(data.codes)) {
        throw new Error("Access codes could not be loaded.");
    }
    return data.codes;
}

export async function createAdminAccessCode(
    input: CreateAdminAccessCodeInput
) {
    const { data } = await api.post<{
        success: boolean;
        code: AdminAccessCode;
    }>("/admin/access-codes", input);
    if (!data.success || !data.code?.id) {
        throw new Error("The access code could not be created.");
    }
    return data.code;
}

export async function setAdminAccessCodeActive(
    id: string,
    active: boolean
) {
    await api.patch(`/admin/access-codes/${encodeURIComponent(id)}`, {
        active,
    });
}

export async function listAdminAccessGrants() {
    const { data } = await api.get<{
        success: boolean;
        grants: AdminAccessGrant[];
    }>("/admin/access-grants");
    if (!data.success || !Array.isArray(data.grants)) {
        throw new Error("Access grants could not be loaded.");
    }
    return data.grants;
}

export async function revokeAdminAccessGrant(id: string) {
    await api.patch(`/admin/access-grants/${encodeURIComponent(id)}`, {
        active: false,
    });
}
