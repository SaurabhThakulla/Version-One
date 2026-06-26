const padDatePart = (value: number) => String(value).padStart(2, "0");

/**
 * `YYYY-MM-DD` for the given date in the device's **local** timezone (never UTC),
 * so day-scoped data (diary, hydration, steps) rolls over at the user's own
 * midnight. Send this to day-scoped endpoints instead of letting the server fall
 * back to its UTC clock.
 */
export const getLocalDateKey = (date: Date = new Date()): string =>
    `${date.getFullYear()}-${padDatePart(date.getMonth() + 1)}-${padDatePart(date.getDate())}`;
