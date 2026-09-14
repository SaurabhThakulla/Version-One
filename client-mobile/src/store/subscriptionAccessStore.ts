import { create } from "zustand";

import type { SubscriptionAccess } from "../api/subscriptionAccess";

export type SubscriptionAccessPhase = "idle" | "checking" | "ready" | "error";

type SubscriptionAccessState = {
    sessionUserId: string | null;
    phase: SubscriptionAccessPhase;
    access: SubscriptionAccess | null;
    error: string | null;
    requestRevision: number;
    beginSession: (userId: string) => void;
    clearSession: () => void;
    beginRequest: (userId: string) => number;
    completeRequest: (
        userId: string,
        revision: number,
        access: SubscriptionAccess
    ) => boolean;
    failRequest: (
        userId: string,
        revision: number,
        message: string
    ) => boolean;
    adoptCachedAccess: (
        userId: string,
        access: SubscriptionAccess
    ) => boolean;
};

/**
 * Ephemeral server projection only. This store is intentionally not persisted:
 * device storage can never become subscription authority.
 */
export const useSubscriptionAccessStore = create<SubscriptionAccessState>(
    (set) => ({
        sessionUserId: null,
        phase: "idle",
        access: null,
        error: null,
        requestRevision: 0,
        beginSession: (userId) =>
            set((state) =>
                state.sessionUserId === userId
                    ? state
                    : {
                          sessionUserId: userId,
                          phase: "idle",
                          access: null,
                          error: null,
                          requestRevision: state.requestRevision + 1,
                      }
            ),
        clearSession: () =>
            set((state) => ({
                sessionUserId: null,
                phase: "idle",
                access: null,
                error: null,
                requestRevision: state.requestRevision + 1,
            })),
        beginRequest: (userId) => {
            let revision = 0;
            set((state) => {
                revision = state.requestRevision + 1;
                return state.sessionUserId === userId
                    ? {
                          requestRevision: revision,
                          phase: state.access ? "ready" : "checking",
                          error: null,
                      }
                    : {
                          sessionUserId: userId,
                          requestRevision: revision,
                          phase: "checking",
                          access: null,
                          error: null,
                      };
            });
            return revision;
        },
        completeRequest: (userId, revision, access) => {
            let applied = false;
            set((state) => {
                if (
                    state.sessionUserId !== userId ||
                    state.requestRevision !== revision
                ) {
                    return state;
                }
                applied = true;
                return { access, phase: "ready", error: null };
            });
            return applied;
        },
        failRequest: (userId, revision, message) => {
            let applied = false;
            set((state) => {
                if (
                    state.sessionUserId !== userId ||
                    state.requestRevision !== revision
                ) {
                    return state;
                }
                applied = true;
                return { access: null, phase: "error", error: message };
            });
            return applied;
        },
        /**
         * Applies a previously verified grant read back from device storage.
         *
         * Deliberately not revision-guarded, unlike completeRequest: a cached
         * grant is not the result of any single request, it is the floor a
         * member who was verified inside the grace window is entitled to while
         * the server is unreachable. Guarding it by revision meant a slower
         * overlapping refresh could discard the rescue and leave a paying
         * member on the paywall.
         *
         * It never overwrites a live answer -- it only applies when nothing is
         * held yet, and any request that resolves afterwards replaces it.
         */
        adoptCachedAccess: (userId, access) => {
            let applied = false;
            set((state) => {
                if (state.sessionUserId !== userId || state.access) {
                    return state;
                }
                applied = true;
                return { access, phase: "ready", error: null };
            });
            return applied;
        },
    })
);
