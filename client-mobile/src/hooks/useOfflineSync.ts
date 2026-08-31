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
    createWorkoutSplit,
    finishWorkoutSession,
    startWorkoutSession,
    updateWorkoutSet,
    TEMPORARY_WORKOUT_DESCRIPTION,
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
import { createActivity, type CreateActivityPayload } from "../api/activity";
import {
    getUnsyncedActivityUploads,
    markActivityUploadSynced,
} from "../db/offlineActivity";

type FoodLogSnapshot = FoodDiaryNutrients & {
    name?: string;
};

const UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const isUuid = (val?: string | null): val is string =>
    Boolean(val && UUID_PATTERN.test(val));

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
    let nutrientsSnapshot: FoodLogSnapshot = {
        macro: {
            calories: Math.max(0, row.calories),
            protein: Math.max(0, row.protein),
            carbs: Math.max(0, row.carbs),
            fat: Math.max(0, row.fat),
        },
        micro: {},
    };

    try {
        const parsed = JSON.parse(row.nutrientsSnapshot) as FoodLogSnapshot;
        if (parsed && typeof parsed === "object") {
            nutrientsSnapshot = {
                name: typeof parsed.name === "string" && parsed.name.trim() ? parsed.name.trim() : undefined,
                macro: {
                    calories: Math.max(0, Number(parsed.macro?.calories ?? row.calories)),
                    protein: Math.max(0, Number(parsed.macro?.protein ?? row.protein)),
                    carbs: Math.max(0, Number(parsed.macro?.carbs ?? row.carbs)),
                    fat: Math.max(0, Number(parsed.macro?.fat ?? row.fat)),
                    ...(parsed.macro?.fiber !== undefined ? { fiber: Math.max(0, Number(parsed.macro.fiber)) } : {}),
                    ...(parsed.macro?.sugar !== undefined ? { sugar: Math.max(0, Number(parsed.macro.sugar)) } : {}),
                    ...(parsed.macro?.saturatedFat !== undefined ? { saturatedFat: Math.max(0, Number(parsed.macro.saturatedFat)) } : {}),
                    ...(parsed.macro?.transFat !== undefined ? { transFat: Math.max(0, Number(parsed.macro.transFat)) } : {}),
                },
                micro: {
                    ...(parsed.micro?.cholesterol !== undefined ? { cholesterol: Math.max(0, Number(parsed.micro.cholesterol)) } : {}),
                    ...(parsed.micro?.sodium !== undefined ? { sodium: Math.max(0, Number(parsed.micro.sodium)) } : {}),
                    ...(parsed.micro?.potassium !== undefined ? { potassium: Math.max(0, Number(parsed.micro.potassium)) } : {}),
                    ...(parsed.micro?.calcium !== undefined ? { calcium: Math.max(0, Number(parsed.micro.calcium)) } : {}),
                    ...(parsed.micro?.iron !== undefined ? { iron: Math.max(0, Number(parsed.micro.iron)) } : {}),
                    ...(parsed.micro?.vitaminA !== undefined ? { vitaminA: Math.max(0, Number(parsed.micro.vitaminA)) } : {}),
                    ...(parsed.micro?.vitaminC !== undefined ? { vitaminC: Math.max(0, Number(parsed.micro.vitaminC)) } : {}),
                    ...(parsed.micro?.vitaminD !== undefined ? { vitaminD: Math.max(0, Number(parsed.micro.vitaminD)) } : {}),
                    ...(parsed.micro?.vitaminB12 !== undefined ? { vitaminB12: Math.max(0, Number(parsed.micro.vitaminB12)) } : {}),
                },
            };
        }
    } catch {
        // Fallback already assigned
    }

    return {
        ...(isUuid(row.foodId) ? { foodId: row.foodId } : {}),
        mealType: row.mealType,
        diaryDate: row.diaryDate,
        quantity: Math.max(0.01, row.quantity),
        unit: row.unit,
        ...(isUuid(row.servingOptionId) ? { servingOptionId: row.servingOptionId } : {}),
        ...(row.calculatedGrams && row.calculatedGrams > 0 ? { calculatedGrams: row.calculatedGrams } : {}),
        calories: Math.max(0, row.calories),
        protein: Math.max(0, row.protein),
        carbs: Math.max(0, row.carbs),
        fat: Math.max(0, row.fat),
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
            const activityUploads = await getUnsyncedActivityUploads(userId);
            pendingCount =
                foodLogs.length + workoutCompletions.length + activityUploads.length;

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
                } catch (error: any) {
                    console.warn("Food diary offline sync failed:", error);
                    const status = error?.response?.status;
                    // If network error, stop syncing loop to retry when connection restores
                    if (!error.response || error.code === "ERR_NETWORK" || error.code === "ECONNABORTED") {
                        break;
                    }
                    // If permanent client error (e.g. 400, 404, 422), mark synced/discard so it doesn't block the queue
                    if (status && status >= 400 && status < 500 && status !== 429) {
                        console.error(`Discarding invalid food log ${log.clientMutationId} due to client error ${status}:`, error);
                        await markFoodLogSynced(log.clientMutationId, null);
                        continue;
                    }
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
                        if (isUuid(completion.splitId)) {
                            try {
                                const started = await startWorkoutSession(token, completion.splitId);
                                sessionId = started.session.id;
                                await saveWorkoutCompletionSessionId(
                                    completion.clientMutationId,
                                    sessionId
                                );
                            } catch (startError) {
                                console.warn("Failed to start workout session on split, attempting temporary split fallback:", startError);
                            }
                        }

                        // If splitId was invalid, deleted, or start failed, fallback to creating a temporary split
                        if (!sessionId) {
                            try {
                                const tempSplit = await createWorkoutSplit(token, {
                                    title: "Workout",
                                    description: TEMPORARY_WORKOUT_DESCRIPTION,
                                });
                                const tempSplitId = tempSplit.split?.id ?? tempSplit.splitId;
                                if (tempSplitId) {
                                    const started = await startWorkoutSession(token, tempSplitId);
                                    sessionId = started.session.id;
                                    await saveWorkoutCompletionSessionId(
                                        completion.clientMutationId,
                                        sessionId
                                    );
                                }
                            } catch (tempSplitError) {
                                console.warn("Failed to create temporary split during sync:", tempSplitError);
                            }
                        }
                    }

                    if (!sessionId) {
                        throw new Error("Could not initialize workout session for sync");
                    }

                    // Best-effort set updates on the split; failure is non-fatal
                    for (const setUpdate of (payload.setUpdates ?? [])) {
                        if (isUuid(setUpdate.id)) {
                            try {
                                await updateWorkoutSet(token, setUpdate.id, {
                                    reps: setUpdate.reps,
                                    weight: setUpdate.weight,
                                    distanceKm: setUpdate.distanceKm,
                                    durationMinutes: setUpdate.durationMinutes,
                                });
                            } catch (setError) {
                                console.warn("Could not update set on split during offline sync (non-fatal):", setError);
                            }
                        }
                    }

                    const validCompletedSetIds = (payload.completedSetIds ?? []).filter(isUuid);

                    try {
                        const response = await finishWorkoutSession(token, sessionId, {
                            clientMutationId: completion.clientMutationId,
                            durationMinutes: payload.durationMinutes,
                            localDate: payload.localDate,
                            completedSetIds: validCompletedSetIds,
                        });
                        await markWorkoutCompletionSynced(completion.clientMutationId);
                        applyXpRewardToProfileCache(queryClient, response.xpReward);
                        syncedCount += 1;
                    } catch (finishErr: any) {
                        const status = finishErr?.response?.status;
                        // If already completed or conflict (409) or mutation claimed, treat as synced
                        if (status === 409) {
                            console.warn("Workout session already completed/inactive on server, marking as synced:", finishErr);
                            await markWorkoutCompletionSynced(completion.clientMutationId);
                            syncedCount += 1;
                        } else {
                            throw finishErr;
                        }
                    }
                } catch (error: any) {
                    console.warn("Workout offline sync failed:", error);
                    const status = error?.response?.status;
                    // If network error, stop syncing loop
                    if (!error.response || error.code === "ERR_NETWORK" || error.code === "ECONNABORTED") {
                        break;
                    }
                    // If permanent client error (e.g. 400, 404, 422), mark synced so it doesn't block the queue forever
                    if (status && status >= 400 && status < 500 && status !== 429) {
                        console.error(`Discarding invalid workout completion ${completion.clientMutationId} due to client error ${status}:`, error);
                        await markWorkoutCompletionSynced(completion.clientMutationId);
                        continue;
                    }
                    break;
                }
            }

            for (const upload of activityUploads) {
                try {
                    const payload = JSON.parse(
                        upload.payloadJson
                    ) as CreateActivityPayload;
                    const response = await createActivity(token, payload);
                    // A replayed upload answers 200 with the activity already
                    // stored, so both outcomes mean the same thing here: it is
                    // on the server and can leave the queue.
                    await markActivityUploadSynced(
                        upload.clientMutationId,
                        response.activity?.id ?? null
                    );
                    syncedCount += 1;
                } catch (error: any) {
                    console.warn("Activity offline sync failed:", error);
                    const status = error?.response?.status;

                    if (
                        !error.response ||
                        error.code === "ERR_NETWORK" ||
                        error.code === "ECONNABORTED"
                    ) {
                        break;
                    }

                    // A rejected payload will be rejected identically forever.
                    // Retrying it would block every activity queued behind it.
                    if (status && status >= 400 && status < 500 && status !== 429) {
                        console.error(
                            `Discarding invalid activity upload ${upload.clientMutationId} due to client error ${status}:`,
                            error
                        );
                        await markActivityUploadSynced(upload.clientMutationId, null);
                        continue;
                    }
                    break;
                }
            }

            void queryClient.invalidateQueries({ queryKey: queryKeys.home.all });
            void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
            void queryClient.invalidateQueries({ queryKey: queryKeys.activities.all });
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
