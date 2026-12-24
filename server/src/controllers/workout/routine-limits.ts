/**
 * How many saved routines a user can keep: 5 free, 20 on Premium, no cap for
 * admins. An empty workout's scratch split is not a routine and never counts.
 *
 * The app enforces the same numbers before it ever creates a routine
 * (client-mobile/src/constants/routineLimits.ts), so this is the backstop for a
 * client that did not. Keep the two in step: a create refused here is
 * discarded by the app's sync queue, which loses that routine.
 */
export const FREE_ROUTINE_LIMIT = 5;
export const PREMIUM_ROUTINE_LIMIT = 20;

export const getRoutineLimitForRole = (role: string | undefined): number | null => {
    if (role === "admin") return null;
    return role === "premium" ? PREMIUM_ROUTINE_LIMIT : FREE_ROUTINE_LIMIT;
};

export class RoutineLimitReachedError extends Error {
    constructor(readonly limit: number) {
        super("Routine limit reached");
    }
}
