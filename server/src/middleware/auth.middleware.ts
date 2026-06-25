import jwt from "jsonwebtoken"
import type { Request, Response, NextFunction } from "express"


export const authmiddleware = (req: Request, res: Response, next: NextFunction) => {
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
            req.userId = { id: decoded.id }
            next();
        }
    } catch (error) {
       return  res.status(401).json({
            success: false,
            message:"Invalid users"
        })
    }
}
