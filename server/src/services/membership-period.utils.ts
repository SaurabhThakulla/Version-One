/**
 * When a newly credited membership period ends.
 *
 * One-time and coin passes run for exactly `durationDays`. Auto-renewing Paddle
 * subscriptions cannot: Paddle bills on the same calendar date each cycle, so a
 * fixed 30 days ran out a day before the charge in every 31-day month (and 365
 * days before a leap-year renewal), dropping a paying subscriber to the paywall
 * until the renewal webhook landed. Recurring periods therefore follow the
 * calendar, and the first one carries a short grace so access always leads the
 * next charge -- including Paddle's processing delay and payment retries.
 *
 * The grace is added only when the period starts fresh. Renewals stack onto the
 * previous end, so the lead stays constant instead of growing every cycle.
 */
export const RENEWAL_GRACE_DAYS = 2;

export const computeMembershipPeriodEnd = (
    startsAt: Date,
    durationDays: number,
    options: { recurring: boolean; startsFresh: boolean }
): Date => {
    const endsAt = new Date(startsAt);

    if (!options.recurring) {
        endsAt.setUTCDate(endsAt.getUTCDate() + durationDays);
        return endsAt;
    }

    if (durationDays >= 360) {
        endsAt.setUTCFullYear(endsAt.getUTCFullYear() + 1);
    } else {
        endsAt.setUTCMonth(endsAt.getUTCMonth() + 1);
    }

    if (options.startsFresh) {
        endsAt.setUTCDate(endsAt.getUTCDate() + RENEWAL_GRACE_DAYS);
    }

    return endsAt;
};
