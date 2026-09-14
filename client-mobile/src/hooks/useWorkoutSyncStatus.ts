import { onlineManager } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import {
    getUnsyncedWorkoutCompletions,
    isPendingSessionId,
    isOfflineSyncRunning,
    subscribeOfflineSyncRunning,
} from "../db/offlineWorkout";
import { useAuthStore } from "../store/authStore";

/**
 * Whether a finished workout has actually reached the server.
 *
 * The rule this exists to keep is that the app never says "synced" on its own
 * authority. A workout is saved on the device the moment it is finished, and
 * that is worth telling the user -- but it is a different claim from the server
 * having stored it, and the two used to be indistinguishable on screen.
 *
 * The evidence is the session's own id. A completion that has not been uploaded
 * is displayed under a device-issued id; once the upload is accepted the server
 * returns the real session and it replaces the local one. So an id that is
 * still the device's is proof the upload has not landed, and that is the only
 * thing "synced" is allowed to rest on.
 */

export type WorkoutSyncState =
    /** On the device, waiting for a connection. */
    | "offline"
    /** Uploading right now. */
    | "syncing"
    /** The server has it. */
    | "synced"
    /** Online, but the upload has not gone through yet. */
    | "pending";

export type WorkoutSyncStatus = {
    state: WorkoutSyncState;
    /** How many attempts this item has already cost, for the failure copy. */
    attemptCount: number;
    lastError: string | null;
};

/** Re-checks while something is still waiting, so the label settles on its own. */
const POLL_MS = 3000;

export function useWorkoutSyncStatus(
    sessionId: string | null | undefined
): WorkoutSyncStatus {
    const userId = useAuthStore((state) => state.user?.id ?? null);
    const [isOnline, setIsOnline] = useState(() => onlineManager.isOnline());
    const [isSyncing, setIsSyncing] = useState(isOfflineSyncRunning);
    const [pending, setPending] = useState<{
        attemptCount: number;
        lastError: string | null;
    } | null>(null);

    useEffect(() => onlineManager.subscribe(setIsOnline), []);
    useEffect(() => subscribeOfflineSyncRunning(setIsSyncing), []);

    useEffect(() => {
        // A session id issued by the server is already proof of arrival, so
        // there is nothing to poll for.
        if (!userId || !sessionId || !isPendingSessionId(sessionId)) {
            setPending(null);
            return;
        }

        let active = true;

        const check = async () => {
            try {
                const rows = await getUnsyncedWorkoutCompletions(userId);
                const match = rows.find(
                    (row) => `offline_${row.clientMutationId}` === sessionId
                );

                if (active) {
                    setPending(
                        match
                            ? {
                                attemptCount: match.attemptCount ?? 0,
                                lastError: match.lastError ?? null,
                            }
                            : null
                    );
                }
            } catch {
                // A failed read says nothing about the upload; leave the last
                // known state standing rather than inventing a better one.
            }
        };

        void check();
        const timer = setInterval(check, POLL_MS);

        return () => {
            active = false;
            clearInterval(timer);
        };
    }, [sessionId, userId]);

    if (!sessionId || !isPendingSessionId(sessionId)) {
        return { state: "synced", attemptCount: 0, lastError: null };
    }

    // Still carrying a device id but no longer in the queue: the upload landed
    // and the history refetch has not caught up yet.
    if (!pending) {
        return { state: "synced", attemptCount: 0, lastError: null };
    }

    if (isSyncing) {
        return {
            state: "syncing",
            attemptCount: pending.attemptCount,
            lastError: pending.lastError,
        };
    }

    return {
        state: isOnline ? "pending" : "offline",
        attemptCount: pending.attemptCount,
        lastError: pending.lastError,
    };
}

/** The line shown to the user for each state. */
export function describeWorkoutSyncStatus(status: WorkoutSyncStatus) {
    switch (status.state) {
        case "synced":
            return {
                title: "Saved to your account",
                subtitle: "This workout is on the server.",
                icon: "cloud-done-outline" as const,
                tone: "success" as const,
            };
        case "syncing":
            return {
                title: "Saved on this device",
                subtitle: "Uploading now…",
                icon: "sync-outline" as const,
                tone: "accent" as const,
            };
        case "offline":
            return {
                title: "Saved offline",
                subtitle: "It will upload on its own when you are back online.",
                icon: "cloud-offline-outline" as const,
                tone: "warning" as const,
            };
        case "pending":
        default:
            return {
                title: "Saved on this device",
                subtitle:
                    status.attemptCount > 0
                        ? "Upload did not go through yet. Aura will keep trying."
                        : "Waiting to upload.",
                icon: "time-outline" as const,
                tone: "warning" as const,
            };
    }
}
