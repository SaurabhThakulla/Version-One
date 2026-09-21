import api from "./axios";
import type { FoodDiaryServingUnit } from "./foodDiary";

// One food item the AI estimated from a typed description. Mirrors the
// meal-scan parsed item shape on the server (text-food-scan.service.ts), which
// reuses the meal-scan zod schema, so optional fields may be absent.
export type TextFoodScanItem = {
    name: string;
    quantity?: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
    sodium?: number;
    addedSugar?: number;
    saturatedFat?: number;
    transFat?: number;
    cholesterol?: number;
    potassium?: number;
    calcium?: number;
    iron?: number;
    vitaminA?: number;
    vitaminC?: number;
    vitaminD?: number;
    vitaminB12?: number;
    processingLevel?: "whole" | "processed" | "ultra_processed";
    isFried?: boolean;
};

export type TextFoodScanResult = {
    items: TextFoodScanItem[];
    totals: Omit<TextFoodScanItem, "name" | "quantity">;
    notes?: string;
};

export type TextFoodScanUsage = {
    used: number;
    limit: number;
    remaining: number;
    resetAt?: string;
};

export type TextFoodScanResponse = {
    success: boolean;
    message: string;
    data: {
        provider: string;
        result: TextFoodScanResult;
        usage: TextFoodScanUsage;
    };
};

export type TextFoodScanUsageResponse = {
    success: boolean;
    message: string;
    data: TextFoodScanUsage;
};

export async function scanFoodText(
    token: string,
    description: string
): Promise<TextFoodScanResponse> {
    const response = await api.post(
        "/food/text-scan",
        { description },
        { headers: { Authorization: `Bearer ${token}` } }
    );

    return response.data;
}

export async function getTextFoodScanUsage(
    token: string
): Promise<TextFoodScanUsageResponse> {
    const response = await api.get("/food/text-scan/usage", {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
}

// Words the AI may use in its free-text `quantity` (e.g. "400 g", "1 slice",
// "1 bowl"), mapped onto the diary serving units. Anything without a known unit
// (e.g. "1 medium") falls back to a generic serving.
const SERVING_UNIT_WORDS: Record<string, FoodDiaryServingUnit> = {
    g: "g", gram: "g", grams: "g", gm: "g", gms: "g",
    kg: "kg", kgs: "kg",
    mg: "g",
    ml: "ml", l: "l", litre: "l", litres: "l", liter: "l", liters: "l",
    oz: "oz", ounce: "oz", ounces: "oz", lb: "lb", lbs: "lb",
    slice: "slice", slices: "slice",
    piece: "piece", pieces: "piece", pcs: "piece", pc: "piece",
    cup: "cup", cups: "cup",
    tbsp: "tbsp", tablespoon: "tbsp", tablespoons: "tbsp",
    tsp: "tsp", teaspoon: "tsp", teaspoons: "tsp",
    scoop: "scoop", scoops: "scoop",
    packet: "packet", packets: "packet", pack: "packet",
    bowl: "serving", bowls: "serving", katori: "serving", plate: "serving",
    plates: "serving", glass: "serving", glasses: "serving",
    serving: "serving", servings: "serving",
};

export type ParsedServing = { quantity: number; unit: FoodDiaryServingUnit };

// Turns the AI's quantity string into a numeric quantity + unit for the diary,
// so a logged food shows "400 g" or "1 slice" instead of the old flat "100 g".
export function parseAiServing(raw: string | undefined): ParsedServing {
    const text = (raw ?? "").trim().toLowerCase();
    const match = text.match(/^(\d+(?:\.\d+)?|\d+\s*\/\s*\d+)?\s*([a-z]+)?/);

    let quantity = 1;
    const numberToken = match?.[1];
    if (numberToken) {
        if (numberToken.includes("/")) {
            const [top, bottom] = numberToken.split("/").map((part) => Number(part.trim()));
            quantity = bottom ? top / bottom : 1;
        } else {
            const parsed = Number(numberToken);
            quantity = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
        }
    }

    const unitWord = match?.[2];
    const unit = (unitWord && SERVING_UNIT_WORDS[unitWord]) || "serving";
    return { quantity, unit };
}
