import { db } from "../db/index.js";
import type { Request, Response } from "express";
import { passwordResetOtps, users } from "../db/schema.js";
import { eq, and, gt } from "drizzle-orm";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { Resend } from "resend";
import "dotenv/config";

const resend = new Resend(process.env.RESEND_API_KEY);

function generateOtp(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
}

export const forgotPassword = async (req: Request, res: Response) => {
    try {
        const { email } = req.body;
        if (!email || typeof email !== "string") {
            return res.status(400).json({ success: false, message: "Email is required" });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const userResult = await db.select({ id: users.id }).from(users).where(eq(users.email, normalizedEmail));

        // Always return the same response to prevent email enumeration
        if (!userResult[0]) {
            return res.status(200).json({ success: true, message: "If your email is registered, you will receive an OTP shortly" });
        }

        // Invalidate any existing active OTPs for this email
        await db.update(passwordResetOtps)
            .set({ used: true })
            .where(and(eq(passwordResetOtps.email, normalizedEmail), eq(passwordResetOtps.used, false)));

        const otp = generateOtp();
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

        await db.insert(passwordResetOtps).values({ email: normalizedEmail, otp, expiresAt });

        await resend.emails.send({
            from: process.env.RESEND_FROM_EMAIL as string,
            to: normalizedEmail,
            subject: "Password Reset OTP - AuraX",
            html: `
                <div style="font-family:sans-serif;max-width:480px;margin:auto">
                    <h2>Password Reset</h2>
                    <p>Use the OTP below to reset your password. It expires in <strong>10 minutes</strong>.</p>
                    <div style="font-size:36px;font-weight:bold;letter-spacing:8px;text-align:center;padding:24px;background:#f4f4f4;border-radius:8px">
                        ${otp}
                    </div>
                    <p style="color:#888;font-size:13px;margin-top:16px">If you did not request this, please ignore this email.</p>
                </div>
            `,
        });

        return res.status(200).json({ success: true, message: "If your email is registered, you will receive an OTP shortly" });
    } catch (error) {
        console.error("Forgot password error:", error);
        return res.status(500).json({ success: false, message: "Failed to process request" });
    }
};

export const verifyOtp = async (req: Request, res: Response) => {
    try {
        const { email, otp } = req.body;
        if (!email || !otp) {
            return res.status(400).json({ success: false, message: "Email and OTP are required" });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const now = new Date();

        const otpRecord = await db.select()
            .from(passwordResetOtps)
            .where(
                and(
                    eq(passwordResetOtps.email, normalizedEmail),
                    eq(passwordResetOtps.otp, String(otp)),
                    eq(passwordResetOtps.used, false),
                    gt(passwordResetOtps.expiresAt, now)
                )
            );

        if (!otpRecord[0]) {
            return res.status(400).json({ success: false, message: "Invalid or expired OTP" });
        }

        await db.update(passwordResetOtps)
            .set({ used: true })
            .where(eq(passwordResetOtps.id, otpRecord[0].id));

        // Short-lived token that authorizes the password reset step
        const resetToken = jwt.sign(
            { email: normalizedEmail, purpose: "password_reset" },
            process.env.JWT_SECRET as string,
            { expiresIn: "15m" }
        );

        return res.status(200).json({ success: true, resetToken, message: "OTP verified successfully" });
    } catch (error) {
        console.error("Verify OTP error:", error);
        return res.status(500).json({ success: false, message: "Failed to verify OTP" });
    }
};

export const resetPassword = async (req: Request, res: Response) => {
    try {
        const { resetToken, newPassword } = req.body;
        if (!resetToken || !newPassword) {
            return res.status(400).json({ success: false, message: "Reset token and new password are required" });
        }

        if (typeof newPassword !== "string" || newPassword.length < 8) {
            return res.status(400).json({ success: false, message: "Password must be at least 8 characters" });
        }

        let decoded: { email: string; purpose: string };
        try {
            decoded = jwt.verify(resetToken, process.env.JWT_SECRET as string) as typeof decoded;
        } catch {
            return res.status(400).json({ success: false, message: "Invalid or expired reset token" });
        }

        if (decoded.purpose !== "password_reset" || !decoded.email) {
            return res.status(400).json({ success: false, message: "Invalid reset token" });
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        await db.update(users)
            .set({ password: hashedPassword })
            .where(eq(users.email, decoded.email));

        return res.status(200).json({ success: true, message: "Password reset successfully" });
    } catch (error) {
        console.error("Reset password error:", error);
        return res.status(500).json({ success: false, message: "Failed to reset password" });
    }
};
