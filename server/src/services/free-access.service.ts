import { randomUUID } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";

import { db } from "../db/index.js";
import {
    freeAccessCodeRedemptions,
    freeAccessCodes,
    freeAccessGrants,
    users,
} from "../db/schema.js";
import { syncUserMembershipRoleWithDatabase } from "./membership.service.js";
import {
    AccessOverrideConfigurationError,
    evaluateAccessCode,
    formatAccessCode,
    generateAccessCode,
    getAccessCodePrefix,
    getAccessOverrideEnvironment,
    getAccessOverrideHashSecret,
    hashNormalizedAccessCode,
    isFreeAccessGrantActive,
    normalizeAccessCode,
    type FreeAccessTier,
} from "./free-access.utils.js";

export type FreeAccessServiceErrorCode =
    | "INVALID_CODE"
    | "CODE_UNAVAILABLE"
    | "ALREADY_REDEEMED"
    | "CODE_CONFLICT"
    | "NOT_FOUND"
    | "INVALID_STATE";

export class FreeAccessServiceError extends Error {
    constructor(
        public readonly code: FreeAccessServiceErrorCode,
        message: string
    ) {
        super(message);
        this.name = "FreeAccessServiceError";
    }
}

const isUniqueViolation = (error: unknown) =>
    (error as { code?: unknown })?.code === "23505";

const normalizeForOperation = (rawCode: string) => {
    try {
        return normalizeAccessCode(rawCode);
    } catch {
        throw new FreeAccessServiceError(
            "INVALID_CODE",
            "Access code is invalid or unavailable"
        );
    }
};

const publicCodeSelection = {
    id: freeAccessCodes.id,
    codePrefix: freeAccessCodes.codePrefix,
    tier: freeAccessCodes.tier,
    environment: freeAccessCodes.environment,
    expiresAt: freeAccessCodes.expiresAt,
    maxUses: freeAccessCodes.maxUses,
    usedCount: freeAccessCodes.usedCount,
    active: freeAccessCodes.active,
    createdByUserId: freeAccessCodes.createdByUserId,
    disabledAt: freeAccessCodes.disabledAt,
    disabledByUserId: freeAccessCodes.disabledByUserId,
    createdAt: freeAccessCodes.createdAt,
    updatedAt: freeAccessCodes.updatedAt,
};

export type CreateFreeAccessCodeInput = {
    code?: string;
    tier: FreeAccessTier;
    expiresAt: Date | null;
    maxUses: number | null;
};

export const createFreeAccessCode = async (
    input: CreateFreeAccessCodeInput,
    adminUserId: string,
    now = new Date()
) => {
    if (input.expiresAt && input.expiresAt.getTime() <= now.getTime()) {
        throw new FreeAccessServiceError(
            "INVALID_STATE",
            "expiresAt must be in the future"
        );
    }
    if (
        input.maxUses !== null &&
        (!Number.isInteger(input.maxUses) || input.maxUses < 1)
    ) {
        throw new FreeAccessServiceError(
            "INVALID_STATE",
            "maxUses must be null or a positive integer"
        );
    }
    const rawCode = input.code ?? generateAccessCode();
    const normalized = normalizeForOperation(rawCode);
    const environment = getAccessOverrideEnvironment();
    const codeHash = hashNormalizedAccessCode(
        normalized,
        environment,
        getAccessOverrideHashSecret()
    );
    try {
        const [created] = await db
            .insert(freeAccessCodes)
            .values({
                codeHash,
                codePrefix: getAccessCodePrefix(normalized),
                tier: input.tier,
                environment,
                expiresAt: input.expiresAt,
                maxUses: input.maxUses,
                usedCount: 0,
                active: true,
                createdByUserId: adminUserId,
                createdAt: now,
                updatedAt: now,
            })
            .returning(publicCodeSelection);
        if (!created) throw new Error("Access code insert returned no row");
        return { ...created, code: formatAccessCode(normalized) };
    } catch (error) {
        if (isUniqueViolation(error)) {
            throw new FreeAccessServiceError(
                "CODE_CONFLICT",
                "An access code with this value already exists"
            );
        }
        throw error;
    }
};

export const listFreeAccessCodes = async (limit = 100, offset = 0) => {
    const environment = getAccessOverrideEnvironment();
    return db
        .select(publicCodeSelection)
        .from(freeAccessCodes)
        .where(eq(freeAccessCodes.environment, environment))
        .orderBy(desc(freeAccessCodes.createdAt))
        .limit(limit)
        .offset(offset);
};

