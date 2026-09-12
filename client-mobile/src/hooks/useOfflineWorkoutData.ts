import NetInfo from "@react-native-community/netinfo";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { AppState } from "react-native";

import { ensureCatalogSeeded } from "../db/exerciseCatalogLocal";
import { clearLegacyWorkoutBlobCaches } from "../db/offlineWorkout";
import { prepareOfflineWorkoutData } from "../services/workout/workoutCatalogSync";
import { useAuthStore } from "../store/authStore";
import { queryKeys } from "./queries/queryKeys";

/**
 * Keeps the device stocked for a workout with no connection.
 *
 * Downloads run when the app has a connection and the user is signed in: on
 * launch, when the app returns to the foreground, and when the network comes
 * back. Each run refreshes the exercise catalog, the user's plans and the demo
 * GIFs those plans need -- see `prepareOfflineWorkoutData`.
 *
 * Deliberately quiet. Nothing here blocks a screen or reports failure to the
 * user: this is preparation for a connection that may not come, and if it does
 * not finish the app still works with whatever is already on disk.
 */

/**
 * How long to leave between runs.
 *
 * The triggers overlap heavily -- unlocking the phone can fire both a resume
 * and a reconnect -- and a run costs a version check plus a splits fetch even
 * when nothing has changed. Long enough that ordinary app switching does not
 * repeat it, short enough that a workout assigned an hour ago is on the device
 * before the gym.
 */
const MIN_INTERVAL_MS = 15 * 60 * 1000;

export function useOfflineWorkoutData() {
    const queryClient = useQueryClient();
    const token = useAuthStore((state) => state.accessToken);
    const userId = useAuthStore((state) => state.user?.id);
    const lastRunAtRef = useRef(0);
    const legacyClearedForRef = useRef<string | null>(null);

    const run = useCallback(
        async (options: { force?: boolean } = {}) => {
            if (!token || !userId) {
                return;
            }

            const now = Date.now();
            if (!options.force && now - lastRunAtRef.current < MIN_INTERVAL_MS) {
                return;
            }

            const state = await NetInfo.fetch();
            const isOnline =
                state.isConnected === true && state.isInternetReachable !== false;
            if (!isOnline) {
                return;
            }

            lastRunAtRef.current = now;

            // The catalog and splits used to live in AsyncStorage as single
            // JSON documents. Dropping them here rather than on every read
            // keeps the cleanup to once per signed-in session.
            if (legacyClearedForRef.current !== userId) {
                legacyClearedForRef.current = userId;
                void clearLegacyWorkoutBlobCaches(userId);
            }

            try {
                const result = await prepareOfflineWorkoutData(token, userId);

                // Only worth redrawing when rows actually changed. A run that
                // found the catalog current writes nothing, and invalidating
                // regardless would refetch over the network the local copy was
                // meant to spare.
                if (result.catalog.exercisesWritten > 0) {
                    void queryClient.invalidateQueries({
                        queryKey: queryKeys.workouts.catalog,
                    });
                }
            } catch (error) {
                console.warn("Offline workout preparation failed:", error);
            }
        },
        [queryClient, token, userId]
    );

    useEffect(() => {
        void ensureCatalogSeeded();
    }, []);

    // Signing in is the one trigger that must not be rate limited: a new
    // account has nothing on disk, and making it wait would leave the first
    // workout unavailable offline.
    useEffect(() => {
        if (!token || !userId) {
            return;
        }

        lastRunAtRef.current = 0;
        void run({ force: true });
    }, [run, token, userId]);

    useEffect(() => {
        const unsubscribe = NetInfo.addEventListener((state) => {
            const isOnline =
                state.isConnected === true && state.isInternetReachable !== false;
            if (isOnline) {
                void run();
            }
        });

        return unsubscribe;
    }, [run]);

    useEffect(() => {
        const subscription = AppState.addEventListener("change", (status) => {
            if (status === "active") {
                void run();
            }
        });

        return () => subscription.remove();
    }, [run]);

    return { refreshOfflineWorkoutData: () => run({ force: true }) };
}
