import express from "express";
import type { Request, Response } from "express";
import { z, ZodError } from "zod";

import { db } from "../../db/index.js";
import {
    formatXpRewardMessage,
    tryAwardDailyXpReward,
} from "../../services/daily-xp-reward.service.js";
import {
    addSelectedFoodToDiary,
    FoodNotFoundError,
    lookupFoodByBarcode,
    searchFoodOptions,
    searchAndAddFoodToDiary,
    UnsupportedServingConversionError,
} from "./search-add.service.js";
import { servingUnits } from "./search-add.types.js";
import { getRequestDateKey } from "../../utils/task-security.js";

export const searchAddFoodRouter = express.Router();

const servingUnitSchema = z.enum(servingUnits);

const searchAddSchema = z.object({
    query: z.string().trim().min(1).max(100),
    quantity: z.number().positive().optional(),
    servingSize: z.number().positive().optional(),
    servingUnit: servingUnitSchema,
    servingOptionId: z.string().uuid().optional(),
    mealType: z.enum(["breakfast", "lunch", "dinner", "snack"]),
    diaryDate: z.string().date().optional(),
}).refine(
    (data) => data.quantity !== undefined || data.servingSize !== undefined,
    { message: "Quantity is required" }
);

const searchSchema = z.object({
    query: z.string().trim().min(2).max(100),
});

// EAN-8 (8), UPC-A (12), EAN-13 (13), and ITF-14/GTIN-14 (14) are the standard
// retail food barcode lengths. UPC-E codes are expanded to 12 digits by the scanner.
const VALID_BARCODE_LENGTHS = new Set([8, 12, 13, 14]);
const barcodeSchema = z.object({
    barcode: z
        .string()
        .trim()
        .regex(/^\d+$/, "Barcode must contain digits only")
        .refine((value) => VALID_BARCODE_LENGTHS.has(value.length), {
            message: "Barcode must be 8, 12, 13, or 14 digits",
        }),
});

const addSelectedSchema = z.object({
    food: z.discriminatedUnion("source", [
        z.object({
            source: z.literal("open_food_facts"),
            id: z.string().trim().min(4).max(50).regex(/^\d+$/),
        }),
        z.object({
            source: z.literal("food_storage"),
            id: z.string().uuid(),
        }),
    ]),
    quantity: z.number().positive().optional(),
    servingSize: z.number().positive().optional(),
    servingUnit: servingUnitSchema,
    servingOptionId: z.string().uuid().optional(),
    mealType: z.enum(["breakfast", "lunch", "dinner", "snack"]),
    diaryDate: z.string().date(),
}).refine(
    (data) => data.quantity !== undefined || data.servingSize !== undefined,
    { message: "Quantity is required" }
);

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

searchAddFoodRouter.get("/barcode/:barcode", async (req: Request, res: Response) => {
    try {
        const userId = req.userId?.id;
        if (!userId) {
            return res.status(401).json({ success: false, message: "Invalid user" });
        }

        const parsed = barcodeSchema.parse(req.params);
        return res.status(200).json({
            success: true,
            message: "Fetched barcode food",
            data: await lookupFoodByBarcode(userId, parsed.barcode),
        });
    } catch (error) {
        if (error instanceof ZodError) {
            return res.status(400).json({ success: false, message: "Invalid barcode" });
        }

        if (error instanceof FoodNotFoundError) {
            return res.status(404).json({
                success: false,
                message: error.message,
                shouldCreateCustomFood: true,
            });
        }

        console.error("Failed to fetch barcode food:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch barcode food",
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
        // Awarded after the diary write has already committed inside the
        // service, so a failure here must not turn a saved meal into a 500.
        const xpReward = await tryAwardDailyXpReward(
            db,
            userId,
            "meal_log",
            getRequestDateKey(req.headers["x-timezone-offset"])
        );

        return res.status(201).json({
            success: true,
            message: formatXpRewardMessage("Selected food added to diary", xpReward),
            data: result,
            xpReward,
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
        const diaryDate = parsed.diaryDate
            ?? getRequestDateKey(req.headers["x-timezone-offset"]);
        const result = await searchAndAddFoodToDiary(userId, {
            ...parsed,
            diaryDate,
        });
        // Awarded after the diary write has already committed inside the
        // service, so a failure here must not turn a saved meal into a 500.
        const xpReward = await tryAwardDailyXpReward(
            db,
            userId,
            "meal_log",
            getRequestDateKey(req.headers["x-timezone-offset"])
        );
        const message = result.source === "open_food_facts"
            ? "Open Food Facts product saved and added to diary"
            : "Stored food added to diary";

        return res.status(201).json({
            success: true,
            message: formatXpRewardMessage(message, xpReward),
            data: result,
            xpReward,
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
