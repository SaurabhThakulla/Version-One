import { db } from "../db/index.js";
import type { Request, Response } from "express";
import { passwordResetGrants, passwordResetOtps, users } from "../db/schema.js";
import { eq, and, gt, desc, isNull, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { Resend } from "resend";
import "dotenv/config";
import { createHash, randomBytes } from "node:crypto";
import { generateOtp, hashOtp, otpMatchesHash } from "../utils/otp.js";

const resend = new Resend(process.env.RESEND_API_KEY);

// Minimum gap between reset OTP emails for one address. Kept just under the
// client's 60s resend timer so the in-app Resend button is never silently
// skipped, while blocking rapid re-submits that would burn the send budget.
const OTP_RESEND_COOLDOWN_MS = 50 * 1000;

const hashOpaqueToken = (token: string) =>
    createHash("sha256").update(token).digest("hex");

export const forgotPassword = async (req: Request, res: Response) => {
    try {
        const { email } = req.body;
        if (!email || typeof email !== "string" || email.length > 320) {
            return res.status(400).json({ success: false, message: "Email is required" });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const userResult = await db.select({ id: users.id }).from(users).where(eq(users.email, normalizedEmail));

        // Always return the same response to prevent email enumeration
        if (!userResult[0]) {
            return res.status(200).json({ success: true, message: "If your email is registered, you will receive an OTP shortly" });
        }

        // Per-email resend cooldown. When a code was issued recently, silently
        // skip the send and return the SAME generic response as every other
        // path — so this never reveals the cooldown (or that the email exists)
        // while still stopping rapid re-submits from burning the send budget.
        const [latestOtp] = await db
            .select({ createdAt: passwordResetOtps.createdAt })
            .from(passwordResetOtps)
            .where(eq(passwordResetOtps.email, normalizedEmail))
            .orderBy(desc(passwordResetOtps.createdAt))
            .limit(1);

        if (latestOtp && Date.now() - latestOtp.createdAt.getTime() < OTP_RESEND_COOLDOWN_MS) {
            return res.status(200).json({ success: true, message: "If your email is registered, you will receive an OTP shortly" });
        }

        if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL) {
            console.error("Resend is not configured: RESEND_API_KEY/RESEND_FROM_EMAIL missing");
            return res.status(500).json({ success: false, message: "Email service is not configured" });
        }

        const otp = generateOtp();
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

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

        // Persist the code (and void earlier ones) only after the email was
        // accepted, so a failed send doesn't start the cooldown or void a
        // still-valid code the user may already have.
        await db.update(passwordResetOtps)
            .set({ used: true })
            .where(and(eq(passwordResetOtps.email, normalizedEmail), eq(passwordResetOtps.used, false)));
        await db.insert(passwordResetOtps).values({
            email: normalizedEmail,
            otp: hashOtp(normalizedEmail, otp),
            expiresAt,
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
        if (
            typeof email !== "string" ||
            email.length === 0 ||
            email.length > 320 ||
            typeof otp !== "string" ||
            !/^\d{6}$/.test(otp)
        ) {
            return res.status(400).json({ success: false, message: "Email and OTP are required" });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const rawResetToken = randomBytes(32).toString("base64url");
        const tokenHash = hashOpaqueToken(rawResetToken);
        const resetToken = await db.transaction(async (tx) => {
            const [otpRecord] = await tx
                .select()
                .from(passwordResetOtps)
                .where(and(
                    eq(passwordResetOtps.email, normalizedEmail),
                    eq(passwordResetOtps.used, false),
                    gt(passwordResetOtps.expiresAt, new Date())
                ))
                .orderBy(desc(passwordResetOtps.createdAt))
                .limit(1)
                .for("update");

            if (!otpRecord || otpRecord.attempts >= 5) {
                return null;
            }

            const matches = otpMatchesHash(normalizedEmail, String(otp), otpRecord.otp);
            const attempts = otpRecord.attempts + 1;
            await tx
                .update(passwordResetOtps)
                .set({ attempts, used: matches || attempts >= 5 })
                .where(and(
                    eq(passwordResetOtps.id, otpRecord.id),
                    eq(passwordResetOtps.used, false)
                ));

            if (!matches) {
                return null;
            }

            const [user] = await tx
                .select({ id: users.id })
                .from(users)
                .where(eq(users.email, normalizedEmail))
                .limit(1);
            if (!user) {
                return null;
            }

            await tx.insert(passwordResetGrants).values({
                userId: user.id,
                tokenHash,
                expiresAt: new Date(Date.now() + 15 * 60 * 1000),
            });

            return rawResetToken;
        });

        if (!resetToken) {
            return res.status(400).json({ success: false, message: "Invalid or expired OTP" });
        }

        return res.status(200).json({ success: true, resetToken, message: "OTP verified successfully" });
    } catch (error) {
        console.error("Verify OTP error:", error);
        return res.status(500).json({ success: false, message: "Failed to verify OTP" });
    }
};

export const resetPassword = async (req: Request, res: Response) => {
    try {
        const { resetToken, newPassword } = req.body;
        if (
            typeof resetToken !== "string" ||
            !/^[A-Za-z0-9_-]{43}$/.test(resetToken) ||
            typeof newPassword !== "string"
        ) {
            return res.status(400).json({ success: false, message: "Reset token and new password are required" });
        }

        if (newPassword.length < 8 || Buffer.byteLength(newPassword, "utf8") > 72) {
            return res.status(400).json({
                success: false,
                message: "Password must be 8 to 72 bytes",
            });
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        const resetApplied = await db.transaction(async (tx) => {
            const [grant] = await tx
                .update(passwordResetGrants)
                .set({ consumedAt: new Date() })
                .where(and(
                    eq(passwordResetGrants.tokenHash, hashOpaqueToken(resetToken)),
                    isNull(passwordResetGrants.consumedAt),
                    gt(passwordResetGrants.expiresAt, new Date())
                ))
                .returning({ userId: passwordResetGrants.userId });

            if (!grant) {
                return false;
            }

            const [updatedUser] = await tx
                .update(users)
                .set({
                    password: hashedPassword,
                    tokenVersion: sql`${users.tokenVersion} + 1`,
                })
                .where(eq(users.id, grant.userId))
                .returning({ id: users.id });

            return Boolean(updatedUser);
        });

        if (!resetApplied) {
            return res.status(400).json({ success: false, message: "Invalid or expired reset token" });
        }

        return res.status(200).json({ success: true, message: "Password reset successfully" });
    } catch (error) {
        console.error("Reset password error:", error);
        return res.status(500).json({ success: false, message: "Failed to reset password" });
    }
};
