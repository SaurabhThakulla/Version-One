import { db } from "../db/index.js";
import type { Request, Response } from "express";
import { users } from "../db/schema.js";
import { eq } from "drizzle-orm";
import jwt from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import "dotenv/config";

const googleClient = new OAuth2Client();

function issueToken(user: { id: string; email: string; role: string }) {
    return jwt.sign(
        { email: user.email, id: user.id, role: user.role },
        process.env.JWT_SECRET as string,
        { expiresIn: "60m" }
    );
}

async function getGoogleUserInfo(idToken?: string, accessToken?: string): Promise<{ sub: string; email: string; name: string | undefined } | null> {
    if (idToken) {
        // Used by @react-native-google-signin/google-signin and web
        const clientId = process.env.GOOGLE_CLIENT_ID;
        if (!clientId) return null;
        try {
            const ticket = await googleClient.verifyIdToken({ idToken, audience: clientId });
            const payload = ticket.getPayload();
            if (!payload?.sub || !payload.email) return null;
            return { sub: payload.sub, email: payload.email, name: payload.name };
        } catch {
            return null;
        }
    }

    if (accessToken) {
        // Used by expo-auth-session (returns OAuth access token, not ID token)
        const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
            headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!res.ok) return null;
        const data = await res.json() as { sub?: string; email?: string; name?: string; error?: unknown };
        if (!data.sub || !data.email) return null;
        return { sub: data.sub, email: data.email, name: data.name };
    }

    return null;
}

export const googleLogin = async (req: Request, res: Response) => {
    try {
        const { idToken, accessToken } = req.body;
        if (!idToken && !accessToken) {
            return res.status(400).json({ success: false, message: "idToken or accessToken is required" });
        }

        const googleUser = await getGoogleUserInfo(idToken, accessToken);
        if (!googleUser) {
            return res.status(401).json({ success: false, message: "Invalid Google token" });
        }

        const { sub: googleId, email, name } = googleUser;
        const normalizedEmail = email.trim().toLowerCase();

        // Find by googleId first, then fall back to email to link existing accounts
        let user = (await db.select().from(users).where(eq(users.googleId, googleId)))[0];

        if (!user) {
            const byEmail = (await db.select().from(users).where(eq(users.email, normalizedEmail)))[0];
            if (byEmail) {
                await db.update(users).set({ googleId }).where(eq(users.id, byEmail.id));
                user = { ...byEmail, googleId };
            } else {
                const inserted = await db.insert(users).values({
                    username: name ?? normalizedEmail.split("@")[0] ?? normalizedEmail,
                    email: normalizedEmail,
                    googleId,
                    lastLoginAt: new Date(),
                }).returning();
                const created = inserted[0];
                if (!created) throw new Error("Failed to create user");
                user = created;
            }
        }

        await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));

        return res.status(200).json({
            success: true,
            token: issueToken(user),
            user: { id: user.id, username: user.username, email: user.email, role: user.role },
            message: "Login successful",
        });
    } catch (error) {
        console.error("Google login error:", error);
        return res.status(500).json({ success: false, message: "Google login failed" });
    }
};

export const facebookLogin = async (req: Request, res: Response) => {
    try {
        const { accessToken } = req.body;
        if (!accessToken) {
            return res.status(400).json({ success: false, message: "accessToken is required" });
        }

        const url = `https://graph.facebook.com/me?fields=id,name,email&access_token=${encodeURIComponent(String(accessToken))}`;
        const fbRes = await fetch(url);
        const fbData = await fbRes.json() as { id?: string; name?: string; email?: string; error?: { message: string } };

        if (!fbRes.ok || fbData.error || !fbData.id) {
            return res.status(401).json({ success: false, message: "Invalid Facebook token" });
        }

        const facebookId = fbData.id;
        const name = fbData.name;
        const normalizedEmail = fbData.email ? fbData.email.trim().toLowerCase() : null;

        let user = (await db.select().from(users).where(eq(users.facebookId, facebookId)))[0];

        if (!user) {
            if (normalizedEmail) {
                const byEmail = (await db.select().from(users).where(eq(users.email, normalizedEmail)))[0];
                if (byEmail) {
                    await db.update(users).set({ facebookId }).where(eq(users.id, byEmail.id));
                    user = { ...byEmail, facebookId };
                }
            }

            if (!user) {
                // Use placeholder when Facebook doesn't return an email
                const emailToUse = normalizedEmail ?? `fb_${facebookId}@noemail.aurax.fit`;
                const inserted = await db.insert(users).values({
                    username: name ?? `user_${facebookId}`,
                    email: emailToUse,
                    facebookId,
                    lastLoginAt: new Date(),
                }).returning();
                const created = inserted[0];
                if (!created) throw new Error("Failed to create user");
                user = created;
            }
        }

        await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));

        return res.status(200).json({
            success: true,
            token: issueToken(user),
            user: { id: user.id, username: user.username, email: user.email, role: user.role },
            message: "Login successful",
        });
    } catch (error) {
        console.error("Facebook login error:", error);
        return res.status(500).json({ success: false, message: "Facebook login failed" });
    }
};
