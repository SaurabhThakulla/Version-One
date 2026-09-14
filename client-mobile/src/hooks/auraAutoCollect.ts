/**
 * Timing rules for collecting finished challenge rewards on the user's behalf.
 *
 * A finished challenge sits there until someone taps "Collect", which is easy to
 * walk away from — the aura is already earned, the tap is pure ceremony. After a
 * grace period we take it for them.
 *
 * The grace period exists so the tap still belongs to the user when they are
 * looking at it: collecting the instant a challenge completes would steal the
 * moment the reward is meant to be. Three minutes is long enough to notice and
 * tap, short enough that nobody loses a reward by closing the app.
 *
 * Kept import-free and separate from the hook, like the other directly-tested
 * modules here: the edge cases that matter (a challenge that stops being
 * claimable, a period rollover reusing an id, time spent backgrounded) are all
 * arithmetic over a clock, and much cheaper to catch here than on a device.
 */

export const AURA_AUTO_COLLECT_DELAY_MS = 3 * 60 * 1000;

export type AutoCollectChallenge = {
    id: string;
    claimable: boolean;
    claimed: boolean;
};

/** Anything finished and still unclaimed — the reward is earned, only the tap
 *  is missing. `claimed` is checked too: the server keeps `claimable` true on
 *  some already-claimed rows, and claiming twice is an error, not a no-op. */
const isUncollected = (challenge: AutoCollectChallenge) =>
    challenge.claimable && !challenge.claimed;

/**
 * The "claimable since" clock, advanced to `now`.
 *
 * Starts a countdown for anything newly uncollected and forgets challenges that
 * are no longer waiting, so a reward collected by hand — or a challenge that
 * rolls into a new period under the same id — starts from scratch rather than
 * inheriting a countdown that has already expired.
 */
export function trackClaimableSince(
    challenges: readonly AutoCollectChallenge[],
    claimableSince: ReadonlyMap<string, number>,
    now: number
): Map<string, number> {
    const next = new Map<string, number>();

    challenges.forEach((challenge) => {
        if (!isUncollected(challenge)) {
            return;
        }

        next.set(challenge.id, claimableSince.get(challenge.id) ?? now);
    });

    return next;
}

/**
 * The challenges whose grace period has run out.
 *
 * Compared against wall-clock time rather than counted down, so a period spent
 * backgrounded — where timers are throttled or stopped outright — still counts
 * towards the wait once the app comes back.
 */
export function getDueChallengeIds(
    challenges: readonly AutoCollectChallenge[],
    claimableSince: ReadonlyMap<string, number>,
    now: number,
    delayMs: number = AURA_AUTO_COLLECT_DELAY_MS
): string[] {
    return challenges
        .filter((challenge) => {
            if (!isUncollected(challenge)) {
                return false;
            }

            const since = claimableSince.get(challenge.id);
            return since !== undefined && now - since >= delayMs;
        })
        .map((challenge) => challenge.id);
}

/**
 * When to look again, in milliseconds from `now`, or null if nothing is waiting.
 *
 * The caller sleeps exactly this long instead of polling: the only thing that
 * changes between two collections is the clock, and the next moment it matters
 * is knowable in advance.
 */
export function getNextCheckDelayMs(
    challenges: readonly AutoCollectChallenge[],
    claimableSince: ReadonlyMap<string, number>,
    now: number,
    delayMs: number = AURA_AUTO_COLLECT_DELAY_MS
): number | null {
    const waits = challenges
        .filter(isUncollected)
        .map((challenge) => claimableSince.get(challenge.id))
        .filter((since): since is number => since !== undefined)
        .map((since) => since + delayMs - now);

    if (!waits.length) {
        return null;
    }

    return Math.max(Math.min(...waits), 0);
}
