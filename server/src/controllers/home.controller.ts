import type { Request, Response } from "express";

import { getNutritionSummaryPayload } from "./food/diary.controller.js";
import { resolveDateKey } from "../utils/date.js";

export const getHomeSummary = async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id;
        const date = resolveDateKey(req.query.date);

        const nutrition = await getNutritionSummaryPayload(userId, date);

        return res.status(200).json({
            success: true,
            message: "Fetched home summary",
            date,
            nutrition: {
                caloriesConsumed: nutrition.caloriesConsumed,
                calorieGoal: nutrition.calorieGoal,
                proteinGrams: nutrition.proteinGrams,
                carbsGrams: nutrition.carbsGrams,
                fatGrams: nutrition.fatGrams,
                proteinGoal: nutrition.proteinGoal,
                carbsGoal: nutrition.carbsGoal,
                fatGoal: nutrition.fatGoal,
            },
        });
    } catch (error) {
        console.error("Failed to fetch home summary:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch home summary",
        });
    }
};
