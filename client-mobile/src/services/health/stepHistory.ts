import AsyncStorage from "@react-native-async-storage/async-storage";

// Single source of truth for where a day's step total is stored and how it maps
// to calories, so the step counter (which writes the totals) and the food diary
// (which reads them to credit activity calories) can never drift apart.
export const STEP_HISTORY_STORAGE_PREFIX = "aura_steps_v2_";

// Rough kilocalories burned per step. Matches the estimate the step screen shows.
export const STEP_CALORIES_PER_STEP = 0.045;

function getUserStorageNamespace(userId: string): string {
    const normalizedUserId = userId.trim();
    if (!normalizedUserId) {
        throw new Error("A user id is required to access step history.");
    }

    return encodeURIComponent(normalizedUserId);
}

export function getStepStorageKey(userId: string, dateKey: string) {
    return `${STEP_HISTORY_STORAGE_PREFIX}${getUserStorageNamespace(userId)}_${dateKey}`;
}

export function estimateStepCalories(steps: number) {
    return Math.round(Math.max(0, steps) * STEP_CALORIES_PER_STEP);
}

/**
 * Reads the cached step total for a `YYYY-MM-DD` day key, returning 0 when no
 * value has been stored for that date yet.
 */
export async function readStoredStepsForDateKey(
    userId: string,
    dateKey: string
): Promise<number> {
    const storedValue = await AsyncStorage.getItem(
        getStepStorageKey(userId, dateKey)
    );
    if (storedValue === null) {
        return 0;
    }

    const parsedValue = Number(storedValue);
    return Number.isFinite(parsedValue) ? Math.max(0, Math.round(parsedValue)) : 0;
}

export async function writeStoredStepsForDateKey(
    userId: string,
    dateKey: string,
    steps: number
): Promise<number> {
    const normalizedSteps = Number.isFinite(steps)
        ? Math.max(0, Math.round(steps))
        : 0;

    await AsyncStorage.setItem(
        getStepStorageKey(userId, dateKey),
        String(normalizedSteps)
    );

    return normalizedSteps;
}
