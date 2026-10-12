import AsyncStorage from "@react-native-async-storage/async-storage";

import { normalizeExerciseText, type PersonalAliases } from "./matchExercise";

/**
 * Quick-log corrections, remembered per user on this device.
 *
 * When the user picks a different exercise than the one quick log guessed,
 * what they typed is saved against what they meant, so the same words match
 * straight away next time. A convenience only: losing it costs a tap, so every
 * read and write swallows its failure.
 */

const STORAGE_PREFIX = "@aura/quick-log-aliases/v1";
// Enough for every exercise a person actually trains, under any shorthand.
const MAX_ALIASES = 200;

const getKey = (userId: string) => `${STORAGE_PREFIX}:${userId}`;

export async function loadPersonalAliases(userId: string): Promise<PersonalAliases> {
    try {
        const raw = await AsyncStorage.getItem(getKey(userId));
        const parsed = raw ? (JSON.parse(raw) as unknown) : null;
        return parsed && typeof parsed === "object" ? (parsed as PersonalAliases) : {};
    } catch {
        return {};
    }
}

export async function savePersonalAlias(
    userId: string,
    current: PersonalAliases,
    typed: string,
    target: { catalogId: string | null; title: string }
): Promise<PersonalAliases> {
    const key = normalizeExerciseText(typed);
    if (!key) {
        return current;
    }

    // Re-inserted so the newest correction is last, and the oldest is the one
    // dropped once the cap is reached.
    const { [key]: _previous, ...rest } = current;
    const entries = Object.entries({ ...rest, [key]: target }).slice(-MAX_ALIASES);
    const next = Object.fromEntries(entries) as PersonalAliases;

    try {
        await AsyncStorage.setItem(getKey(userId), JSON.stringify(next));
    } catch {
    }

    return next;
}
