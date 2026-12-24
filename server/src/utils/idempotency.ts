import { and, eq } from "drizzle-orm";

import { db } from "../db/index.js";
import { processedMutations } from "../db/mutations.schema.js";

type DbExecutor = typeof db;

/**
 * Reserves a client mutation id for the given user. Must be called inside the
 * same transaction as the write it guards so that a failed write rolls the
 * reservation back.
 *
 * Returns `true` when the mutation is new and should be applied, `false` when it
 * has already been processed (a replayed offline write) and must be skipped. A
 * missing id disables deduplication and always applies (legacy/online callers).
 */
export const claimMutation = async (
    executor: DbExecutor,
    userId: string,
    clientMutationId?: string | null
): Promise<boolean> => {
    if (!clientMutationId) {
        return true;
    }

    const inserted = await executor
        .insert(processedMutations)
        .values({ userId, clientMutationId })
        .onConflictDoNothing()
        .returning({ id: processedMutations.id });

    return inserted.length > 0;
};

/**
 * `claimMutation` for a create whose retry has to answer with the row the first
 * attempt made. The claim's own id becomes that row's id, so no second lookup
 * table is needed: insert the row under `id` when `isNew`, read it back otherwise.
 *
 * Without a `clientMutationId` there is no `id` and the database picks one.
 */
export const claimCreate = async (
    executor: DbExecutor,
    userId: string,
    clientMutationId?: string
): Promise<{ isNew: true; id?: string } | { isNew: false; id: string }> => {
    if (!clientMutationId) {
        return { isNew: true };
    }

    const [claimed] = await executor
        .insert(processedMutations)
        .values({ userId, clientMutationId })
        .onConflictDoNothing()
        .returning({ id: processedMutations.id });
    if (claimed) {
        return { isNew: true, id: claimed.id };
    }

    const [existing] = await executor
        .select({ id: processedMutations.id })
        .from(processedMutations)
        .where(and(
            eq(processedMutations.userId, userId),
            eq(processedMutations.clientMutationId, clientMutationId)
        ));
    return { isNew: false, id: existing!.id };
};

/** Safely extracts a non-empty `clientMutationId` from an untrusted request body. */
export const readClientMutationId = (body: unknown): string | undefined => {
    if (body && typeof body === "object" && "clientMutationId" in body) {
        const value = (body as { clientMutationId?: unknown }).clientMutationId;
        if (typeof value === "string" && value.trim().length > 0) {
            return value.trim();
        }
    }

    return undefined;
};
