import NetInfo from "@react-native-community/netinfo";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import {
    AddFoodDiaryCanonicalPayload,
    addFoodDiaryMeal,
    FoodDiaryNutrients,
} from "../api/foodDiary";
import { setHydrationGoal, updateHydration } from "../api/hydration";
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
    getUnsyncedHydrationLogs,
    markHydrationLogSynced,
    saveHydrationMirror,
} from "../db/syncQueue";
import { useAuthStore } from "../store/authStore";
import { queryKeys } from "./queries/queryKeys";
import { useAdEligibility } from "./useAdEligibility";
import { syncLoggedDatesMonthCache } from "../utils/loggedDatesCache";
import { applyXpRewardToProfileCache } from "../utils/xpReward";
import {
    getUnsyncedWorkoutCompletions,
    markWorkoutCompletionSynced,
    saveWorkoutCompletionSessionId,
    subscribeOfflineWorkoutSync,
    type OfflineWorkoutCompletionPayload,
} from "../db/offlineWorkout";

type FoodLogSnapshot = FoodDiaryNutrients & {
    name?: string;
};

type OfflineSyncOptions = {
    onSyncStart?: (pendingCount: number) => void;
    onSyncComplete?: (syncedCount: number) => void;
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
    const { onSyncComplete, onSyncStart } = options;
    const queryClient = useQueryClient();
    const token = useAuthStore((state) => state.accessToken);
    const userId = useAuthStore((state) => state.user?.id);
    const { isPremiumUser } = useAdEligibility();
    const [isOnline, setIsOnline] = useState(true);
    const [isSyncing, setIsSyncing] = useState(false);
    const isSyncingRef = useRef(false);

    const syncNow = useCallback(async () => {
        if (!token || !userId || !isOnline || isSyncingRef.current) {
            return;
        }

        isSyncingRef.current = true;
        setIsSyncing(true);

        try {
            const hydrationLogs = isPremiumUser ? await getUnsyncedHydrationLogs(userId) : [];
            const foodLogs = isPremiumUser ? await getUnsyncedFoodLogs(userId) : [];
            const workoutCompletions = await getUnsyncedWorkoutCompletions(userId);
            const pendingCount = hydrationLogs.length + foodLogs.length + workoutCompletions.length;

            if (pendingCount === 0) {
                return;
            }

            onSyncStart?.(pendingCount);
            let hasSyncFailure = false;

            for (const log of hydrationLogs) {
                try {
                    if (log.action === "goal") {
                        if (log.goalMl === null) {
                            throw new Error("Offline hydration goal log is missing goalMl");
                        }

                        const response = await setHydrationGoal(
                            token,
                            log.goalMl,
                            log.entryDate,
                            log.clientMutationId
                        );
                        await markHydrationLogSynced(
                            log.clientMutationId,
                            response.hydration.id
                        );
                        await saveHydrationMirror(userId, response.hydration);
                        queryClient.setQueryData(
                            queryKeys.hydration.byDate(response.hydration.entryDate),
                            response
                        );
                        syncLoggedDatesMonthCache(
                            queryClient,
                            queryKeys.hydration.loggedDatesMonth(response.hydration.entryDate.slice(0, 7)),
                            userId,
                            "hydration",
                            response.hydration.entryDate,
                            response.hydration.intakeMl > 0
                        );
                        continue;
                    }

                    if (log.action !== "increment" && log.action !== "decrement") {
                        continue;
                    }

                    const response = await updateHydration(
                        token,
                        log.action,
                        log.entryDate,
                        log.clientMutationId
                    );
                    await markHydrationLogSynced(log.clientMutationId, response.hydration.id);
                    await saveHydrationMirror(userId, response.hydration);
                    queryClient.setQueryData(
                        queryKeys.hydration.byDate(response.hydration.entryDate),
                        response
                    );
                    syncLoggedDatesMonthCache(
                        queryClient,
                        queryKeys.hydration.loggedDatesMonth(response.hydration.entryDate.slice(0, 7)),
                        userId,
                        "hydration",
                        response.hydration.entryDate,
                        response.hydration.intakeMl > 0
                    );
                } catch (error) {
                    console.warn("Hydration offline sync failed:", error);
                    hasSyncFailure = true;
                    break;
                }
            }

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
                } catch (error) {
                    console.warn("Food diary offline sync failed:", error);
                    hasSyncFailure = true;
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
                } catch (error) {
                    console.warn("Workout offline sync failed:", error);
                    hasSyncFailure = true;
                    break;
                }
            }

            void queryClient.invalidateQueries({ queryKey: queryKeys.home.all });
            void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
            void queryClient.invalidateQueries({ queryKey: queryKeys.hydration.all });
            void queryClient.invalidateQueries({ queryKey: queryKeys.foodDiary.all });
            void queryClient.invalidateQueries({ queryKey: queryKeys.foodDiary.nutritionSummaries });
            void queryClient.invalidateQueries({ queryKey: queryKeys.workouts.all });

            if (!hasSyncFailure) {
                onSyncComplete?.(pendingCount);
            }
        } finally {
            isSyncingRef.current = false;
            setIsSyncing(false);
        }
    }, [isOnline, isPremiumUser, onSyncComplete, onSyncStart, queryClient, token, userId]);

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