export const setFreeAccessCodeActive = async (
    codeId: string,
    active: boolean,
    adminUserId: string,
    now = new Date()
) =>
    db.transaction(async (tx) => {
        const [locked] = await tx
            .select(publicCodeSelection)
            .from(freeAccessCodes)
            .where(
                and(
                    eq(freeAccessCodes.id, codeId),
                    eq(
                        freeAccessCodes.environment,
                        getAccessOverrideEnvironment()
                    )
                )
            )
            .for("update")
            .limit(1);
        if (!locked) {
            throw new FreeAccessServiceError(
                "NOT_FOUND",
                "Access code not found"
            );
        }
        if (
            active &&
            evaluateAccessCode({ ...locked, active: true }, now) !==
                "available"
        ) {
            throw new FreeAccessServiceError(
                "CODE_UNAVAILABLE",
                "An expired or exhausted code cannot be enabled"
            );
        }
        const [updated] = await tx
            .update(freeAccessCodes)
            .set(
                active
                    ? {
                          active: true,
                          disabledAt: null,
                          disabledByUserId: null,
                          updatedAt: now,
                      }
                    : {
                          active: false,
                          disabledAt: now,
                          disabledByUserId: adminUserId,
                          updatedAt: now,
                      }
            )
            .where(eq(freeAccessCodes.id, codeId))
            .returning(publicCodeSelection);
        if (!updated) {
            throw new FreeAccessServiceError(
                "NOT_FOUND",
                "Access code not found"
            );
        }
        return updated;
    });

export const redeemFreeAccessCode = async (
    userId: string,
    rawCode: string,
    now = new Date()
) => {
    const normalized = normalizeForOperation(rawCode);
    const environment = getAccessOverrideEnvironment();
    const codeHash = hashNormalizedAccessCode(
        normalized,
        environment,
        getAccessOverrideHashSecret()
    );
    return db.transaction(async (tx) => {
        const [code] = await tx
            .select({
                id: freeAccessCodes.id,
                tier: freeAccessCodes.tier,
                expiresAt: freeAccessCodes.expiresAt,
                maxUses: freeAccessCodes.maxUses,
                usedCount: freeAccessCodes.usedCount,
                active: freeAccessCodes.active,
            })
            .from(freeAccessCodes)
            .where(
                and(
                    eq(freeAccessCodes.environment, environment),
                    eq(freeAccessCodes.codeHash, codeHash)
                )
            )
            .for("update")
            .limit(1);
        if (!code || evaluateAccessCode(code, now) !== "available") {
            throw new FreeAccessServiceError(
                "CODE_UNAVAILABLE",
                "Access code is invalid or unavailable"
            );
        }
        const [existing] = await tx
            .select({ id: freeAccessCodeRedemptions.id })
            .from(freeAccessCodeRedemptions)
            .where(
                and(
                    eq(freeAccessCodeRedemptions.codeId, code.id),
                    eq(freeAccessCodeRedemptions.userId, userId)
                )
            )
            .limit(1);
        if (existing) {
            throw new FreeAccessServiceError(
                "ALREADY_REDEEMED",
                "This account has already redeemed this code"
            );
        }

        const redemptionId = randomUUID();
        const inserted = await tx
            .insert(freeAccessCodeRedemptions)
            .values({
                id: redemptionId,
                codeId: code.id,
                userId,
                environment,
                redeemedAt: now,
            })
            .onConflictDoNothing({
                target: [
                    freeAccessCodeRedemptions.codeId,
                    freeAccessCodeRedemptions.userId,
                ],
            })
            .returning({ id: freeAccessCodeRedemptions.id });
        if (!inserted[0]) {
            throw new FreeAccessServiceError(
                "ALREADY_REDEEMED",
                "This account has already redeemed this code"
            );
        }

        const [counted] = await tx
            .update(freeAccessCodes)
            .set({
                usedCount: sql`${freeAccessCodes.usedCount} + 1`,
                updatedAt: now,
            })
            .where(eq(freeAccessCodes.id, code.id))
            .returning({ usedCount: freeAccessCodes.usedCount });
        if (!counted) {
            throw new Error("Failed to count access-code redemption");
        }

        const [grant] = await tx
            .insert(freeAccessGrants)
            .values({
                id: randomUUID(),
                userId,
                tier: code.tier,
                environment,
                source: "access_code",
                sourceCodeId: code.id,
                sourceRedemptionId: redemptionId,
                startsAt: now,
                expiresAt: code.expiresAt,
                active: true,
                createdAt: now,
                updatedAt: now,
            })
            .returning({
                id: freeAccessGrants.id,
                userId: freeAccessGrants.userId,
                tier: freeAccessGrants.tier,
                source: freeAccessGrants.source,
                startsAt: freeAccessGrants.startsAt,
                expiresAt: freeAccessGrants.expiresAt,
                active: freeAccessGrants.active,
            });
        if (!grant) {
            throw new Error("Access grant insert returned no row");
        }
        await syncUserMembershipRoleWithDatabase(tx, userId);
        return { grant, redemptionId };
    });
};

