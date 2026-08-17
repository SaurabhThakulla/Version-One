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
