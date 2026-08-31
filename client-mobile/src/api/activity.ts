import api from "./axios";
import type { ActivityType, GeoPoint } from "../services/activity/activityMath";

export type ActivitySplitPayload = {
    splitIndex: number;
    distanceMeters: number;
    movingSeconds: number;
    elevationGainMeters: number | null;
};

export type ActivitySplit = ActivitySplitPayload & {
    averageSpeed: number;
    paceSecondsPerKm: number | null;
};

export type ActivityBounds = {
    minLatitude: number;
    minLongitude: number;
    maxLatitude: number;
    maxLongitude: number;
};

export type Activity = {
    id: string;
    userId: string;
    type: ActivityType;
    title: string;
    startedAt: string;
    endedAt: string;
    elapsedSeconds: number;
    movingSeconds: number;
    distanceMeters: number;
    calories: number;
    /** Metres per second, recomputed server-side from distance and moving time. */
    averageSpeed: number;
    averagePaceSecondsPerKm: number | null;
    maxSpeed: number;
    elevationGainMeters: number | null;
    elevationLossMeters: number | null;
    startCoordinate: GeoPoint | null;
    endCoordinate: GeoPoint | null;
    /** Encoded polyline (Google algorithm, precision 5). */
    routePolyline: string;
    routePointCount: number;
    sampleCount: number;
    bounds: ActivityBounds | null;
    activityDate: string;
    createdAt: string;
    splits: ActivitySplit[];
};

export type ActivityAchievement = {
    key: string;
    label: string;
    description: string;
};

export type ActivityTypeSummary = {
    count: number;
    totalDistanceMeters: number;
    totalMovingSeconds: number;
    totalCalories: number;
    longestDistanceMeters: number;
    bestAverageSpeed: number;
    bestPaceSecondsPerKm: number | null;
    lastActivityAt: string | null;
};

export type ActivitySummary = {
    run: ActivityTypeSummary;
    ride: ActivityTypeSummary;
};

export type CreateActivityPayload = {
    clientMutationId: string;
    type: ActivityType;
    title?: string;
    startedAt: string;
    endedAt: string;
    elapsedSeconds: number;
    movingSeconds: number;
    distanceMeters: number;
    calories?: number;
    maxSpeed?: number;
    elevationGainMeters?: number | null;
    elevationLossMeters?: number | null;
    startCoordinate?: GeoPoint | null;
    endCoordinate?: GeoPoint | null;
    routePolyline?: string;
    routePointCount?: number;
    sampleCount?: number;
    bounds?: ActivityBounds | null;
    splits?: ActivitySplitPayload[];
    metadata?: Record<string, unknown> | null;
};

type ActivityListResponse = {
    success: boolean;
    message: string;
    activities: Activity[];
};

type ActivityResponse = {
    success: boolean;
    message: string;
    activity: Activity;
};

export type CreateActivityResponse = ActivityResponse & {
    achievements: ActivityAchievement[];
    replayed: boolean;
};

type ActivitySummaryResponse = {
    success: boolean;
    message: string;
    summary: ActivitySummary;
};

export const getActivities = async (
    token: string,
    params: { type?: ActivityType; limit?: number; offset?: number } = {}
): Promise<ActivityListResponse> => {
    const response = await api.get("/activities", {
        headers: { Authorization: `Bearer ${token}` },
        params,
    });
    return response.data;
};

export const getActivity = async (
    token: string,
    activityId: string
): Promise<ActivityResponse> => {
    const response = await api.get(`/activities/${activityId}`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const getActivitySummary = async (
    token: string
): Promise<ActivitySummaryResponse> => {
    const response = await api.get("/activities/summary", {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const createActivity = async (
    token: string,
    payload: CreateActivityPayload
): Promise<CreateActivityResponse> => {
    const response = await api.post("/activities", payload, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const deleteActivity = async (
    token: string,
    activityId: string
): Promise<{ success: boolean; message: string }> => {
    const response = await api.delete(`/activities/${activityId}`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

/**
 * Whether this account has to watch a rewarded ad before starting a run or
 * ride. Decided server-side so the gate can be switched off without a release.
 */
export type ActivityStartGate = {
    enabled: boolean;
    requiresAd: boolean;
};

export type ActivityStartGateResponse = {
    success: boolean;
    message: string;
    data: ActivityStartGate;
};

export const getActivityStartGate = async (
    token: string
): Promise<ActivityStartGateResponse> => {
    const response = await api.get("/activities/start-gate", {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
};
