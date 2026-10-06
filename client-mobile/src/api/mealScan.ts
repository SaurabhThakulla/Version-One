import api from "./axios";
import { getLocalDateKey } from "../utils/date";

// One food item detected in a meal photo. Macros are AI estimates for the
// serving shown. `quantity` is a human label like "1 cup" when provided.
export type MealScanMicronutrients = {
    sodium?: number;
    cholesterol?: number;
    potassium?: number;
    calcium?: number;
    iron?: number;
    vitaminA?: number;
    vitaminC?: number;
    vitaminD?: number;
    vitaminB12?: number;
};

export type MealScanItem = MealScanMicronutrients & {
    name: string;
    quantity?: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
    addedSugar?: number;
    saturatedFat?: number;
    transFat?: number;
    processingLevel?: "whole" | "processed" | "ultra_processed";
    isFried?: boolean;
};

export type MealScanMacros = MealScanMicronutrients & {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
    addedSugar?: number;
    saturatedFat?: number;
    transFat?: number;
    processingLevel?: "whole" | "processed" | "ultra_processed";
    isFried?: boolean;
};

export type MealScanResult = {
    items: MealScanItem[];
    totals: MealScanMacros;
    notes?: string;
};

export type MealScanUsage = {
    used: number;
    limit: number;
    remaining: number;
    resetAt?: string;
    // Freemium under its daily cap: watching a rewarded ad unlocks another scan.
    canEarnWithAd?: boolean;
};

export type MealScanResponse = {
    success: boolean;
    message: string;
    data: {
        scanId: string;
        status: string;
        provider: string;
        result: MealScanResult;
        usage: MealScanUsage;
    };
};

export type MealScanUsageResponse = {
    success: boolean;
    message: string;
    data: MealScanUsage;
};

// `image` is base64 (optionally a `data:<mime>;base64,` URL). `mimeType` lets the
// server label raw base64 that has no data-URL prefix.
export type MealScanPayload = {
    image: string;
    mimeType?: string;
    imageUrl?: string;
    userHint?: string;
    usageDate?: string;
    timezoneOffsetMinutes?: number;
};

const MEAL_SCAN_TIMEOUT_MS = 60000;

export async function scanMeal(
    token: string,
    payload: MealScanPayload
): Promise<MealScanResponse> {
    const response = await api.post("/food/meal-scan", {
        ...payload,
        usageDate: payload.usageDate ?? getLocalDateKey(),
        timezoneOffsetMinutes: payload.timezoneOffsetMinutes ?? new Date().getTimezoneOffset(),
    }, {
        // The server sizes its AI budget to finish just inside this wait, so the
        // two stay in step; a full nutrition scan commonly takes 15-25s.
        headers: {
            Authorization: `Bearer ${token}`,
            "X-Client-Timeout-Ms": String(MEAL_SCAN_TIMEOUT_MS),
        },
        timeout: MEAL_SCAN_TIMEOUT_MS,
    });

    return response.data;
}

export async function getMealScanUsage(
    token: string
): Promise<MealScanUsageResponse> {
    const response = await api.get("/food/meal-scan/usage", {
        params: {
            date: getLocalDateKey(),
            timezoneOffsetMinutes: new Date().getTimezoneOffset(),
        },
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
}
