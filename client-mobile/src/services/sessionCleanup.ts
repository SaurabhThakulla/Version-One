import AsyncStorage from "@react-native-async-storage/async-storage";

import { clearLocalDatabaseForUser } from "../db/sessionCleanup";
import { useActiveWorkoutDraftStore } from "../store/activeWorkoutDraftStore";
import { useWorkoutStore } from "../store/workoutStore";
import { stopAuraReminderNotification } from "./notifications/auraReminderNotification";
import { isSubscriptionAccessCacheKey } from "./subscriptionAccessCache";
import { discardRecording } from "./activity/activityRecorder";
import { clearShareCache } from "./share/shareService";

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL?.trim() || "https://api.aurax.fit";
const PUSH_TOKEN_KEY = "aura_expo_push_token";
const PUSH_OPT_IN_KEY = "aura_push_updates_opt_in";

const GLOBAL_ACCOUNT_KEYS = new Set([
    "aura_step_goal",
    "aura_reminder_enabled",
    PUSH_OPT_IN_KEY,
]);

function isUserStorageKey(key: string, userId: string) {
    return (
        // Left in place so a device that signed in before the community was
        // removed still has its stale saved-posts blob cleared on sign-out.
        key === `@aura/saved-posts/v1:${userId}` ||
        key === `@aura/active-workout-draft/v1:${userId}` ||
        key === `@aura/workout-splits/v1:${userId}` ||
        key === `@aura/workout-catalog/v1:${userId}` ||
        key === `@aura/activity-history/v1:${userId}` ||
        key === `aura_completed_workouts_${userId}` ||
        key === `aura_ads_interstitial_impressions_${userId}` ||
        key === `aura_ads_workout_completion_count_${userId}` ||
        key === `aura_ads_food_completion_count_${userId}`
    );
}

async function unregisterPushToken(accessToken: string | null) {
    const pushToken = await AsyncStorage.getItem(PUSH_TOKEN_KEY);
    if (!pushToken) return;

    try {
        if (accessToken) {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 2500);
            try {
                await fetch(`${API_BASE_URL}/notifications/register`, {
                    method: "DELETE",
                    headers: {
                        Authorization: `Bearer ${accessToken}`,
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({ token: pushToken }),
                    signal: controller.signal,
                });
            } finally {
                clearTimeout(timeout);
            }
        }
    } finally {
        await AsyncStorage.removeItem(PUSH_TOKEN_KEY);
    }
}

export async function cleanupLocalSession(input: {
    userId: string | null;
    accessToken: string | null;
}) {
    const cleanupTasks: Promise<unknown>[] = [
        unregisterPushToken(input.accessToken),
        stopAuraReminderNotification(),
        // Signing out must also take down any location task still running, or
        // the OS would keep waking the app to record a route for an account
        // that is no longer signed in.
        discardRecording(),
        clearShareCache(),
    ];

    if (input.userId) {
        cleanupTasks.push(
            clearLocalDatabaseForUser(input.userId),
            useActiveWorkoutDraftStore.getState().clearWorkoutDraft(input.userId)
        );
    }

    await Promise.allSettled(cleanupTasks);

    const keys = await AsyncStorage.getAllKeys();
    const keysToRemove = keys.filter((key) =>
        GLOBAL_ACCOUNT_KEYS.has(key) ||
        key === PUSH_TOKEN_KEY ||
        key.startsWith("aura_steps_") ||
        // Signing out must not leave a cached grant behind for the next account
        // on this device, so drop every user's entry, not just this one's.
        isSubscriptionAccessCacheKey(key) ||
        Boolean(input.userId && isUserStorageKey(key, input.userId))
    );
    if (keysToRemove.length > 0) {
        await AsyncStorage.multiRemove(keysToRemove);
    }

    useWorkoutStore.getState().resetActiveWorkout();
}
