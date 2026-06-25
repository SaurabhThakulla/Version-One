import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";

import type { WorkoutSplit } from "../api/workout";

export type ActiveWorkoutSetDraft = {
    previousReps?: string;
    previousWeight?: string;
    reps: string;
    weight: string;
};

export type ActiveWorkoutRouteParams = {
    splitId: string;
    splitTitle: string;
    mode: "active";
};

export type ActiveWorkoutDraft = {
    version: 1;
    draftId: string;
    clientWorkoutId: string;
    activeWorkoutId: string | null;
    userId: string;
    splitId: string;
    splitTitle: string;
    sessionId: string | null;
    startedAt: string;
    lastUpdatedAt: string;
    routeName: "WorkoutLogScreen";
    routeParams: ActiveWorkoutRouteParams;
    split: WorkoutSplit | null;
    setDrafts: Record<string, ActiveWorkoutSetDraft[]>;
    setEditDrafts: Record<string, ActiveWorkoutSetDraft>;
    checkedSets: Record<string, boolean>;
};

type StartWorkoutDraftPayload = {
    userId: string;
    splitId: string;
    splitTitle: string;
    sessionId?: string | null;
    startedAt?: string | null;
    split?: WorkoutSplit | null;
    setDrafts?: Record<string, ActiveWorkoutSetDraft[]>;
    setEditDrafts?: Record<string, ActiveWorkoutSetDraft>;
    checkedSets?: Record<string, boolean>;
    routeParams?: ActiveWorkoutRouteParams;
};

type ActiveWorkoutDraftPatch = Partial<
    Omit<ActiveWorkoutDraft, "version" | "draftId" | "clientWorkoutId" | "userId">
>;

type UpdateOptions = {
    persistImmediately?: boolean;
};

type ActiveWorkoutDraftState = {
    draft: ActiveWorkoutDraft | null;
    isHydrated: boolean;
    hydratedUserId: string | null;
    startWorkoutDraft: (payload: StartWorkoutDraftPayload) => Promise<ActiveWorkoutDraft>;
    updateWorkoutDraft: (
        patch:
            | ActiveWorkoutDraftPatch
            | ((draft: ActiveWorkoutDraft) => ActiveWorkoutDraftPatch | null),
        options?: UpdateOptions
    ) => Promise<void>;
    hydrateWorkoutDraft: (userId?: string | null) => Promise<ActiveWorkoutDraft | null>;
    forceSaveWorkoutDraft: () => Promise<void>;
    clearWorkoutDraft: (userId?: string | null) => Promise<void>;
    hasActiveWorkoutDraft: (userId?: string | null) => boolean;
};

const STORAGE_PREFIX = "@aura/active-workout-draft/v1";
const WRITE_DEBOUNCE_MS = 500;

let writeTimer: ReturnType<typeof setTimeout> | null = null;

function getStorageKey(userId: string) {
    return `${STORAGE_PREFIX}:${userId}`;
}

