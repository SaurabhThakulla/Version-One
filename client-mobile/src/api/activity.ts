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
    /**
     * Recorder detail that has no column of its own. Carries
     * `routeSegmentLengths`, which is how `routePolyline` is cut back into the
     * segments it was recorded as.
     */
    metadata: Record<string, unknown> | null;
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
 * What this account has to do before starting a run or a ride.
 *
 * Decided server-side so the gate can be switched off without a release, and so
 * the price is never something the client gets to decide. Two levers, never
 * both at once: a coin toll per start, or the older "watch an ad first".
 */
export type ActivityStartGate = {
    enabled: boolean;
    requiresAd: boolean;
    /** Coins charged per start. Zero when this account is not charged. */
    coinCost: number;
    coinBalance: number;
    canAfford: boolean;
};

/** The gate as it reads for an account nothing is being asked of. */
export const OPEN_ACTIVITY_START_GATE: ActivityStartGate = {
    enabled: false,
    requiresAd: false,
    coinCost: 0,
    coinBalance: 0,
    canAfford: true,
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

export type ActivityStartCharge = {
    chargeId: string;
    coinsSpent: number;
    coinBalance: number;
};

export type ActivityStartChargeResponse = {
    success: boolean;
    message: string;
    data: {
        charge: ActivityStartCharge;
        gate: ActivityStartGate;
    };
};

/**
 * Pays the coin toll for one start.
 *
 * `idempotencyKey` must be stable for one intended start and different for the
 * next: the server returns the original charge for a repeated key rather than
 * debiting twice, which is what makes a retry after a dropped response safe.
 */
export const chargeActivityStart = async (
    token: string,
    activityType: "run" | "ride",
    idempotencyKey: string
): Promise<ActivityStartChargeResponse> => {
    const response = await api.post(
        "/activities/start-charge",
        { activityType, idempotencyKey },
        { headers: { Authorization: `Bearer ${token}` } }
    );

    return response.data;
};

/** A fresh key per intended start. Long enough for the server's minimum. */
export const createActivityStartKey = (activityType: "run" | "ride") =>
    `activity-start-${activityType}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
