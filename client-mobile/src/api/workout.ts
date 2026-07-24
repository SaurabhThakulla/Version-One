import api from "./axios";
import type { DailyXpReward } from "./xp";

export const TEMPORARY_WORKOUT_DESCRIPTION = "__temporary_workout__";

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

export type CompletedWorkoutSession = WorkoutSession & {
    snapshot: CompletedWorkoutSnapshot | null;
    totalVolume: number;
    totalDistanceKm: number;
    totalCardioMinutes: number;
    sharedPostId: string | null;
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
    payload: { title: string; description?: string }
): Promise<{ success: boolean; message: string; split?: WorkoutSplit; splitId?: string }> => {
    const response = await api.post(
        "/workouts/splits",
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
};

export const getWorkoutCatalog = async (token: string): Promise<WorkoutCatalogResponse> => {
    const response = await api.get("/workouts/exercises/catalog", {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const createWorkoutExercise = async (
    token: string,
    splitId: string,
    payload: { exerciseCatalogId?: string | null; title: string; targetMuscle?: string; orderIndex?: number }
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
    payload: { setNumber: number; reps?: number; weight?: number; distanceKm?: number; durationMinutes?: number }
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
    notes = ""
): Promise<WorkoutSessionResponse> => {
    const response = await api.post(
        "/workouts/sessions/start",
        { splitId, notes },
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
    } = {}
): Promise<WorkoutFinishResponse> => {
    const response = await api.post(
        `/workouts/sessions/${sessionId}/finish`,
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
};