function createLocalId(prefix: string) {
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function isObject(value: unknown): value is Record<string, unknown> {
    return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function isDraft(value: unknown): value is ActiveWorkoutDraft {
    if (!isObject(value)) {
        return false;
    }

    return (
        value.version === 1 &&
        typeof value.draftId === "string" &&
        typeof value.clientWorkoutId === "string" &&
        typeof value.userId === "string" &&
        typeof value.splitId === "string" &&
        typeof value.splitTitle === "string" &&
        typeof value.startedAt === "string" &&
        typeof value.lastUpdatedAt === "string" &&
        value.routeName === "WorkoutLogScreen" &&
        isObject(value.routeParams)
    );
}

function normalizeRouteParams(payload: {
    splitId: string;
    splitTitle: string;
    routeParams?: ActiveWorkoutRouteParams;
}): ActiveWorkoutRouteParams {
    return {
        splitId: payload.routeParams?.splitId ?? payload.splitId,
        splitTitle: payload.routeParams?.splitTitle ?? payload.splitTitle,
        mode: "active",
    };
}

async function persistDraft(draft: ActiveWorkoutDraft | null) {
    if (!draft) {
        return;
    }

    await AsyncStorage.setItem(getStorageKey(draft.userId), JSON.stringify(draft));
}

function cancelPendingWrite() {
    if (writeTimer) {
        clearTimeout(writeTimer);
        writeTimer = null;
    }
}

function schedulePersist(draft: ActiveWorkoutDraft | null) {
    cancelPendingWrite();

    if (!draft) {
        return;
    }

    writeTimer = setTimeout(() => {
        writeTimer = null;
        void persistDraft(draft).catch((error) => {
            console.warn("Failed to persist active workout draft:", error);
        });
    }, WRITE_DEBOUNCE_MS);
}

async function persistImmediately(draft: ActiveWorkoutDraft | null) {
    cancelPendingWrite();
    await persistDraft(draft);
}

export const useActiveWorkoutDraftStore = create<ActiveWorkoutDraftState>((set, get) => ({
    draft: null,
    isHydrated: false,
    hydratedUserId: null,

    startWorkoutDraft: async (payload) => {
        const now = new Date().toISOString();
        const routeParams = normalizeRouteParams(payload);
        const draft: ActiveWorkoutDraft = {
            version: 1,
            draftId: createLocalId("draft"),
            clientWorkoutId: createLocalId("client-workout"),
            activeWorkoutId: payload.sessionId ?? null,
            userId: payload.userId,
            splitId: payload.splitId,
            splitTitle: payload.splitTitle,
            sessionId: payload.sessionId ?? null,
            startedAt: payload.startedAt ?? now,
            lastUpdatedAt: now,
            routeName: "WorkoutLogScreen",
            routeParams,
            split: payload.split ?? null,
            setDrafts: payload.setDrafts ?? {},
            setEditDrafts: payload.setEditDrafts ?? {},
            checkedSets: payload.checkedSets ?? {},
        };

        set({
            draft,
            isHydrated: true,
            hydratedUserId: payload.userId,
        });
        await persistImmediately(draft);
        return draft;
    },

    updateWorkoutDraft: async (patch, options) => {
        const currentDraft = get().draft;
        if (!currentDraft) {
            return;
        }

        const resolvedPatch = typeof patch === "function" ? patch(currentDraft) : patch;
        if (!resolvedPatch) {
            return;
        }

        const nextDraft: ActiveWorkoutDraft = {
            ...currentDraft,
            ...resolvedPatch,
            routeName: "WorkoutLogScreen",
            routeParams: normalizeRouteParams({
                splitId: resolvedPatch.splitId ?? currentDraft.splitId,
                splitTitle: resolvedPatch.splitTitle ?? currentDraft.splitTitle,
                routeParams: resolvedPatch.routeParams ?? currentDraft.routeParams,
            }),
            lastUpdatedAt: new Date().toISOString(),
        };

        set({ draft: nextDraft });

        if (options?.persistImmediately) {
            await persistImmediately(nextDraft);
            return;
        }

        schedulePersist(nextDraft);
    },

    hydrateWorkoutDraft: async (userId) => {
        cancelPendingWrite();

        if (!userId) {
            set({
                draft: null,
                isHydrated: true,
                hydratedUserId: null,
            });
            return null;
        }

        try {
            const rawDraft = await AsyncStorage.getItem(getStorageKey(userId));
            if (!rawDraft) {
                set({
                    draft: null,
                    isHydrated: true,
                    hydratedUserId: userId,
                });
                return null;
            }

            const parsed = JSON.parse(rawDraft) as unknown;
            if (!isDraft(parsed) || parsed.userId !== userId) {
                await AsyncStorage.removeItem(getStorageKey(userId));
                set({
                    draft: null,
                    isHydrated: true,
                    hydratedUserId: userId,
                });
                return null;
            }

            set({
                draft: parsed,
                isHydrated: true,
                hydratedUserId: userId,
            });
            return parsed;
        } catch (error) {
            console.warn("Failed to hydrate active workout draft:", error);
            set({
                draft: null,
                isHydrated: true,
                hydratedUserId: userId,
            });
            return null;
        }
    },

    forceSaveWorkoutDraft: async () => {
        await persistImmediately(get().draft);
    },

    clearWorkoutDraft: async (userId) => {
        const draft = get().draft;
        const targetUserId = userId ?? draft?.userId ?? get().hydratedUserId;

        cancelPendingWrite();

        if (targetUserId) {
            try {
                await AsyncStorage.removeItem(getStorageKey(targetUserId));
            } catch (error) {
                console.warn("Failed to clear active workout draft:", error);
            }
        }

        if (!targetUserId || draft?.userId === targetUserId || get().hydratedUserId === targetUserId) {
            set({
                draft: null,
                isHydrated: true,
                hydratedUserId: targetUserId ?? null,
            });
        }
    },

    hasActiveWorkoutDraft: (userId) => {
        const draft = get().draft;
        if (!draft) {
            return false;
        }

        return userId ? draft.userId === userId : true;
    },
}));
