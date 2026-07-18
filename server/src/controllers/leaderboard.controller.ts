import type { Request, Response } from "express";

import { getLeaderboardSnapshot } from "../services/leaderboard.service.js";

export async function getLeaderboard(req: Request, res: Response) {
    try {
        const currentUserId = req.userId!.id;
        const data = await getLeaderboardSnapshot(currentUserId);

        return res.status(200).json({
            success: true,
            data,
            generatedAt: new Date().toISOString(),
        });
    } catch (error) {
        console.error("Failed to fetch leaderboard:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch leaderboard",
        });
    }
}

