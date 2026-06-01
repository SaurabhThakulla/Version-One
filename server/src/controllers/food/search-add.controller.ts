import express from "express";
import type { Request, Response } from "express";
import { z, ZodError } from "zod";

import {
    addSelectedFoodToDiary,
    FoodNotFoundError,
    searchFoodOptions,
    searchAndAddFoodToDiary,
    UnsupportedServingConversionError,
} from "./search-add.service.js";
import { servingUnits } from "./search-add.types.js";

export const searchAddFoodRouter = express.Router();

const searchAddSchema = z.object({
    query: z.string().trim().min(1).max(100),
    servingSize: z.number().positive(),
    servingUnit: z.enum(servingUnits),
    servingOptionId: z.string().trim().min(1).max(100).optional(),
    mealType: z.enum(["breakfast", "lunch", "dinner", "snack"]),
    diaryDate: z.string().date().optional(),
});

const searchSchema = z.object({
    query: z.string().trim().min(2).max(100),
});

const addSelectedSchema = z.object({
    food: z.discriminatedUnion("source", [
        z.object({
            source: z.literal("usda"),
            id: z.string().regex(/^\d+$/),
        }),
        z.object({
            source: z.literal("food_storage"),
            id: z.string().uuid(),
        }),
    ]),
    servingSize: z.number().positive(),
    servingUnit: z.enum(servingUnits),
    servingOptionId: z.string().trim().min(1).max(100).optional(),
    mealType: z.enum(["breakfast", "lunch", "dinner", "snack"]),
    diaryDate: z.string().date(),
});

const getTodayKey = () => new Date().toISOString().slice(0, 10);

searchAddFoodRouter.get("/diary/search", async (req: Request, res: Response) => {
    try {
        const userId = req.userId?.id;
        if (!userId) {
            return res.status(401).json({ success: false, message: "Invalid user" });
        }

        const parsed = searchSchema.parse(req.query);
        return res.status(200).json({
            success: true,
            message: "Fetched matching foods",
            foods: await searchFoodOptions(userId, parsed.query),
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid search query" });
        }

        console.error("Failed to search food options:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to search food options",
        });
    }
});

searchAddFoodRouter.post("/diary/add-selected", async (req: Request, res: Response) => {
    try {
        const userId = req.userId?.id;
        if (!userId) {
            return res.status(401).json({ success: false, message: "Invalid user" });
        }

        const parsed = addSelectedSchema.parse(req.body);
        const result = await addSelectedFoodToDiary(userId, parsed);

        return res.status(201).json({
            success: true,
            message: "Selected food added to diary",
            data: result,
        });
    } catch (error) {
        if (error instanceof ZodError || error instanceof UnsupportedServingConversionError) {
            return res.status(400).json({
                success: false,
                message: error instanceof ZodError ? "Invalid input" : error.message,
            });
        }

        if (error instanceof FoodNotFoundError) {
            return res.status(404).json({ success: false, message: error.message });
        }

        console.error("Failed to add selected food to diary:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to add selected food to diary",
        });
    }
});

searchAddFoodRouter.post("/diary/search-add", async (req: Request, res: Response) => {
    try {
        const userId = req.userId?.id;
        if (!userId) {
            return res.status(401).json({ success: false, message: "Invalid user" });
        }
        const parsed = searchAddSchema.parse(req.body);
        const result = await searchAndAddFoodToDiary(userId, {
            ...parsed,
            diaryDate: parsed.diaryDate ?? getTodayKey(),
        });

        return res.status(201).json({
            success: true,
            message: result.source === "usda"
                ? "USDA food saved and added to diary"
                : "Stored food added to diary",
            data: result,
        });
    } catch (error) {
        if (error instanceof ZodError || error instanceof UnsupportedServingConversionError) {
            return res.status(400).json({
                success: false,
                message: error instanceof ZodError ? "Invalid input" : error.message,
            });
        }

        if (error instanceof FoodNotFoundError) {
            return res.status(404).json({ success: false, message: error.message });
        }

        console.error("Failed to search and add food to diary:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to search and add food to diary",
        });
    }
});
