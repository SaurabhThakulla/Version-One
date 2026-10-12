/**
 * How many saved routines a user can keep.
 *
 * An empty workout's scratch split is not a routine and never counts. The
 * server enforces the same numbers (server/src/controllers/workout/
 * routine-limits.ts) -- keep the two in step, or a routine the app allowed is
 * refused when it syncs.
 */
export const FREE_ROUTINE_LIMIT = 5;
export const PREMIUM_ROUTINE_LIMIT = 20;

export const getRoutineLimit = (isPremium: boolean) =>
    isPremium ? PREMIUM_ROUTINE_LIMIT : FREE_ROUTINE_LIMIT;

export const getRoutineLimitMessage = (isPremium: boolean) =>
    isPremium
        ? `You can keep up to ${PREMIUM_ROUTINE_LIMIT} routines. Delete one to make room for a new one.`
        : `Free accounts can keep up to ${FREE_ROUTINE_LIMIT} routines. Delete one, or go Premium for up to ${PREMIUM_ROUTINE_LIMIT}.`;

export class RoutineLimitError extends Error {}
