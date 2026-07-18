import { db } from "../db/index.js";
import type { Request, Response } from "express";
import { signupOtps, users } from "../db/schema.js";
import { eq, and, gt, desc } from "drizzle-orm";
import { Resend } from "resend";
import "dotenv/config";
import { generateOtp, hashOtp, otpMatchesHash } from "../utils/otp.js";

const resend = new Resend(process.env.RESEND_API_KEY);

// Minimum gap between OTP emails for one address. Kept just under the client's
// 60s resend timer so the in-app Resend button is never rejected, while still
// blocking rapid re-submits of the same email that would burn the send budget.
const OTP_RESEND_COOLDOWN_MS = 50 * 1000;

export const sendSignupOtp = async (req: Request, res: Response) => {
    try {
        const { email } = req.body;
        if (!email || typeof email !== "string") {
            return res.status(400).json({ success: false, message: "Email is required" });
        }

        const normalizedEmail = email.trim().toLowerCase();

        // Signup already reveals whether an email is taken, so there's no point
        // pretending otherwise here — fail fast before sending a wasted email.
        const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, normalizedEmail));
        if (existing[0]) {
            return res.status(409).json({ success: false, message: "Email already in use" });
        }

        // Per-email resend cooldown: re-submitting the same email (e.g. coming
        // back to the email step) would otherwise send a fresh code every time
        // and quickly exhaust the OTP/email rate-limit budget. Based on the last
        // code actually issued for this address.
        const [latestOtp] = await db
            .select({ createdAt: signupOtps.createdAt })
            .from(signupOtps)
            .where(eq(signupOtps.email, normalizedEmail))
            .orderBy(desc(signupOtps.createdAt))
            .limit(1);

        if (latestOtp) {
            const elapsedMs = Date.now() - latestOtp.createdAt.getTime();
            if (elapsedMs < OTP_RESEND_COOLDOWN_MS) {
                const retryAfterSeconds = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000);
                return res.status(429).json({
                    success: false,
                    message: `Please wait ${retryAfterSeconds}s before requesting another code.`,
                    retryAfterSeconds,
                });
            }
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
                subject: "Verify your email - AuraX",
                html: `
                <div style="font-family:sans-serif;max-width:480px;margin:auto">
                    <h2>Welcome to AuraX</h2>
                    <p>Your email verification code is:</p>
                    <div style="font-size:36px;font-weight:bold;letter-spacing:8px;text-align:center;padding:24px;background:#f4f4f4;border-radius:8px">
                        ${otp}
                    </div>
                    <p style="color:#555;font-size:14px;margin-top:16px">This code expires in <strong>5 minutes</strong>.</p>
                    <p style="color:#888;font-size:13px;margin-top:8px">If you did not try to sign up, please ignore this email.</p>
                </div>
            `,
            }),
            new Promise<{ error: { message: string } }>((resolve) =>
                setTimeout(() => resolve({ error: { message: "Resend request timed out" } }), 10000)
            ),
        ])) as { data?: { id?: string } | null; error?: { message?: string } | null };

        if (sendResult?.error) {
            console.error("Failed to send signup OTP email via Resend:", sendResult.error);
            return res.status(502).json({ success: false, message: "Couldn't send the verification email. Please try again." });
        }

        // Persist the code (and void earlier ones) only after the email was
        // accepted, so a failed send doesn't start the resend cooldown or void a
        // still-valid code the user may already have.
        await db.update(signupOtps)
            .set({ used: true })
            .where(and(eq(signupOtps.email, normalizedEmail), eq(signupOtps.used, false)));
        await db.insert(signupOtps).values({
            email: normalizedEmail,
            otp: hashOtp(normalizedEmail, otp),
            expiresAt,
        });

        return res.status(200).json({ success: true, message: "Verification code sent to your email" });
    } catch (error) {
        console.error("Send signup OTP error:", error);
        return res.status(500).json({ success: false, message: "Failed to send verification code" });
    }
};

/**
 * Validates a signup OTP for the given email and, if valid, marks it used so it
 * can't be replayed. Returns true only for an unused, unexpired, matching code.
 * Shared by the signup controller, which creates the account once this passes.
 */
export const consumeSignupOtp = async (
    email: string,
    otp: string,
    executor: typeof db = db
): Promise<boolean> => {
    const normalizedEmail = email.trim().toLowerCase();
    const now = new Date();

    const [otpRecord] = await executor.select()
        .from(signupOtps)
        .where(
            and(
                eq(signupOtps.email, normalizedEmail),
                eq(signupOtps.used, false),
                gt(signupOtps.expiresAt, now)
            )
        )
        .orderBy(desc(signupOtps.createdAt))
        .limit(1)
        .for("update");

    if (!otpRecord || otpRecord.attempts >= 5) {
        return false;
    }

    const matches = otpMatchesHash(normalizedEmail, String(otp), otpRecord.otp);
    const attempts = otpRecord.attempts + 1;
    await executor.update(signupOtps)
        .set({
            attempts,
            used: matches || attempts >= 5,
        })
        .where(and(eq(signupOtps.id, otpRecord.id), eq(signupOtps.used, false)));

    return matches;
};
