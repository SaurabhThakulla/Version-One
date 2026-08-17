import type { FoodDiaryPayload } from "../api/foodDiary";

/**
 * The nutrient keys an AI scan returns. Both the photo scan and the text scan
 * are parsed by the same server schema, so one shape covers both.
 */
export type ScanNutrients = {
    fiber?: number;
    addedSugar?: number;
    saturatedFat?: number;
    transFat?: number;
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

type ScanNutrientKey = keyof ScanNutrients;

const DIARY_PAYLOAD_KEYS = {
    fiber: "fiberGrams",
    addedSugar: "sugarGrams",
    saturatedFat: "saturatedFatGrams",
    transFat: "transFatGrams",
    sodium: "sodiumMg",
    cholesterol: "cholesterolMg",
    potassium: "potassiumMg",
    calcium: "calciumMg",
    iron: "ironMg",
    vitaminA: "vitaminAMcg",
    vitaminC: "vitaminCMg",
    vitaminD: "vitaminDMcg",
    vitaminB12: "vitaminB12Mcg",
} as const satisfies Record<ScanNutrientKey, keyof FoodDiaryPayload>;

type DiaryNutrientPayload = Partial<
    Record<(typeof DIARY_PAYLOAD_KEYS)[ScanNutrientKey], number>
>;

/**
 * Maps an AI-estimated item onto the diary payload's nutrient fields. A nutrient
 * the scan did not return is left off entirely, so the entry records "not
 * tracked" rather than a zero nobody estimated. Values keep two decimals -
 * rounding whole would erase trace micronutrients such as 2.4 mcg of B12.
 */
export type ScanNutrientGroup = "macro" | "micro";

export type ScanNutrientDisplay = {
    key: ScanNutrientKey;
    label: string;
    unit: "g" | "mg" | "mcg";
    group: ScanNutrientGroup;
};

/**
 * Every nutrient the scan can return, in the order it is shown.
 *
 * The whole list is rendered whether or not the scan estimated each one, so the
 * breakdown reads as a complete picture of what was measured rather than an
 * arbitrary subset. A nutrient with no estimate shows a dash: "we did not get a
 * number for this" is information, and silently dropping the row leaves the
 * reader unable to tell the difference between absent and zero.
 */
export const SCAN_NUTRIENT_DISPLAY: ScanNutrientDisplay[] = [
    { key: "fiber", label: "Fiber", unit: "g", group: "macro" },
    { key: "addedSugar", label: "Added sugar", unit: "g", group: "macro" },
    { key: "saturatedFat", label: "Saturated fat", unit: "g", group: "macro" },
    { key: "transFat", label: "Trans fat", unit: "g", group: "macro" },
    { key: "sodium", label: "Sodium", unit: "mg", group: "micro" },
    { key: "cholesterol", label: "Cholesterol", unit: "mg", group: "micro" },
    { key: "potassium", label: "Potassium", unit: "mg", group: "micro" },
    { key: "calcium", label: "Calcium", unit: "mg", group: "micro" },
    { key: "iron", label: "Iron", unit: "mg", group: "micro" },
    { key: "vitaminA", label: "Vitamin A", unit: "mcg", group: "micro" },
    { key: "vitaminC", label: "Vitamin C", unit: "mg", group: "micro" },
    { key: "vitaminD", label: "Vitamin D", unit: "mcg", group: "micro" },
    { key: "vitaminB12", label: "Vitamin B12", unit: "mcg", group: "micro" },
];

/**
 * A nutrient value for display, or null when the scan did not estimate it.
 *
 * Trace micronutrients are the reason this keeps two decimals and does not
 * round to whole numbers: 2.4 mcg of B12 is a real daily target, and rounding
 * it would read as 2.
 */
export function formatScanNutrient(
    value: number | undefined,
    unit: ScanNutrientDisplay["unit"]
): string | null {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
        return null;
    }

    const rounded = Math.round(value * 100) / 100;
    return `${rounded % 1 === 0 ? rounded : rounded.toFixed(rounded < 10 ? 2 : 1)} ${unit}`;
}

export function toDiaryNutrients(item: ScanNutrients): DiaryNutrientPayload {
    const payload: DiaryNutrientPayload = {};

    (Object.keys(DIARY_PAYLOAD_KEYS) as ScanNutrientKey[]).forEach((key) => {
        const value = item[key];

        if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
            payload[DIARY_PAYLOAD_KEYS[key]] = Math.round(value * 100) / 100;
        }
    });

    return payload;
}
