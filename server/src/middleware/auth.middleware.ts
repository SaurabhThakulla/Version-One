import jwt from "jsonwebtoken"
import type { Request, Response, NextFunction } from "express"
import { and, eq, isNull, lt, or } from "drizzle-orm"

import { db } from "../db/index.js"
import { users } from "../db/schema.js"

const ACTIVITY_UPDATE_INTERVAL_MS = 5 * 60 * 1000;
const lastActivityUpdateByUser = new Map<string, number>();

const scheduleActivityUpdate = (userId: string) => {
    const now = Date.now();
    const lastScheduledAt = lastActivityUpdateByUser.get(userId) ?? 0;
    if (now - lastScheduledAt < ACTIVITY_UPDATE_INTERVAL_MS) return;

    lastActivityUpdateByUser.set(userId, now);
    const activityCutoff = new Date(now - ACTIVITY_UPDATE_INTERVAL_MS);

    // Keep authentication latency independent of activity analytics writes.
    void db
        .update(users)
        .set({ lastActiveAt: new Date(now) })
        .where(and(
            eq(users.id, userId),
            or(
                isNull(users.lastActiveAt),
                lt(users.lastActiveAt, activityCutoff)
            )
        ))
        .catch((activityError) => {
            lastActivityUpdateByUser.delete(userId);
            console.error("Failed to update user API activity:", activityError);
        });

    if (lastActivityUpdateByUser.size > 10_000) {
        for (const [cachedUserId, updatedAt] of lastActivityUpdateByUser) {
            if (now - updatedAt >= ACTIVITY_UPDATE_INTERVAL_MS) {
                lastActivityUpdateByUser.delete(cachedUserId);
            }
        }
    }
};


export const authmiddleware = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const authorization = req.headers.authorization;
        const [scheme, token] = authorization?.trim().split(/\s+/) ?? [];

        if (scheme?.toLowerCase() !== "bearer") {
            return res.status(401).json({
                success: false,
                message: "Invalid users"
            })
        }

        if (!token) {
           return res.status(401).json({
                success: false,
                message: "Invalid users"
            })
        }
        else {
            const secret = process.env.JWT_SECRET
            if (!secret) {
                return res.status(500).json({ success: false, message: "Secret not configured" })
            }
            const decoded = jwt.verify(token, secret)
            if (
                typeof decoded === "string" ||
                typeof decoded.id !== "string" ||
                !decoded.id ||
                // Refresh tokens are signed with the same secret when JWT_REFRESH_SECRET
                // is unset; never accept one as an access/bearer credential.
                decoded.type === "refresh"
            ) {
                return res.status(401).json({ success: false, message: "Invalid token" })
            }

            // A correctly signed token can outlive its user after an account
            // deletion or a development database reset. Reject that stale
            // session at the authentication boundary before downstream writes
            // can fail their user_id foreign-key constraints.
            const [authenticatedUser] = await db
                .select({
                    id: users.id,
                    role: users.role,
                    tokenVersion: users.tokenVersion,
                })
                .from(users)
                .where(eq(users.id, decoded.id))
                .limit(1);

            if (!authenticatedUser) {
                lastActivityUpdateByUser.delete(decoded.id);
                return res.status(401).json({
                    success: false,
                    message: "User account no longer exists",
                });
            }

            const tokenVersion = typeof decoded.tokenVersion === "number"
                ? decoded.tokenVersion
                : 0;
            if (tokenVersion !== authenticatedUser.tokenVersion) {
                return res.status(401).json({
                    success: false,
                    message: "Session has been revoked",
                });
            }

            req.userId = { id: decoded.id, role: authenticatedUser.role }
            scheduleActivityUpdate(decoded.id);
            next();
        }
    } catch (error) {
       return  res.status(401).json({
            success: false,
            message:"Invalid users"
        })
    }
}
