import api from "./axios";
import type { DailyXpReward } from "./xp";

export const TEMPORARY_WORKOUT_DESCRIPTION = "__temporary_workout__";

/**
 * The server's limits on a split (`workoutSplitSchema`). A create outside them
 * is answered with a 400, and the queue discards a rejected create -- after
 * which the next downward sync wipes the split off the device. So anything sent
 * to the server is fitted to these first, and the inputs enforce them too.
 */
export const SPLIT_TITLE_MIN_LENGTH = 2;
export const SPLIT_TITLE_MAX_LENGTH = 60;
export const SPLIT_DESCRIPTION_MAX_LENGTH = 160;

export const toServerSplitTitle = (title: string) => {
    const trimmed = title.trim().slice(0, SPLIT_TITLE_MAX_LENGTH).trim();
    return trimmed.length >= SPLIT_TITLE_MIN_LENGTH ? trimmed : "New Routine";
};

export const toServerSplitDescription = (description: string) =>
    description.trim().slice(0, SPLIT_DESCRIPTION_MAX_LENGTH).trim();

export type WorkoutSet = {
    id: string;
    setNumber: number;
    reps: number;
    weight: number;
    distanceKm: number;
    durationMinutes: number;
};

export type WorkoutTrackingType = "strength" | "cardio";

export type WorkoutExercise = {
    id: string;
    exerciseCatalogId: string | null;
    trackingType: WorkoutTrackingType;
    title: string;
    targetMuscle: string;
    orderIndex: number;
    sets: WorkoutSet[];
};

export type WorkoutSplit = {
    id: string;
    title: string;
    description: string;
    exercises: WorkoutExercise[];
};

export type WorkoutSession = {
    id: string;
    splitId: string | null;
    userId: string;
    status: string;
    notes: string;
    durationMinutes: number;
    caloriesBurned: number;
    startedAt: string;
    finishedAt: string | null;
    activityDate: string | null;
};

export type WorkoutCatalogMuscleGroup = {
    id: string;
    name: string;
    slug: string;
    parentSlug: string | null;
    level: string;
};

export type WorkoutCatalogTarget = {
    id: string;
    exerciseId: string;
    muscleGroupId: string;
    percentage: number;
    muscleGroup: WorkoutCatalogMuscleGroup;
};

export type WorkoutCatalogExercise = {
    id: string;
    name: string;
    slug: string;
    equipment: string;
    trackingType: WorkoutTrackingType;
    description: string;
    instructions: string[];
    workoutGif: string | null;
    createdBy: string | null;
    createdAt: string;
    updatedAt: string;
    targets: WorkoutCatalogTarget[];
};

export type CompletedWorkoutSet = WorkoutSet & {
    completed: boolean;
};

export type CompletedWorkoutExercise = Omit<WorkoutExercise, "sets"> & {
    sets: CompletedWorkoutSet[];
};

export type CompletedWorkoutSnapshot = {
    splitId: string;
    title: string;
    category: string;
    exercises: CompletedWorkoutExercise[];
    totalSets: number;
    totalReps: number;
    totalVolume: number;
    totalDistanceKm: number;
    totalCardioMinutes: number;
    muscleGroups: Array<{
        name: string;
        sets: number;
        volume: number;
    }>;
};

export type WorkoutFinishSet = {
    setNumber: number;
    reps?: number;
    weight?: number;
    distanceKm?: number;
    durationMinutes?: number;
    isCompleted?: boolean;
};

export type WorkoutFinishExercise = {
    workoutExerciseId?: string | null;
    exerciseCatalogId?: string | null;
    nameSnapshot: string;
    orderIndex?: number;
    sets: WorkoutFinishSet[];
};

export type CompletedWorkoutSession = WorkoutSession & {
    snapshot: CompletedWorkoutSnapshot | null;
    totalVolume: number;
    totalDistanceKm: number;
    totalCardioMinutes: number;
};

type WorkoutSplitsResponse = {
    success: boolean;
    message: string;
    splits: WorkoutSplit[];
};

type WorkoutSplitResponse = {
    success: boolean;
    message: string;
    split: WorkoutSplit | null;
};

type WorkoutSessionsResponse = {
    success: boolean;
    message: string;
    sessions: WorkoutSession[];
};

type WorkoutSessionResponse = {
    success: boolean;
    message: string;
    session: WorkoutSession;
    xpReward?: DailyXpReward;
};

export type WorkoutFinishResponse = Omit<WorkoutSessionResponse, "session"> & {
    session: CompletedWorkoutSession;
};

type CompletedWorkoutHistoryResponse = {
    success: boolean;
    message: string;
    sessions: CompletedWorkoutSession[];
};

type WorkoutCatalogResponse = {
    success: boolean;
    message: string;
    exercises: WorkoutCatalogExercise[];
    /** Fingerprint of the server's catalog at the time of the response. */
    version?: string;
    /** Rows the server holds, so a client can detect deletions it cannot see. */
    itemCount?: number;
    incremental?: boolean;
    syncedThrough?: string | null;
};

export type WorkoutCatalogVersionResponse = {
    success: boolean;
    message: string;
    version: string;
    itemCount: number;
    updatedAt: string | null;
};

