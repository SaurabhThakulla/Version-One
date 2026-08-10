export const getTodayKey = () => new Date().toISOString().slice(0, 10);

/**
 * The day an Aura period belongs to, always 00:00 UTC.
 *
 * Deliberately ignores the client's timezone header. Aura periods and
 * leaderboards have to close on the same boundary -- leaderboards already
 * reset at 00:00 UTC (see getLeaderboardWindow) -- and a per-user boundary let
 * someone move their device clock's zone to reopen a period that had closed,
 * or earn on a day the leaderboard had already ruled off.
 */
export const getAuraDateKey = (now: Date = new Date()) =>
    now.toISOString().slice(0, 10);

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// Accepts a client-supplied local calendar date (YYYY-MM-DD), validated to be a
// real date, so day-scoped reads/resets land on the user's own midnight. Falls
// back to UTC today when the value is missing or malformed (older clients,
// tampering, non-string query values).
export const resolveDateKey = (rawDate: unknown): string => {
    if (typeof rawDate === "string" && ISO_DATE_PATTERN.test(rawDate)) {
        const parsed = new Date(`${rawDate}T00:00:00Z`);
        if (
            !Number.isNaN(parsed.getTime()) &&
            parsed.toISOString().slice(0, 10) === rawDate
        ) {
            return rawDate;
        }
    }

    return getTodayKey();
};