export const listFreeAccessGrants = async (
    limit = 100,
    offset = 0,
    now = new Date()
) => {
    const environment = getAccessOverrideEnvironment();
    const rows = await db
        .select({
            id: freeAccessGrants.id,
            grantUserId: freeAccessGrants.userId,
            tier: freeAccessGrants.tier,
            source: freeAccessGrants.source,
            startsAt: freeAccessGrants.startsAt,
            expiresAt: freeAccessGrants.expiresAt,
            storedActive: freeAccessGrants.active,
            revokedAt: freeAccessGrants.revokedAt,
            revokedByUserId: freeAccessGrants.revokedByUserId,
            revocationReason: freeAccessGrants.revocationReason,
            createdAt: freeAccessGrants.createdAt,
            sourceCodeId: freeAccessGrants.sourceCodeId,
            codePrefix: freeAccessCodes.codePrefix,
            userId: users.id,
            username: users.username,
            email: users.email,
        })
        .from(freeAccessGrants)
        .innerJoin(users, eq(users.id, freeAccessGrants.userId))
        .leftJoin(
            freeAccessCodes,
            eq(freeAccessCodes.id, freeAccessGrants.sourceCodeId)
        )
        .where(eq(freeAccessGrants.environment, environment))
        .orderBy(desc(freeAccessGrants.createdAt))
        .limit(limit)
        .offset(offset);
    return rows.map((row) => ({
        id: row.id,
        userId: row.grantUserId,
        tier: row.tier,
        source: row.source,
        sourceCodeId: row.sourceCodeId,
        codePrefix: row.codePrefix,
        startsAt: row.startsAt,
        expiresAt: row.expiresAt,
        active: isFreeAccessGrantActive(
            {
                id: row.id,
                tier: row.tier,
                source: row.source,
                active: row.storedActive,
                startsAt: row.startsAt,
                expiresAt: row.expiresAt,
            },
            now
        ),
        revokedAt: row.revokedAt,
        revokedByUserId: row.revokedByUserId,
        revocationReason: row.revocationReason,
        createdAt: row.createdAt,
        user: {
            id: row.userId,
            username: row.username,
            email: row.email,
        },
    }));
};

export type GrantFreeAccessOverrideInput = {
    userId: string;
    tier: FreeAccessTier;
    expiresAt: Date | null;
};

/**
 * Grants access directly, with no code involved -- the manual "give this person
 * premium" path.
 *
 * It writes a grant row rather than users.role because role is a *derived*
 * column: syncUserMembershipRole recomputes it from the verified access sources
 * on every profile fetch, which getOwnProfilePayload runs on every login. A
 * hand-set role therefore survives exactly until the user next opens the app,
 * and then silently reverts to freemium. A grant is one of the sources that
 * recomputation reads, so it holds.
 *
 * Any existing manual grant for the user is replaced rather than stacked:
 * grants resolve to the highest active tier, so leaving the old one in place
 * would make a later downgrade do nothing. Access codes the user redeemed
 * themselves are left alone.
 */
