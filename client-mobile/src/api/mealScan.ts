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

export async function scanMeal(
    token: string,
    payload: MealScanPayload
): Promise<MealScanResponse> {
    const response = await api.post("/food/meal-scan", {
        ...payload,
        usageDate: payload.usageDate ?? getLocalDateKey(),
        timezoneOffsetMinutes: payload.timezoneOffsetMinutes ?? new Date().getTimezoneOffset(),
    }, {
        headers: { Authorization: `Bearer ${token}` },
        // AI analysis can take longer than the client's default 10s timeout.
        timeout: 30000,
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
