import type { NextFunction, Request, Response } from "express";
import { eq } from "drizzle-orm";

import { db } from "../db/index.js";
import { users } from "../db/schema.js";

export const requireAdmin = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const userId = req.userId?.id;
        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }

        const [user] = await db
            .select({ role: users.role })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found",
            });
        }

        if (user.role !== "admin") {
            return res.status(403).json({
                success: false,
                message: "Admin access required",
            });
        }

        next();
    } catch (error) {
        console.error("Failed to authorize admin request:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to authorize request",
        });
    }
};

// Gates a route to paying members: premium subscribers and admins only.
// Freemium (free) users receive a 403.
export const requirePremiumOrAdmin = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const userId = req.userId?.id;
        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }

        const [user] = await db
            .select({ role: users.role })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found",
            });
        }

        if (user.role !== "premium" && user.role !== "admin") {
            return res.status(403).json({
                success: false,
                message: "This feature is available to premium members only",
            });
        }

        next();
    } catch (error) {
        console.error("Failed to authorize premium request:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to authorize request",
        });
    }
};
