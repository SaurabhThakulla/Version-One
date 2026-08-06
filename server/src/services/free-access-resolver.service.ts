import { and, eq, gt, isNull, lte, or } from "drizzle-orm";

import { db } from "../db/index.js";
import { freeAccessGrants } from "../db/schema.js";
import {
    getAccessOverrideEnvironment,
    selectHighestActiveFreeAccessGrant,
    type AccessOverrideEnvironment,
} from "./free-access.utils.js";

type FreeAccessReadDatabase = Pick<typeof db, "select">;
export type ResolveFreeAccessGrantOptions = {
    now?: Date;
    environment?: AccessOverrideEnvironment;
};

export const resolveActiveFreeAccessGrantWithDatabase = async (
    database: FreeAccessReadDatabase,
    userId: string,
    options: ResolveFreeAccessGrantOptions = {}
) => {
    const now = options.now ?? new Date();
    const environment =
        options.environment ?? getAccessOverrideEnvironment();
    const rows = await database
        .select({
            id: freeAccessGrants.id,
            tier: freeAccessGrants.tier,
            source: freeAccessGrants.source,
            active: freeAccessGrants.active,
            startsAt: freeAccessGrants.startsAt,
            expiresAt: freeAccessGrants.expiresAt,
        })
        .from(freeAccessGrants)
        .where(
            and(
                eq(freeAccessGrants.userId, userId),
                eq(freeAccessGrants.environment, environment),
                eq(freeAccessGrants.active, true),
                lte(freeAccessGrants.startsAt, now),
                or(
                    isNull(freeAccessGrants.expiresAt),
                    gt(freeAccessGrants.expiresAt, now)
                )
            )
        );
    const resolved = selectHighestActiveFreeAccessGrant(rows, now);
    return resolved
        ? {
              grantId: resolved.id,
              tier: resolved.tier,
              expiresAt: resolved.expiresAt,
              source: resolved.source,
          }
        : null;
};

export const resolveActiveFreeAccessGrant = (
    userId: string,
    options: ResolveFreeAccessGrantOptions = {}
) => resolveActiveFreeAccessGrantWithDatabase(db, userId, options);
