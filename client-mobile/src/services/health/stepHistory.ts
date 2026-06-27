import AsyncStorage from "@react-native-async-storage/async-storage";

// Single source of truth for where a day's step total is stored and how it maps
// to calories, so the step counter (which writes the totals) and the food diary
// (which reads them to credit activity calories) can never drift apart.
export const STEP_HISTORY_STORAGE_PREFIX = "aura_steps_";

// Rough kilocalories burned per step. Matches the estimate the step screen shows.
export const STEP_CALORIES_PER_STEP = 0.045;

export function getStepStorageKey(dateKey: string) {
    return `${STEP_HISTORY_STORAGE_PREFIX}${dateKey}`;
}

export function estimateStepCalories(steps: number) {
    return Math.round(Math.max(0, steps) * STEP_CALORIES_PER_STEP);
}

/**
 * Reads the cached step total for a `YYYY-MM-DD` day key, returning 0 when no
 * value has been stored for that date yet.
 */
export async function readStoredStepsForDateKey(dateKey: string): Promise<number> {
    const storedValue = await AsyncStorage.getItem(getStepStorageKey(dateKey));
    if (storedValue === null) {
        return 0;
    }

    const parsedValue = Number(storedValue);
    return Number.isFinite(parsedValue) ? Math.max(0, Math.round(parsedValue)) : 0;
}
