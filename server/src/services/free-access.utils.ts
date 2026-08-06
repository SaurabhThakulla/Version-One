import { createHmac, randomInt } from "node:crypto";

export type AccessOverrideEnvironment = "SANDBOX" | "PRODUCTION";
export type FreeAccessTier = "starter" | "premium";
export type FreeAccessGrantSource = "access_code" | "admin_override";

export class AccessOverrideConfigurationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "AccessOverrideConfigurationError";
    }
}

export const getAccessOverrideEnvironment = (
    env: NodeJS.ProcessEnv = process.env
): AccessOverrideEnvironment => {
    const configured = env.ACCESS_OVERRIDE_ENVIRONMENT?.trim().toUpperCase();
    const production = env.NODE_ENV === "production";
    if (!configured) {
        if (production) {
            throw new AccessOverrideConfigurationError(
                "ACCESS_OVERRIDE_ENVIRONMENT is required in production"
            );
        }
        return "SANDBOX";
    }
    if (configured !== "SANDBOX" && configured !== "PRODUCTION") {
        throw new AccessOverrideConfigurationError(
            "ACCESS_OVERRIDE_ENVIRONMENT must be SANDBOX or PRODUCTION"
        );
    }
    if ((configured === "PRODUCTION") !== production) {
        throw new AccessOverrideConfigurationError(
            "ACCESS_OVERRIDE_ENVIRONMENT must match NODE_ENV production isolation"
        );
    }
    return configured;
};

export const getAccessOverrideHashSecret = (
    env: NodeJS.ProcessEnv = process.env
) => {
    const secret = env.ACCESS_OVERRIDE_CODE_HASH_SECRET?.trim();
    if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
        throw new AccessOverrideConfigurationError(
            "ACCESS_OVERRIDE_CODE_HASH_SECRET must contain at least 32 bytes"
        );
    }
    return secret;
};

export const validateAccessOverrideConfigOnStartup = () => {
    const environment = getAccessOverrideEnvironment();
    getAccessOverrideHashSecret();
    return environment;
};

/**
 * Admin-authored codes are meant to be short and shareable ("LAUNCH2026"), so
 * the floor is 6 characters rather than the 20 a generated code carries.
 * Anything below 6 is guessable enough that the redemption rate limiter would
 * be the only thing standing between an attacker and a free tier.
 */
export const MIN_ACCESS_CODE_LENGTH = 6;
export const MAX_ACCESS_CODE_LENGTH = 64;

const accessCodePattern = new RegExp(
    `^[A-Z0-9]{${MIN_ACCESS_CODE_LENGTH},${MAX_ACCESS_CODE_LENGTH}}$`
);

export const normalizeAccessCode = (input: string) => {
    const normalized = input
        .normalize("NFKC")
        .trim()
        .toUpperCase()
        .replace(/[\s-]+/g, "");
    if (!accessCodePattern.test(normalized)) {
        throw new Error("Invalid access code format");
    }
    return normalized;
};

export const formatAccessCode = (normalized: string) =>
    normalized.match(/.{1,5}/g)?.join("-") ?? normalized;

/**
 * Cleartext hint stored alongside the HMAC so admins can identify a code in the
 * dashboard. It must never reveal enough to reconstruct the code: a short
 * custom code would otherwise be almost fully exposed by a fixed 9-character
 * slice, so never expose more than half of it.
 */
export const getAccessCodePrefix = (normalized: string) =>
    normalized.slice(0, Math.min(9, Math.floor(normalized.length / 2)));

const GENERATED_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const generateAccessCode = () => {
    for (;;) {
        let normalized = "AURAX";
        for (let index = 0; index < 20; index += 1) {
            normalized +=
                GENERATED_ALPHABET[randomInt(GENERATED_ALPHABET.length)];
        }
        if (/[A-Z]/.test(normalized) && /[0-9]/.test(normalized)) {
            return formatAccessCode(normalized);
        }
    }
};

export const hashNormalizedAccessCode = (
    normalized: string,
    environment: AccessOverrideEnvironment,
    secret: string
) =>
    createHmac("sha256", secret)
        .update(
            `aurax-access-override:v1:${environment}:${normalized}`,
            "utf8"
        )
        .digest("hex");

export type Redeemability =
    | "available"
    | "inactive"
    | "expired"
    | "exhausted";
export const evaluateAccessCode = (
    code: {
        active: boolean;
        expiresAt: Date | null;
        maxUses: number | null;
        usedCount: number;
    },
    now: Date
): Redeemability => {
    if (!code.active) return "inactive";
    if (code.expiresAt && code.expiresAt.getTime() <= now.getTime()) {
        return "expired";
    }
    if (code.maxUses !== null && code.usedCount >= code.maxUses) {
        return "exhausted";
    }
    return "available";
};

export type FreeAccessGrantCandidate = {
    id: string;
    tier: FreeAccessTier;
    source: FreeAccessGrantSource;
    active: boolean;
    startsAt: Date;
    expiresAt: Date | null;
};
export const isFreeAccessGrantActive = (
    grant: FreeAccessGrantCandidate,
    now: Date
) =>
    grant.active &&
    grant.startsAt.getTime() <= now.getTime() &&
    (!grant.expiresAt || grant.expiresAt.getTime() > now.getTime());

const tierPriority = { starter: 1, premium: 2 } as const;
const sourcePriority = { access_code: 1, admin_override: 2 } as const;
export const selectHighestActiveFreeAccessGrant = <
    T extends FreeAccessGrantCandidate,
>(grants: readonly T[], now: Date): T | null => {
    const active = grants.filter((grant) =>
        isFreeAccessGrantActive(grant, now)
    );
    active.sort((left, right) => {
        const tierDifference =
            tierPriority[right.tier] - tierPriority[left.tier];
        if (tierDifference) return tierDifference;
        const sourceDifference =
            sourcePriority[right.source] - sourcePriority[left.source];
        if (sourceDifference) return sourceDifference;
        if (left.expiresAt === null) {
            return right.expiresAt === null ? 0 : -1;
        }
        if (right.expiresAt === null) return 1;
        return right.expiresAt.getTime() - left.expiresAt.getTime();
    });
    return active[0] ?? null;
};
