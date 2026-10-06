import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";

import { useAuthStore } from "../../store/authStore";
import { useProfileQuery } from "./useProfileQuery";
import { queryKeys } from "./queryKeys";

const storageKey = (userId: string) => `aura_completed_tutorials_${userId}`;

/** This device's copy of the finished tutorials. */
export async function loadLocalTutorials(userId: string): Promise<string[]> {
    try {
        const raw = await AsyncStorage.getItem(storageKey(userId));
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed)
            ? parsed.filter((id): id is string => typeof id === "string")
            : [];
    } catch {
        return [];
    }
}

export async function saveLocalTutorials(userId: string, ids: string[]) {
    try {
        await AsyncStorage.setItem(storageKey(userId), JSON.stringify(ids));
    } catch {
        // Best effort: the worst case is a tutorial shown once more.
    }
}

/**
 * Tutorial ids the user has finished or skipped, or undefined while unknown.
 *
 * The server's list wins when it sends one. A server without the
 * completed_tutorials column (not yet migrated) sends nothing, and this
 * device's copy is used instead so tutorials still work.
 */
export function useCompletedTutorials(): string[] | undefined {
    const userId = useAuthStore((state) => state.user?.id ?? null);
    const profileQuery = useProfileQuery();
    const localQuery = useQuery({
        queryKey: queryKeys.localTutorials(userId),
        enabled: Boolean(userId),
        staleTime: Infinity,
        queryFn: () => loadLocalTutorials(userId!),
    });

    if (!profileQuery.data) {
        return undefined;
    }

    return profileQuery.data.profile?.completedTutorials ?? localQuery.data;
}
