export const getTodayKey = () => new Date().toISOString().slice(0, 10);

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