export const grantFreeAccessOverride = async (
    input: GrantFreeAccessOverrideInput,
    adminUserId: string,
    now = new Date()
) => {
    if (input.expiresAt && input.expiresAt.getTime() <= now.getTime()) {
        throw new FreeAccessServiceError(
            "INVALID_STATE",
            "expiresAt must be in the future"
        );
    }

    const environment = getAccessOverrideEnvironment();

    return db.transaction(async (tx) => {
        const [user] = await tx
            .select({ id: users.id })
            .from(users)
            .where(eq(users.id, input.userId))
            .for("update")
            .limit(1);
        if (!user) {
            throw new FreeAccessServiceError("NOT_FOUND", "User not found");
        }

        await tx
            .update(freeAccessGrants)
            .set({
                active: false,
                revokedAt: now,
                revokedByUserId: adminUserId,
                revocationReason: "admin_replaced",
                updatedAt: now,
            })
            .where(
                and(
                    eq(freeAccessGrants.userId, input.userId),
                    eq(freeAccessGrants.environment, environment),
                    eq(freeAccessGrants.source, "admin_override"),
                    eq(freeAccessGrants.active, true)
                )
            );

        const [grant] = await tx
            .insert(freeAccessGrants)
            .values({
                id: randomUUID(),
                userId: input.userId,
                tier: input.tier,
                environment,
                source: "admin_override",
                // Null on both is required by free_access_grants_source_valid:
                // an admin override is precisely a grant with no code behind it.
                sourceCodeId: null,
                sourceRedemptionId: null,
                grantedByUserId: adminUserId,
                startsAt: now,
                expiresAt: input.expiresAt,
                active: true,
                createdAt: now,
                updatedAt: now,
            })
            .returning({
                id: freeAccessGrants.id,
                userId: freeAccessGrants.userId,
                tier: freeAccessGrants.tier,
                source: freeAccessGrants.source,
                startsAt: freeAccessGrants.startsAt,
                expiresAt: freeAccessGrants.expiresAt,
                active: freeAccessGrants.active,
            });
        if (!grant) {
            throw new Error("Access grant insert returned no row");
        }

        const role = await syncUserMembershipRoleWithDatabase(
            tx,
            input.userId
        );
        return { grant, role };
    });
};

/**
 * Withdraws every manual grant a user holds, the inverse of
 * grantFreeAccessOverride.
 *
 * Access codes the user redeemed are deliberately untouched: those are theirs,
 * not something an admin handed out, and the resulting role is returned so the
 * caller can see whether the user actually ended up demoted.
 */
export const revokeFreeAccessOverrides = async (
    userId: string,
    adminUserId: string,
    now = new Date()
) => {
    const environment = getAccessOverrideEnvironment();

    return db.transaction(async (tx) => {
        const [user] = await tx
            .select({ id: users.id })
            .from(users)
            .where(eq(users.id, userId))
            .for("update")
            .limit(1);
        if (!user) {
            throw new FreeAccessServiceError("NOT_FOUND", "User not found");
        }

        const revoked = await tx
            .update(freeAccessGrants)
            .set({
                active: false,
                revokedAt: now,
                revokedByUserId: adminUserId,
                revocationReason: "admin_disabled",
                updatedAt: now,
            })
            .where(
                and(
                    eq(freeAccessGrants.userId, userId),
                    eq(freeAccessGrants.environment, environment),
                    eq(freeAccessGrants.source, "admin_override"),
                    eq(freeAccessGrants.active, true)
                )
            )
            .returning({ id: freeAccessGrants.id });

        const role = await syncUserMembershipRoleWithDatabase(tx, userId);
        return { revokedCount: revoked.length, role };
    });
};

export const revokeFreeAccessGrant = async (
    grantId: string,
    adminUserId: string,
    now = new Date()
) =>
    db.transaction(async (tx) => {
        const environment = getAccessOverrideEnvironment();
        const [locked] = await tx
            .select({
                id: freeAccessGrants.id,
                userId: freeAccessGrants.userId,
                active: freeAccessGrants.active,
                revokedAt: freeAccessGrants.revokedAt,
                revokedByUserId: freeAccessGrants.revokedByUserId,
            })
            .from(freeAccessGrants)
            .where(
                and(
                    eq(freeAccessGrants.id, grantId),
                    eq(freeAccessGrants.environment, environment)
                )
            )
            .for("update")
            .limit(1);
        if (!locked) {
            throw new FreeAccessServiceError(
                "NOT_FOUND",
                "Access grant not found"
            );
        }
        if (locked.active) {
            await tx
                .update(freeAccessGrants)
                .set({
                    active: false,
                    revokedAt: now,
                    revokedByUserId: adminUserId,
                    revocationReason: "admin_disabled",
                    updatedAt: now,
                })
                .where(eq(freeAccessGrants.id, grantId));
        }
        await syncUserMembershipRoleWithDatabase(tx, locked.userId);
        return {
            id: locked.id,
            active: false,
            revokedAt: locked.active ? now : locked.revokedAt,
            revokedByUserId: locked.active
                ? adminUserId
                : locked.revokedByUserId,
        };
    });

export { AccessOverrideConfigurationError };
