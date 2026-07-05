import NetInfo from "@react-native-community/netinfo";
import { useIsFocused } from "@react-navigation/native";
import { useEffect, useMemo, useRef, useState } from "react";

import { FoodDiarySearchResult, searchFoodDiaryFoods } from "../api/foodDiary";
import {
    mergeFoodSearchResults,
    searchLocalFoodCache,
} from "../db/offlineFood";
import { useAuthStore } from "../store/authStore";
import { useAdEligibility } from "./useAdEligibility";

type UseDebouncedFoodSearchOptions = {
    enabled?: boolean;
    debounceMs?: number;
    minBackendQueryLength?: number;
};

export function useDebouncedFoodSearch(
    query: string,
    options: UseDebouncedFoodSearchOptions = {}
) {
    const {
        enabled = true,
        debounceMs = 500,
        minBackendQueryLength = 2,
    } = options;
    const token = useAuthStore((state) => state.accessToken);
    const userId = useAuthStore((state) => state.user?.id);
    const { isFreeUser, isPremiumUser, isRoleLoading } = useAdEligibility();
    const isFocused = useIsFocused();
    const normalizedQuery = query.trim();
    const queryRef = useRef(normalizedQuery);
    const [isOnline, setIsOnline] = useState(true);
    const [cachedFoods, setCachedFoods] = useState<FoodDiarySearchResult[]>([]);
    const [backendFoods, setBackendFoods] = useState<FoodDiarySearchResult[]>([]);
    const [isDebouncing, setIsDebouncing] = useState(false);
    const [isBackendFetching, setIsBackendFetching] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const canUseOffline = Boolean(isPremiumUser && userId);

    useEffect(() => {
        queryRef.current = normalizedQuery;
    }, [normalizedQuery]);

    useEffect(() => {
        let isMounted = true;

        void NetInfo.fetch().then((state) => {
            if (!isMounted) {
                return;
            }

            setIsOnline(state.isConnected === true && state.isInternetReachable !== false);
        });

        const unsubscribe = NetInfo.addEventListener((state) => {
            setIsOnline(state.isConnected === true && state.isInternetReachable !== false);
        });

        return () => {
            isMounted = false;
            unsubscribe();
        };
    }, []);

    useEffect(() => {
        let isCancelled = false;

        if (!enabled || !isFocused || !canUseOffline || !userId || normalizedQuery.length === 0) {
            setCachedFoods([]);
            return () => {
                isCancelled = true;
            };
        }

        void searchLocalFoodCache(userId, normalizedQuery)
            .then((foods) => {
                if (!isCancelled && queryRef.current === normalizedQuery) {
                    setCachedFoods(foods);
                }
            })
            .catch(() => {
                if (!isCancelled) {
                    setCachedFoods([]);
                }
            });

        return () => {
            isCancelled = true;
        };
    }, [canUseOffline, enabled, isFocused, normalizedQuery, userId]);

    useEffect(() => {
        setBackendFoods([]);
        setErrorMessage(null);

        if (
            !enabled ||
            !isFocused ||
            !token ||
            normalizedQuery.length < minBackendQueryLength
        ) {
            setIsDebouncing(false);
            setIsBackendFetching(false);
            return;
        }

        const controller = new AbortController();
        setIsDebouncing(true);
        setIsBackendFetching(false);

        const timeout = setTimeout(() => {
            if (queryRef.current !== normalizedQuery) {
                return;
            }

            if (!isOnline) {
                setIsDebouncing(false);
                return;
            }

            setIsDebouncing(false);
            setIsBackendFetching(true);

            void searchFoodDiaryFoods(token, normalizedQuery, controller.signal)
                .then((response) => {
                    if (!controller.signal.aborted && queryRef.current === normalizedQuery) {
                        setBackendFoods(response.foods);
                    }
                })
                .catch((error) => {
                    if (!controller.signal.aborted) {
                        console.warn("Food search failed:", error);
                        setErrorMessage("Could not search foods right now.");
                    }
                })
                .finally(() => {
                    if (!controller.signal.aborted) {
                        setIsBackendFetching(false);
                    }
                });
        }, debounceMs);

        return () => {
            clearTimeout(timeout);
            controller.abort();
            setIsDebouncing(false);
            setIsBackendFetching(false);
        };
    }, [
        debounceMs,
        enabled,
        isFocused,
        isOnline,
        minBackendQueryLength,
        normalizedQuery,
        token,
    ]);

    const foods = useMemo(
        () => mergeFoodSearchResults(cachedFoods, backendFoods),
        [backendFoods, cachedFoods]
    );
    const offlineMessage = !isOnline && isFreeUser && !isRoleLoading
        ? "Offline mode is available with a coin pass"
        : null;

    return {
        foods,
        cachedFoods,
        backendFoods,
        canUseOffline,
        isOnline,
        isDebouncing,
        isBackendFetching,
        isFetching: isDebouncing || isBackendFetching,
        errorMessage,
        offlineMessage,
    };
}
