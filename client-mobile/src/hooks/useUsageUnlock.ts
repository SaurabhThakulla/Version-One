import axios from "axios";
import { useCallback, useMemo, useState } from "react";

import {
    createUnlockKey,
    findFeatureCredits,
    getUsageCredits,
    unlockUsageWithCoins,
    type FeatureCredits,
    type UsageCredits,
    type UsageFeature,
} from "../api/usageCredits";
import { useAuthStore } from "../store/authStore";

/**
 * The "you are out of scans, spend coins for one more" flow, in one place.
 *
 * Every capped feature hits the same wall in the same way -- a 429 from its own
 * endpoint -- so the screens differ only in which feature they name and what
 * they retry afterwards. Owning the sheet state, the balance and the purchase
 * here keeps that difference to two lines per screen.
 */

/**
 * True for the daily-cap refusal, and nothing else.
 *
 * The rate limiter answers 429 as well, and offering to sell a coin unlock for
 * "you are sending requests too fast" would take the user's coins for something
 * an unlock cannot fix. The two are told apart by their payloads: every
 * daily-cap response carries `resetAt` (when the free allowance comes back),
 * and the rate limiter carries `retryAfterSeconds` instead.
 */
export const isDailyLimitError = (error: unknown) =>
    axios.isAxiosError<{ resetAt?: string }>(error) &&
    error.response?.status === 429 &&
    typeof error.response.data?.resetAt === "string";

export function useUsageUnlock(feature: UsageFeature) {
    const token = useAuthStore((state) => state.accessToken);

    const [credits, setCredits] = useState<UsageCredits | null>(null);
    const [isSheetVisible, setIsSheetVisible] = useState(false);
    const [isPurchasing, setIsPurchasing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const refresh = useCallback(async () => {
        if (!token) {
            return null;
        }

        try {
            const response = await getUsageCredits(token);
            setCredits(response.data);
            return response.data;
        } catch {
            // A balance we could not load is shown as unknown rather than as
            // zero: telling a user they have no coins when the request merely
            // failed is worse than admitting we do not know yet.
            setCredits(null);
            return null;
        }
    }, [token]);

    /**
     * Call from the catch of a capped action. Returns true when this took over
     * (the sheet is now open), so the caller can skip its own error message.
     */
    const handleLimitError = useCallback(
        async (thrown: unknown) => {
            if (!isDailyLimitError(thrown)) {
                return false;
            }

            setError(null);
            setIsSheetVisible(true);
            void refresh();
            return true;
        },
        [refresh]
    );

    /** Opens the sheet without a failed request first, e.g. from a "0 left" chip. */
    const openSheet = useCallback(() => {
        setError(null);
        setIsSheetVisible(true);
        void refresh();
    }, [refresh]);

    const closeSheet = useCallback(() => {
        setIsSheetVisible(false);
        setError(null);
    }, []);

    /** Buys one extra use. Returns true when the caller should retry its action. */
    const unlock = useCallback(async () => {
        if (!token || isPurchasing) {
            return false;
        }

        setIsPurchasing(true);
        setError(null);

        try {
            // A fresh key per intended purchase: a repeat of the same key would
            // return the first unlock instead of buying a second one.
            const response = await unlockUsageWithCoins(
                token,
                feature,
                createUnlockKey(feature)
            );

            setCredits(response.data.credits);
            setIsSheetVisible(false);
            return true;
        } catch (thrown) {
            setError(
                axios.isAxiosError<{ message?: string }>(thrown)
                    ? thrown.response?.data?.message ??
                        "Could not unlock another use. Please try again."
                    : "Could not unlock another use. Please try again."
            );
            return false;
        } finally {
            setIsPurchasing(false);
        }
    }, [feature, isPurchasing, token]);

    const featureCredits: FeatureCredits | null = findFeatureCredits(
        credits,
        feature
    );

    // Memoised because callers put this in dependency arrays -- a fresh object
    // every render would rebuild the camera's scan handler on every keystroke
    // elsewhere on the screen.
    return useMemo(
        () => ({
            credits: featureCredits,
            coinBalance: credits?.coinBalance ?? null,
            isSheetVisible,
            isPurchasing,
            error,
            refresh,
            handleLimitError,
            openSheet,
            closeSheet,
            unlock,
        }),
        [
            closeSheet,
            credits?.coinBalance,
            error,
            featureCredits,
            handleLimitError,
            isPurchasing,
            isSheetVisible,
            openSheet,
            refresh,
            unlock,
        ]
    );
}
