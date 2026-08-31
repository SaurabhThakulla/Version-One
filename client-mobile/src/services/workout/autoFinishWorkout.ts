import AsyncStorage from "@react-native-async-storage/async-storage";

import type { CompletedWorkoutSession } from "../../api/workout";
import { TEMPORARY_WORKOUT_DESCRIPTION } from "../../api/workout";
import {
    enqueueWorkoutCompletion,
    getCompletedWorkoutsCacheKey,
    getPendingSessionId,
    requestOfflineWorkoutSync,
} from "../../db/offlineWorkout";
import type { ActiveWorkoutDraft } from "../../store/activeWorkoutDraftStore";
import { getLocalDateKey } from "../../utils/date";
import {
    buildWorkoutCompletion,
    isWorkoutDraftStale,
    resolveWorkoutDuration,
} from "./workoutCompletion";

/**
 * Closing out a workout the user walked away from.
 *
 * An active workout is held on the device and only becomes a record when the
 * user taps finish. Someone who starts a session and never comes back leaves it
 * open forever: the workout bubble stays on screen, the sets they did log are
 * never counted, and the server's own session for it is eventually reaped as
 * stale. After six hours this finishes it for them instead, with exactly the
 * sets they ticked.
 *
 * Discarding was the alternative and is worse: the sets are real work the user
 * did, and they exist nowhere else.
 */

/**
 * The longest duration an auto-finished workout may claim.
 *
 * The elapsed time is not the workout: a session left open overnight would
 * otherwise report fourteen hours and skew every duration average on the
 * profile. Two hours is generous for a real session and honest as a ceiling.
 */
const AUTO_FINISH_DURATION_CAP_MS = 2 * 60 * 60 * 1000;

export type AutoFinishOutcome =
    | { status: "not-stale" }
    | { status: "discarded"; reason: "nothing-logged" }
    | { status: "finished"; clientMutationId: string; sessionId: string };

/**
 * Finishes the draft if it has aged out, and reports what happened.
 *
 * Returns `not-stale` untouched for a workout that is simply still running --
 * the caller polls this, so the common answer is "nothing to do".
 */
export async function autoFinishStaleWorkoutDraft(
    draft: ActiveWorkoutDraft,
    now = new Date()
): Promise<AutoFinishOutcome> {
    if (!isWorkoutDraftStale(draft.startedAt, now)) {
        return { status: "not-stale" };
    }

    const split = draft.split;
    if (!split) {
        return { status: "discarded", reason: "nothing-logged" };
    }

    const finishedAt = now.toISOString();
    const built = buildWorkoutCompletion({
        split,
        checkedSets: draft.checkedSets ?? {},
        setEditDrafts: draft.setEditDrafts ?? {},
        sessionId: draft.sessionId,
        startedAt: draft.startedAt,
        finishedAt,
        localDate: getLocalDateKey(new Date(draft.startedAt)),
        durationMinutes: resolveWorkoutDuration(draft.startedAt, finishedAt, {
            capMs: AUTO_FINISH_DURATION_CAP_MS,
        }),
    });

    // Nothing was ever ticked, so there is no workout to record -- only an
    // abandoned screen. Queueing an empty completion would put a zero-set
    // workout in history and count it toward streaks.
    if (built.payload.completedSetIds.length === 0) {
        return { status: "discarded", reason: "nothing-logged" };
    }

    const clientMutationId = await enqueueWorkoutCompletion({
        userId: draft.userId,
        splitId: split.id,
        payload: built.payload,
    });

    const localSessionId = getPendingSessionId(clientMutationId);
    const localSession: CompletedWorkoutSession = {
        id: localSessionId,
        splitId: split.id,
        userId: draft.userId,
        status: "completed",
        notes: "",
        durationMinutes: built.payload.durationMinutes,
        caloriesBurned: 0,
        startedAt: draft.startedAt,
        finishedAt,
        activityDate: built.payload.localDate,
        snapshot: {
            splitId: split.id,
            title: split.title,
            category:
                !split.description || split.description === TEMPORARY_WORKOUT_DESCRIPTION
                    ? "Workout"
                    : split.description,
            exercises: built.performedExercises.map((exercise) => ({
                id: exercise.workoutExerciseId ?? exercise.nameSnapshot,
                exerciseCatalogId: exercise.exerciseCatalogId,
                trackingType: "strength",
                title: exercise.nameSnapshot,
                targetMuscle: "",
                orderIndex: exercise.orderIndex,
                sets: exercise.sets.map((set, index) => ({
                    id: `${exercise.workoutExerciseId ?? exercise.nameSnapshot}-${index}`,
                    setNumber: set.setNumber,
                    reps: set.reps,
                    weight: set.weight,
                    distanceKm: set.distanceKm,
                    durationMinutes: set.durationMinutes,
                    completed: true,
                })),
            })),
            totalSets: built.totals.totalSets,
            totalReps: built.totals.totalReps,
            totalVolume: built.totals.totalVolume,
            totalDistanceKm: built.totals.totalDistanceKm,
            totalCardioMinutes: built.totals.totalCardioMinutes,
            muscleGroups: [],
        },
        totalVolume: built.totals.totalVolume,
        totalDistanceKm: built.totals.totalDistanceKm,
        totalCardioMinutes: built.totals.totalCardioMinutes,
    };

    // Written into the same history cache the finish button uses, so the
    // workout is visible immediately rather than only after the upload lands.
    try {
        const historyKey = getCompletedWorkoutsCacheKey(draft.userId);
        const cached = await AsyncStorage.getItem(historyKey);
        const sessions = cached
            ? (JSON.parse(cached) as CompletedWorkoutSession[])
            : [];
        await AsyncStorage.setItem(
            historyKey,
            JSON.stringify([localSession, ...sessions])
        );
    } catch (error) {
        // The completion is already queued in SQLite, which is what actually
        // protects the workout. A cache write that failed costs a redraw.
        console.warn("Could not cache auto-finished workout:", error);
    }

    requestOfflineWorkoutSync();

    return { status: "finished", clientMutationId, sessionId: localSessionId };
}
