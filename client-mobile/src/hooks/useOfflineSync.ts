import NetInfo from "@react-native-community/netinfo";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import {
    AddFoodDiaryCanonicalPayload,
    addFoodDiaryMeal,
    FoodDiaryNutrients,
} from "../api/foodDiary";
import {
    finishWorkoutSession,
    startWorkoutSession,
    updateWorkoutSet,
} from "../api/workout";
import {
    FoodLogLocalRow,
    getUnsyncedFoodLogs,
    markFoodLogSynced,
} from "../db/offlineFood";
import {
} from "../db/syncQueue";
import { useAuthStore } from "../store/authStore";
import { queryKeys } from "./queries/queryKeys";
import { syncLoggedDatesMonthCache } from "../utils/loggedDatesCache";
import { applyXpRewardToProfileCache } from "../utils/xpReward";
import {
    getUnsyncedWorkoutCompletions,
    markWorkoutCompletionSynced,
    saveWorkoutCompletionSessionId,
    setOfflineSyncRunning,
    subscribeOfflineWorkoutSync,
    type OfflineWorkoutCompletionPayload,
} from "../db/offlineWorkout";

type FoodLogSnapshot = FoodDiaryNutrients & {
    name?: string;
};

export type OfflineSyncOutcome = {
    /** Items the server accepted in this run. */
    syncedCount: number;
    /** Items still queued, because an upload failed and the rest wait behind it. */
    remainingCount: number;
};

type OfflineSyncOptions = {
    onSyncStart?: (pendingCount: number) => void;
    /**
     * How the run ended, reported whether or not it worked. A failed upload
     * used to report nothing at all, so a screen that had announced "Syncing…"
     * was left saying it indefinitely, with no way to tell a slow sync from one
     * that had already given up.
     */
    onSyncSettled?: (outcome: OfflineSyncOutcome) => void;
};

const parseFoodLogPayload = (row: FoodLogLocalRow): AddFoodDiaryCanonicalPayload => {
    const nutrientsSnapshot = JSON.parse(row.nutrientsSnapshot) as FoodLogSnapshot;

    return {
        ...(row.foodId ? { foodId: row.foodId } : {}),
        mealType: row.mealType,
        diaryDate: row.diaryDate,
        quantity: row.quantity,
        unit: row.unit,
        ...(row.servingOptionId ? { servingOptionId: row.servingOptionId } : {}),
        ...(row.calculatedGrams ? { calculatedGrams: row.calculatedGrams } : {}),
        calories: row.calories,
        protein: row.protein,
        carbs: row.carbs,
        fat: row.fat,
        nutrientsSnapshot,
        clientMutationId: row.clientMutationId,
    };
};

