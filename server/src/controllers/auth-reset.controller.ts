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
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

        await db.insert(passwordResetOtps).values({ email: normalizedEmail, otp, expiresAt });

        if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL) {
            console.error("Resend is not configured: RESEND_API_KEY/RESEND_FROM_EMAIL missing");
            return res.status(500).json({ success: false, message: "Email service is not configured" });
        }

        // Race the send against a hard timeout so a hung/blocked outbound
        // request can't stall the response (and silently drop the email).
        const sendResult = (await Promise.race([
            resend.emails.send({
                from: process.env.RESEND_FROM_EMAIL,
                to: normalizedEmail,
                subject: "Your reset password OTP - AuraX",
                html: `
                <div style="font-family:sans-serif;max-width:480px;margin:auto">
                    <h2>Reset your password</h2>
                    <p>Your reset password OTP is:</p>
                    <div style="font-size:36px;font-weight:bold;letter-spacing:8px;text-align:center;padding:24px;background:#f4f4f4;border-radius:8px">
                        ${otp}
                    </div>
                    <p style="color:#555;font-size:14px;margin-top:16px">This code expires in <strong>5 minutes</strong>.</p>
                    <p style="color:#888;font-size:13px;margin-top:8px">If you did not request this, please ignore this email.</p>
                </div>
            `,
            }),
            new Promise<{ error: { message: string } }>((resolve) =>
                setTimeout(() => resolve({ error: { message: "Resend request timed out" } }), 10000)
            ),
        ])) as { data?: { id?: string } | null; error?: { message?: string } | null };

        if (sendResult?.error) {
            console.error("Failed to send OTP email via Resend:", sendResult.error);
            return res.status(502).json({ success: false, message: "Couldn't send the OTP email. Please try again." });
        }

        console.log(`OTP email accepted by Resend (id: ${sendResult?.data?.id}) for ${normalizedEmail}`);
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
