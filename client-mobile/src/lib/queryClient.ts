import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import Constants from "expo-constants";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { AppState, Platform } from "react-native";
import {
    focusManager,
    onlineManager,
    QueryClient,
} from "@tanstack/react-query";
import type { PersistQueryClientProviderProps } from "@tanstack/react-query-persist-client";

import { queryKeys } from "../hooks/queries/queryKeys";

const IMPORTANT_READ_GC_TIME = 7 * 24 * 60 * 60 * 1000;
const PERSIST_CACHE_MAX_AGE = IMPORTANT_READ_GC_TIME;
const QUERY_CACHE_STORAGE_KEY = "aurax-query-cache-v1";
// Discard the persisted cache whenever the app version changes, so a release that
// alters a cached response shape can't hydrate stale data into updated components.
const QUERY_CACHE_BUSTER = Constants.expoConfig?.version ?? "0.0.0";

const OFFLINE_FIRST = "offlineFirst" as const;

export const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            networkMode: OFFLINE_FIRST,
            staleTime: 30 * 1000,
            gcTime: 5 * 60 * 1000,
            retry: 1,
            refetchOnReconnect: true,
            refetchOnWindowFocus: false,
        },
        mutations: {
            networkMode: OFFLINE_FIRST,
            retry: 0,
        },
    },
});

const importantReadDefaults = {
    gcTime: IMPORTANT_READ_GC_TIME,
};

// setQueryDefaults matches partially, so a root key (e.g. ["workouts"],
// ["food-diary"]) already covers its nested keys. Only list roots plus the
// separately-prefixed food-diary keys that aren't nested under ["food-diary"].
[
    queryKeys.home.all,
    queryKeys.profile,
    queryKeys.foodDiary.all,
    queryKeys.foodDiary.customMeals,
    queryKeys.foodDiary.myFoods,
    queryKeys.foodDiary.nutritionSummaries,
    queryKeys.workouts.all,
].forEach((queryKey) => {
    queryClient.setQueryDefaults(queryKey, importantReadDefaults);
});

export const queryPersister = createAsyncStoragePersister({
    storage: AsyncStorage,
    key: QUERY_CACHE_STORAGE_KEY,
    throttleTime: 1000,
});

export const queryPersistOptions: PersistQueryClientProviderProps["persistOptions"] = {
    persister: queryPersister,
    maxAge: PERSIST_CACHE_MAX_AGE,
    buster: QUERY_CACHE_BUSTER,
    dehydrateOptions: {
        shouldDehydrateQuery: (query) => query.state.status === "success",
    },
};

export async function clearPersistedQueryCache() {
    queryClient.clear();
    await queryPersister.removeClient();
}

export function setupQueryFocusListener() {
    if (Platform.OS === "web") {
        return;
    }

    focusManager.setEventListener(function (handleFocus) {
        const subscription = AppState.addEventListener("change", function (status) {
            handleFocus(status === "active");
        });

        return function unsubscribe() {
            subscription.remove();
        };
    });
}

export function setupQueryOnlineListener() {
    onlineManager.setEventListener(function (setOnline) {
        return NetInfo.addEventListener(function (state) {
            const isOnline =
                state.isConnected === true && state.isInternetReachable !== false;

            setOnline(isOnline);
        });
    });
}
