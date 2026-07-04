import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";

import type { Post } from "../api/posts";

export type SavedPost = {
    post: Post;
    savedAt: string;
};

type SavedPostsState = {
    /** Saved posts per user id. Local-only — never synced to the backend. */
    savedByUser: Record<string, SavedPost[]>;
    /** Tracks which users have already been read from AsyncStorage. */
    hydratedUsers: Record<string, boolean>;
    hydrate: (userId: string | null | undefined) => Promise<void>;
    /** Toggles a post's saved state and returns the resulting saved flag. */
    toggleSavedPost: (userId: string, post: Post) => Promise<boolean>;
    isPostSaved: (userId: string | null | undefined, postId: string) => boolean;
    clearSavedPosts: (userId: string) => Promise<void>;
};

const STORAGE_PREFIX = "@aura/saved-posts/v1";

/** Stable empty reference so store selectors don't churn on every render. */
export const EMPTY_SAVED_POSTS: SavedPost[] = [];

function getStorageKey(userId: string) {
    return `${STORAGE_PREFIX}:${userId}`;
}

const nowIso = () => new Date().toISOString();

function isSavedPost(value: unknown): value is SavedPost {
    if (!value || typeof value !== "object") {
        return false;
    }

    const candidate = value as { post?: unknown; savedAt?: unknown };
    const post = candidate.post as { id?: unknown } | undefined;

    return (
        typeof candidate.savedAt === "string" &&
        Boolean(post) &&
        typeof post?.id === "string"
    );
}

async function persistSavedPosts(userId: string, savedPosts: SavedPost[]) {
    try {
        await AsyncStorage.setItem(getStorageKey(userId), JSON.stringify(savedPosts));
    } catch {
        // Best-effort: an unwritable cache shouldn't break the interaction.
    }
}

export const useSavedPostsStore = create<SavedPostsState>((set, get) => ({
    savedByUser: {},
    hydratedUsers: {},

    hydrate: async (userId) => {
        if (!userId || get().hydratedUsers[userId]) {
            return;
        }

        let savedPosts: SavedPost[] = [];

        try {
            const raw = await AsyncStorage.getItem(getStorageKey(userId));
            if (raw) {
                const parsed = JSON.parse(raw) as unknown;
                if (Array.isArray(parsed)) {
                    savedPosts = parsed.filter(isSavedPost);
                }
            }
        } catch {
            savedPosts = [];
        }

        set((state) => ({
            savedByUser: { ...state.savedByUser, [userId]: savedPosts },
            hydratedUsers: { ...state.hydratedUsers, [userId]: true },
        }));
    },

    toggleSavedPost: async (userId, post) => {
        // Optimistic feed posts have temp ids and no real server entity yet.
        if (!userId || post.id.startsWith("temp-")) {
            return get().isPostSaved(userId, post.id);
        }

        // Make sure the on-disk list is in memory before we overwrite it.
        await get().hydrate(userId);

        const current = get().savedByUser[userId] ?? [];
        const alreadySaved = current.some((item) => item.post.id === post.id);
        const next = alreadySaved
            ? current.filter((item) => item.post.id !== post.id)
            : [{ post, savedAt: nowIso() }, ...current];

        set((state) => ({
            savedByUser: { ...state.savedByUser, [userId]: next },
        }));
        await persistSavedPosts(userId, next);

        return !alreadySaved;
    },

    isPostSaved: (userId, postId) => {
        if (!userId) {
            return false;
        }

        return (get().savedByUser[userId] ?? []).some((item) => item.post.id === postId);
    },

    clearSavedPosts: async (userId) => {
        try {
            await AsyncStorage.removeItem(getStorageKey(userId));
        } catch {
            // ignore
        }

        set((state) => {
            const nextSaved = { ...state.savedByUser };
            const nextHydrated = { ...state.hydratedUsers };
            delete nextSaved[userId];
            delete nextHydrated[userId];
            return { savedByUser: nextSaved, hydratedUsers: nextHydrated };
        });
    },
}));
