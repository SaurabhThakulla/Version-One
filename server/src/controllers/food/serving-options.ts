import type { ServingUnit } from "./search-add.types.js";

export const MASS_UNIT_FACTORS: Partial<Record<ServingUnit, number>> = {
    g: 1,
    kg: 1000,
    oz: 28.349523125,
    lb: 453.59237,
};

export type ServingOptionInput = {
    label: string;
    quantity: number;
    unit: ServingUnit;
    gramWeight: number;
    isDefault?: boolean | undefined;
};

export const isMassUnit = (unit: ServingUnit) => MASS_UNIT_FACTORS[unit] !== undefined;

export const convertMassToGrams = (quantity: number, unit: ServingUnit) => {
    const factor = MASS_UNIT_FACTORS[unit];
    if (factor === undefined) {
        return null;
    }

    return quantity * factor;
};

export const getDefaultServingLabel = (quantity: number, unit: ServingUnit) =>
    `${quantity} ${unit}`;

export const normalizeServingOptions = (
    servingSize: number,
    servingUnit: ServingUnit,
    options?: ServingOptionInput[]
) => {
    const normalized = (options ?? []).map((option) => ({ ...option }));

    if (normalized.length === 0) {
        const gramWeight = convertMassToGrams(servingSize, servingUnit);
        if (gramWeight === null) {
            throw new Error("A gram weight serving option is required for non-mass foods");
        }

        normalized.push({
            label: getDefaultServingLabel(servingSize, servingUnit),
            quantity: servingSize,
            unit: servingUnit,
            gramWeight,
            isDefault: true,
        });
    }

    if (!normalized.some((option) => option.isDefault)) {
        normalized[0]!.isDefault = true;
    }

    const hasHundredGramOption = normalized.some((option) => (
        option.unit === "g"
        && option.quantity === 100
        && option.gramWeight === 100
    ));

    if (!hasHundredGramOption) {
        normalized.push({
            label: "100 g",
            quantity: 100,
            unit: "g",
            gramWeight: 100,
            isDefault: false,
        });
    }

    return normalized;
};