export function useOfflineSync(options: OfflineSyncOptions = {}) {
    const { onSyncSettled, onSyncStart } = options;
    const queryClient = useQueryClient();
    const token = useAuthStore((state) => state.accessToken);
    const userId = useAuthStore((state) => state.user?.id);
    const [isOnline, setIsOnline] = useState(true);
    const [isSyncing, setIsSyncing] = useState(false);
    const isSyncingRef = useRef(false);

    const syncNow = useCallback(async () => {
        if (!token || !userId || !isOnline || isSyncingRef.current) {
            return;
        }

        isSyncingRef.current = true;
        setIsSyncing(true);
        setOfflineSyncRunning(true);

        // Counted as each upload is accepted rather than assumed from the queue
        // length: a run that stops halfway did sync everything before the item
        // it stopped on, and saying so is the difference between "3 synced" and
        // "1 synced, 2 still waiting".
        let syncedCount = 0;
        let pendingCount = 0;
        let announced = false;

        try {
            const foodLogs = await getUnsyncedFoodLogs(userId);
            const workoutCompletions = await getUnsyncedWorkoutCompletions(userId);
            pendingCount = foodLogs.length + workoutCompletions.length;

            if (pendingCount === 0) {
                return;
            }

            onSyncStart?.(pendingCount);
            announced = true;

            for (const log of foodLogs) {
                try {
                    const response = await addFoodDiaryMeal(token, parseFoodLogPayload(log));
                    const createdMeal = response.meals[response.meals.length - 1] ?? null;

                    await markFoodLogSynced(log.clientMutationId, createdMeal?.id ?? null);
                    queryClient.setQueryData(
                        queryKeys.foodDiary.byDate(log.diaryDate),
                        response
                    );
                    applyXpRewardToProfileCache(queryClient, response.xpReward);
                    void queryClient.invalidateQueries({
                        queryKey: queryKeys.foodDiary.nutritionSummary(log.diaryDate),
                    });
                    syncedCount += 1;
                } catch (error) {
                    console.warn("Food diary offline sync failed:", error);
                    break;
                }
            }

            for (const completion of workoutCompletions) {
                try {
                    const payload = JSON.parse(
                        completion.payloadJson
                    ) as OfflineWorkoutCompletionPayload;
                    let sessionId = completion.serverSessionId ?? payload.sessionId;

                    if (!sessionId) {
                        const started = await startWorkoutSession(token, completion.splitId);
                        sessionId = started.session.id;
                        await saveWorkoutCompletionSessionId(
                            completion.clientMutationId,
                            sessionId
                        );
                    }

                    for (const setUpdate of payload.setUpdates) {
                        await updateWorkoutSet(token, setUpdate.id, {
                            reps: setUpdate.reps,
                            weight: setUpdate.weight,
                            distanceKm: setUpdate.distanceKm,
                            durationMinutes: setUpdate.durationMinutes,
                        });
                    }

                    const response = await finishWorkoutSession(token, sessionId, {
                        clientMutationId: completion.clientMutationId,
                        durationMinutes: payload.durationMinutes,
                        localDate: payload.localDate,
                        completedSetIds: payload.completedSetIds,
                    });
                    await markWorkoutCompletionSynced(completion.clientMutationId);
                    applyXpRewardToProfileCache(queryClient, response.xpReward);
                    syncedCount += 1;
                } catch (error) {
                    console.warn("Workout offline sync failed:", error);
                    break;
                }
            }

            void queryClient.invalidateQueries({ queryKey: queryKeys.home.all });
            void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
            void queryClient.invalidateQueries({ queryKey: queryKeys.foodDiary.all });
            void queryClient.invalidateQueries({ queryKey: queryKeys.foodDiary.nutritionSummaries });
            void queryClient.invalidateQueries({ queryKey: queryKeys.workouts.all });
        } finally {
            isSyncingRef.current = false;
            setIsSyncing(false);
            setOfflineSyncRunning(false);

            // The list of what is still waiting is read from the device, so no
            // amount of server invalidation touches it: without this, Settings
            // went on naming items this run had just uploaded. In `finally`
            // because a run that stopped halfway still emptied part of the
            // queue, and the remainder is exactly what should be left standing.
            void queryClient.invalidateQueries({ queryKey: queryKeys.offlineQueue(userId) });

            // In `finally` so that anything thrown on the way — reading the
            // queue, the invalidations — still answers the "Syncing…" it opened
            // with, instead of leaving it standing.
            if (announced) {
                onSyncSettled?.({
                    syncedCount,
                    remainingCount: Math.max(pendingCount - syncedCount, 0),
                });
            }
        }
    }, [isOnline, onSyncSettled, onSyncStart, queryClient, token, userId]);

    useEffect(() => {
        let isMounted = true;

        void NetInfo.fetch().then((state) => {
            if (!isMounted) {
                return;
            }

            setIsOnline(state.isConnected === true && state.isInternetReachable !== false);
        });

        const unsubscribe = NetInfo.addEventListener((state) => {
            const nextIsOnline =
                state.isConnected === true && state.isInternetReachable !== false;

            setIsOnline(nextIsOnline);
            if (nextIsOnline) {
                void syncNow();
            }
        });

        return () => {
            isMounted = false;
            unsubscribe();
        };
    }, [syncNow]);

    useEffect(() => {
        if (isOnline) {
            void syncNow();
        }
    }, [isOnline, syncNow]);

    useEffect(() => subscribeOfflineWorkoutSync(() => {
        void syncNow();
    }), [syncNow]);

    useEffect(() => {
        const subscription = AppState.addEventListener("change", (state) => {
            if (state === "active") {
                void NetInfo.fetch().then((netState) => {
                    const nextIsOnline =
                        netState.isConnected === true &&
                        netState.isInternetReachable !== false;

                    setIsOnline(nextIsOnline);
                    if (nextIsOnline) {
                        void syncNow();
                    }
                });
            }
        });

        return () => subscription.remove();
    }, [syncNow]);

    return {
        isOnline,
        isSyncing,
        syncNow,
    };
}
