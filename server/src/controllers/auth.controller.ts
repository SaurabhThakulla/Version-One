import { db } from "../db/index.js";
import type { Request, Response } from "express";
import { users } from "../db/schema.js";
import { eq } from "drizzle-orm";
import { ZodError } from "zod";
import { loginSchema, refreshTokenSchema, signupSchema } from "../utils/zod.js";
import { consumeSignupOtp } from "./auth-signup-otp.controller.js";
import bcrypt from "bcryptjs";
import "dotenv/config";
import { issueAuthTokens, verifyRefreshToken } from "../services/auth-token.service.js";

const getFieldErrors = (error: ZodError) => {
    const fieldErrors: Record<string, string> = {};

    for (const issue of error.issues) {
        const field = String(issue.path[0] ?? "form");
        fieldErrors[field] ??= issue.message;
    }

    return fieldErrors;
};

const validationResponse = (res: Response, error: ZodError) =>
    res.status(400).json({
        success: false,
        message: "Invalid input",
        fieldErrors: getFieldErrors(error),
    });

export const signup = async (req: Request, res: Response) => {
    try {
        const parsed = signupSchema.safeParse(req.body);
        if (!parsed.success) {
            return validationResponse(res, parsed.error);
        }

        const { username, email, password } = parsed.data;
        const otp = req.body?.otp;
        if (!otp || typeof otp !== "string") {
            return res.status(400).json({
                success: false,
                message: "Verification code is required",
                fieldErrors: { otp: "Verification code is required" },
            });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const search = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
        const foundUser = search[0];
        if (foundUser) {
            return res.status(409).json({
                success: false,
                message: "Email already in use",
                fieldErrors: { email: "Email already in use" },
            });
        }

        const hashpassword = await bcrypt.hash(password, 10);
        const user = await db.transaction(async (tx) => {
            const otpValid = await consumeSignupOtp(normalizedEmail, otp, tx as unknown as typeof db);
            if (!otpValid) {
                return null;
            }

            const newUser = await tx.insert(users).values({
                username,
                email: normalizedEmail,
                password: hashpassword,
                lastLoginAt: new Date(),
                lastActiveAt: new Date(),
            }).returning();

            const createdUser = newUser[0];

            if (!createdUser) {
                throw new Error("failed to create the user");
            }

            return createdUser;
        });

        if (!user) {
            return res.status(400).json({
                success: false,
                message: "Invalid or expired verification code",
                fieldErrors: { otp: "Invalid or expired verification code" },
            });
        }

        const authTokens = issueAuthTokens(user);
        return res.status(201).json({
            success: true,
            ...authTokens,
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                role: user.role,
            },
            onboardingCompleted: false,
            message: `${username} has been created`,
        });
    } catch (error) {
        console.error("Failed to create user:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to create the user",
        });
    }
};

export const login = async (req: Request, res: Response) => {
    try {
        const parsed = loginSchema.safeParse(req.body);
        if (!parsed.success) {
            return validationResponse(res, parsed.error);
        }

        const { email, password } = parsed.data;
        const normalizedEmail = email.trim().toLowerCase();
        const user = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
        const founduser = user[0];
        if (!founduser) {
            return res.status(401).json({
                success: false,
                message: "Email or password is wrong",
            });
        }
        if (!founduser.password) {
            return res.status(401).json({
                success: false,
                message: "This account uses social login. Please sign in with Google or Facebook.",
            });
        }
        const isPasswordValid = await bcrypt.compare(password, founduser.password);
        if (!isPasswordValid) {
            return res.status(401).json({
                success: false,
                message: "Email or password is wrong",
            });
        }

        await db
            .update(users)
            .set({ lastLoginAt: new Date(), lastActiveAt: new Date() })
            .where(eq(users.id, founduser.id));

        const authTokens = issueAuthTokens(founduser);
        return res.status(200).json({
            success: true,
            ...authTokens,
            user: {
                id: founduser.id,
                username: founduser.username,
                email: founduser.email,
                role: founduser.role,
            },
            onboardingCompleted: founduser.onboardingCompleted,
            message: "Login successful",
        });
    } catch (error) {
        console.error("Failed to login:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to login",
        });
    }
};

export const completeOnboarding = async (req: Request, res: Response) => {
    try {
        const userId = req.userId?.id;
        if (!userId) {
            return res.status(401).json({ success: false, message: "Unauthorized" });
        }
        await db.update(users).set({ onboardingCompleted: true }).where(eq(users.id, userId));
        return res.status(200).json({ success: true });
    } catch (error) {
        console.error("Failed to complete onboarding:", error);
        return res.status(500).json({ success: false, message: "Failed to complete onboarding" });
    }
};

export const refreshAuth = async (req: Request, res: Response) => {
    try {
        const parsed = refreshTokenSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({
                success: false,
                message: "Refresh token is required",
            });
        }

        let refreshPayload;
        try {
            refreshPayload = verifyRefreshToken(parsed.data.refreshToken);
        } catch {
            return res.status(401).json({
                success: false,
                message: "Invalid or expired refresh token",
            });
        }

        const user = (await db.select().from(users).where(eq(users.id, refreshPayload.id)).limit(1))[0];
        if (!user || user.tokenVersion !== refreshPayload.tokenVersion) {
            return res.status(401).json({
                success: false,
                message: "Invalid refresh token",
            });
        }

        const authTokens = issueAuthTokens(user);
        return res.status(200).json({
            success: true,
            ...authTokens,
            message: "Token refreshed",
        });
    } catch (error) {
        console.error("Failed to refresh auth token:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to refresh token",
        });
    }
};
