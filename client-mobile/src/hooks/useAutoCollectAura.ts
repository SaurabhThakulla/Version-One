import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import type { Challenge } from "../api/challenges";
import {
    AURA_AUTO_COLLECT_DELAY_MS,
    getDueChallengeIds,
    getNextCheckDelayMs,
    trackClaimableSince,
} from "./auraAutoCollect";
import { useClaimChallengeMutation } from "./queries/useChallengesQuery";

const NO_CHALLENGES: Challenge[] = [];

/**
 * Collects finished challenge rewards the user has left sitting.
 *
 * Lives in the shell rather than on Home so the countdown keeps running once
 * they wander off to another tab — which is exactly when a reward gets
 * forgotten. Claims run one at a time because the endpoint takes a single
 * challenge, and a failure is left alone: the Collect button is still there,
 * and the next pass will try again.
 *
 * The clock is not persisted. A relaunch restarts the wait, which costs the
 * user nothing — the reward is still theirs, and it means a fresh install never
 * silently collects something the moment it opens.
 */
export function useAutoCollectAura(
    challenges: Challenge[] | undefined,
    enabled: boolean,
    date?: string
) {
    const claimChallengeMutation = useClaimChallengeMutation(date);
    const claimableSince = useRef(new Map<string, number>());
    const collectingIds = useRef(new Set<string>());
    // Re-runs the effect on a timer without polling: the effect sets this to the
    // moment it next needs to look, and nothing else changes in between.
    const [checkedAt, setCheckedAt] = useState(() => Date.now());

    const list = challenges ?? NO_CHALLENGES;
    // Identity churns on every render for a list built inline, so the effect
    // keys off what it actually cares about instead.
    const signature = list
        .map((challenge) => `${challenge.id}:${Number(challenge.claimable)}:${Number(challenge.claimed)}`)
        .join("|");

    const listRef = useRef(list);
    listRef.current = list;

    const claimRef = useRef(claimChallengeMutation);
    claimRef.current = claimChallengeMutation;

    useEffect(() => {
        if (!enabled) {
            claimableSince.current = new Map();
            collectingIds.current = new Set();
            return;
        }

        const now = Date.now();
        const current = listRef.current;
        claimableSince.current = trackClaimableSince(
            current,
            claimableSince.current,
            now
        );

        // A challenge that stopped waiting — collected by hand, or rolled over —
        // must not stay flagged, or a later one reusing the id is skipped.
        collectingIds.current.forEach((id) => {
            if (!claimableSince.current.has(id)) {
                collectingIds.current.delete(id);
            }
        });

        const due = getDueChallengeIds(current, claimableSince.current, now)
            .filter((id) => !collectingIds.current.has(id));

        // Timers are throttled in the background, so a wait that expired while
        // the app was away lands here on the next foreground pass instead.
        if (due.length && AppState.currentState === "active") {
            due.forEach((id) => collectingIds.current.add(id));

            void (async () => {
                for (const id of due) {
                    try {
                        await claimRef.current.mutateAsync(id);
                    } catch {
                        // Leave it for the user to collect: the button is still
                        // there, and dropping the flag lets the next pass retry.
                        collectingIds.current.delete(id);
                    }
                }
            })();

            return;
        }

        const nextDelay = getNextCheckDelayMs(current, claimableSince.current, now);
        if (nextDelay === null) {
            return;
        }

        const timer = setTimeout(
            () => setCheckedAt(Date.now()),
            // A due-but-backgrounded reward has a wait of zero, which would spin
            // the effect; hold it until there is a reason to look again.
            Math.max(nextDelay, 1000)
        );

        return () => clearTimeout(timer);
    }, [enabled, signature, checkedAt]);

    // Coming back to the app is the other moment a wait can have expired.
    useEffect(() => {
        if (!enabled) {
            return;
        }

        const subscription = AppState.addEventListener("change", (state) => {
            if (state === "active") {
                setCheckedAt(Date.now());
            }
        });

        return () => subscription.remove();
    }, [enabled]);
}

export { AURA_AUTO_COLLECT_DELAY_MS };
