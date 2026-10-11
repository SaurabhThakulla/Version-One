import { createHash, timingSafeEqual } from "node:crypto";

// Shorter keys are treated as "not configured": a guessable key on a route that
// lists purchases is worse than the route being off.
export const MIN_BOT_KEY_LENGTH = 32;

export const getConfiguredBotKey = (
    env: NodeJS.ProcessEnv = process.env
): string | null => {
    const key = env.AURAX_BOT_API_KEY?.trim() ?? "";
    return key.length >= MIN_BOT_KEY_LENGTH ? key : null;
};

export const readBearerToken = (authorization: string | undefined): string => {
    const [scheme, token] = authorization?.trim().split(/\s+/) ?? [];
    return scheme?.toLowerCase() === "bearer" && token ? token : "";
};

// Hashing first gives both sides the same length, so the comparison leaks
// neither the key's content nor its length through timing.
export const botKeyMatches = (provided: string, expected: string): boolean => {
    if (!provided || !expected) return false;
    const providedHash = createHash("sha256").update(provided).digest();
    const expectedHash = createHash("sha256").update(expected).digest();
    return timingSafeEqual(providedHash, expectedHash);
};