export const getWorkoutSplits = async (token: string): Promise<WorkoutSplitsResponse> => {
    const response = await api.get("/workouts/splits", {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const getWorkoutSplit = async (
    token: string,
    splitId: string
): Promise<WorkoutSplitResponse> => {
    const response = await api.get(`/workouts/splits/${splitId}`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const createWorkoutSplit = async (
    token: string,
    payload: { title: string; description?: string; clientMutationId?: string }
): Promise<{ success: boolean; message: string; split?: WorkoutSplit; splitId?: string }> => {
    const response = await api.post(
        "/workouts/splits",
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
};

export const getWorkoutCatalog = async (
    token: string,
    options: { since?: string | null } = {}
): Promise<WorkoutCatalogResponse> => {
    const response = await api.get("/workouts/exercises/catalog", {
        headers: { Authorization: `Bearer ${token}` },
        ...(options.since ? { params: { since: options.since } } : {}),
    });
    return response.data;
};

/**
 * The catalog's fingerprint, without the catalog.
 *
 * Asked on app start and on reconnect so an unchanged catalog costs one small
 * response instead of every exercise the app already has on disk.
 */
export const getWorkoutCatalogVersion = async (
    token: string
): Promise<WorkoutCatalogVersionResponse> => {
    const response = await api.get("/workouts/exercises/catalog/version", {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const createWorkoutExercise = async (
    token: string,
    splitId: string,
    payload: { exerciseCatalogId?: string | null; title: string; targetMuscle?: string; orderIndex?: number; clientMutationId?: string }
): Promise<{ success: boolean; message: string; exercise?: WorkoutExercise; exerciseId?: string }> => {
    const response = await api.post(
        `/workouts/splits/${splitId}/exercises`,
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
};

export const updateWorkoutExercise = async (
    token: string,
    exerciseId: string,
    payload: { exerciseCatalogId?: string | null; title?: string; targetMuscle?: string; orderIndex?: number }
): Promise<{ success: boolean; message: string; exercise?: WorkoutExercise }> => {
    const response = await api.put(
        `/workouts/exercises/${exerciseId}`,
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
};

export const createWorkoutSet = async (
    token: string,
    exerciseId: string,
    payload: { setNumber: number; reps?: number; weight?: number; distanceKm?: number; durationMinutes?: number; clientMutationId?: string }
): Promise<{ success: boolean; message: string; set?: WorkoutSet }> => {
    const response = await api.post(
        `/workouts/exercises/${exerciseId}/sets`,
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
};

export const updateWorkoutSet = async (
    token: string,
    setId: string,
    payload: { setNumber?: number; reps?: number; weight?: number; distanceKm?: number; durationMinutes?: number }
): Promise<{ success: boolean; message: string; set?: WorkoutSet }> => {
    const response = await api.put(
        `/workouts/sets/${setId}`,
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
};

export const deleteWorkoutExercise = async (
    token: string,
    exerciseId: string
): Promise<{ success: boolean; message: string }> => {
    const response = await api.delete(`/workouts/exercises/${exerciseId}`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const deleteWorkoutSet = async (
    token: string,
    setId: string
): Promise<{ success: boolean; message: string }> => {
    const response = await api.delete(`/workouts/sets/${setId}`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

/**
 * Renames a split, or edits its description.
 *
 * Only the fields passed are sent, so a caller editing one thing cannot blank
 * the other by accident -- the server fills anything omitted from the row it
 * already holds rather than from this payload.
 */
export const updateWorkoutSplit = async (
    token: string,
    splitId: string,
    payload: { title?: string; description?: string }
): Promise<WorkoutSplitResponse> => {
    const response = await api.put(
        `/workouts/splits/${splitId}`,
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
};

export const deleteWorkoutSplit = async (
    token: string,
    splitId: string
): Promise<{ success: boolean; message: string }> => {
    const response = await api.delete(`/workouts/splits/${splitId}`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const getWorkoutSessions = async (token: string): Promise<WorkoutSessionsResponse> => {
    const response = await api.get("/workouts/sessions", {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const getCompletedWorkoutHistory = async (
    token: string
): Promise<CompletedWorkoutHistoryResponse> => {
    const response = await api.get("/workouts/sessions/history", {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const startWorkoutSession = async (
    token: string,
    splitId: string,
    notes = "",
    options: { startedAt?: string; clientMutationId?: string } = {}
): Promise<WorkoutSessionResponse & { replayed?: boolean }> => {
    const response = await api.post(
        "/workouts/sessions/start",
        {
            splitId,
            notes,
            // Only sent for a workout that was finished offline: the server
            // clamps it, and an online start has no reason to claim a time
            // other than now.
            ...(options.startedAt ? { startedAt: options.startedAt } : {}),
            ...(options.clientMutationId
                ? { clientMutationId: options.clientMutationId }
                : {}),
        },
        { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
};

export const finishWorkoutSession = async (
    token: string,
    sessionId: string,
    payload: {
        clientMutationId?: string;
        durationMinutes?: number;
        notes?: string;
        localDate?: string;
        completedSetIds?: string[];
        /**
         * What was actually performed, set by set.
         *
         * Sent by an offline finish instead of relying on the server to read
         * the plan back: by the time a queued workout uploads, the split it
         * came from may have been edited or deleted, and the reps the user
         * really did are only on the device.
         */
        exercises?: WorkoutFinishExercise[];
    } = {}
): Promise<WorkoutFinishResponse> => {
    const response = await api.post(
        `/workouts/sessions/${sessionId}/finish`,
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
};
