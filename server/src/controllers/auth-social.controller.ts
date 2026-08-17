import { db } from "../db/index.js";
import type { Request, Response } from "express";
import { oauthLoginCodes, users } from "../db/schema.js";
import { and, eq, gt, isNull } from "drizzle-orm";
import jwt from "jsonwebtoken";
import { createHash, randomBytes } from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import "dotenv/config";
import { issueAuthTokens } from "../services/auth-token.service.js";
import {
    appendOAuthReturnParams,
    isAllowedOAuthReturnUrl,
    normalizeOAuthReturnUrl,
    renderOAuthRedirectPage,
} from "../utils/oauth-return-url.js";

const googleClient = new OAuth2Client();

type GoogleProfile = { sub: string; email: string; name: string | undefined };
type AppUser = { id: string; username: string; email: string; role: string; tokenVersion: number; onboardingCompleted: boolean };

// Find-or-create the app user for a verified Google profile, then return the
// public user shape. Shared by the POST token endpoint and the browser code flow.
async function upsertGoogleUser({ sub: googleId, email, name }: GoogleProfile): Promise<AppUser> {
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
                lastActiveAt: new Date(),
            }).returning();
            const created = inserted[0];
            if (!created) throw new Error("Failed to create user");
            user = created;
        }
    }

    await db.update(users).set({ lastLoginAt: new Date(), lastActiveAt: new Date() }).where(eq(users.id, user.id));

    return { id: user.id, username: user.username, email: user.email, role: user.role, tokenVersion: user.tokenVersion, onboardingCompleted: user.onboardingCompleted };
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
            signal: AbortSignal.timeout(8000),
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

        const user = await upsertGoogleUser(googleUser);
        const authTokens = issueAuthTokens(user);

        return res.status(200).json({
            success: true,
            ...authTokens,
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                role: user.role,
                onboardingCompleted: user.onboardingCompleted,
            },
            onboardingCompleted: user.onboardingCompleted,
            message: "Login successful",
        });
    } catch (error) {
        console.error("Google login error:", error);
        return res.status(500).json({ success: false, message: "Google login failed" });
    }
};

// =====================================================
// Browser-based Google sign-in (server-side OAuth 2.0 Authorization Code flow)
//
// The mobile app opens the system browser at /auth/google/start. Google only
// ever redirects to GOOGLE_OAUTH_REDIRECT_URI (an https URL it can validate),
// so this works in Expo Go and standalone builds alike. After exchanging the
// code we issue our own JWT and hand it back to the app via its deep link
// (exp://Ã¢â‚¬Â¦ in Expo Go, aurax://Ã¢â‚¬Â¦ in a dev/standalone build).
// =====================================================

const GOOGLE_OAUTH_CLIENT_ID = process.env.GOOGLE_CLIENT_ID?.trim() || "";
const GOOGLE_OAUTH_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET?.trim() || "";
const GOOGLE_OAUTH_REDIRECT_URI =
    process.env.GOOGLE_CALLBACK_URL?.trim() ||
    process.env.GOOGLE_OAUTH_REDIRECT_URI?.trim() ||
    "";
const WEB_OAUTH_RETURN_URL = new URL(
    "/auth/google/callback",
    process.env.DASHBOARD_URL?.trim() || process.env.FRONTEND_URL?.trim() || "https://dashboard.aurax.fit"
).toString();

const allowedReturnUrls = new Set(
    [
        WEB_OAUTH_RETURN_URL,
        "aurax://auth/google/callback",
        ...(process.env.OAUTH_ALLOWED_RETURN_URLS?.split(",") ?? []),
    ]
        .map((value) => normalizeOAuthReturnUrl(value.trim()))
        .filter((value): value is string => Boolean(value))
);

const isAllowedReturnUrl = (url: string) =>
    isAllowedOAuthReturnUrl(url, allowedReturnUrls);

// Custom schemes (exp://, aurax://) aren't reliably followed by a bare 302, so
// bounce through a no-script HTML redirect page.
function redirectToApp(res: Response, url: string) {
    res.set({
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
    });
    return res.send(renderOAuthRedirectPage(url));
}

const hashLoginCode = (code: string) =>
    createHash("sha256").update(code).digest("hex");

export const googleWebAuthStart = (req: Request, res: Response) => {
    if (!GOOGLE_OAUTH_CLIENT_ID || !GOOGLE_OAUTH_CLIENT_SECRET || !GOOGLE_OAUTH_REDIRECT_URI) {
        return res.status(500).send("Google OAuth is not configured on the server.");
    }

    // Two sites start this flow now -- the dashboard and the main aurax.fit
    // site, which has its own sign-in since a session cannot cross origins.
    // The caller says where it wants to come back to, and it is checked against
    // the same allowlist the callback enforces: an unvalidated return target
    // here would turn this endpoint into an open redirect that hands out a
    // login code.
    const requestedReturn = normalizeOAuthReturnUrl(
        String(req.query.return ?? "").trim()
    );
    const returnUrl =
        requestedReturn && isAllowedReturnUrl(requestedReturn)
            ? requestedReturn
            : WEB_OAUTH_RETURN_URL;

    const state = jwt.sign(
        { returnUrl, source: "web" },
        process.env.JWT_SECRET as string,
        { expiresIn: "10m" }
    );

    const client = new OAuth2Client({
        clientId: GOOGLE_OAUTH_CLIENT_ID,
        clientSecret: GOOGLE_OAUTH_CLIENT_SECRET,
        redirectUri: GOOGLE_OAUTH_REDIRECT_URI,
    });
    const authUrl = client.generateAuthUrl({
        scope: ["openid", "email", "profile"],
        prompt: "select_account",
        state,
    });

    return res.redirect(authUrl);
};
export const googleAuthStart = (req: Request, res: Response) => {
    const returnUrl = String(req.query.return_url ?? "");
    if (!returnUrl || !isAllowedReturnUrl(returnUrl)) {
        return res.status(400).send("Invalid or missing return_url.");
    }
    if (!GOOGLE_OAUTH_CLIENT_ID || !GOOGLE_OAUTH_CLIENT_SECRET || !GOOGLE_OAUTH_REDIRECT_URI) {
        return res.status(500).send("Google OAuth is not configured on the server.");
    }

    // Sign the return target into the state so the callback can trust it.
    const state = jwt.sign({ returnUrl }, process.env.JWT_SECRET as string, { expiresIn: "10m" });

    const client = new OAuth2Client({
        clientId: GOOGLE_OAUTH_CLIENT_ID,
        clientSecret: GOOGLE_OAUTH_CLIENT_SECRET,
        redirectUri: GOOGLE_OAUTH_REDIRECT_URI,
    });
    const authUrl = client.generateAuthUrl({
        scope: ["openid", "email", "profile"],
        prompt: "select_account",
        state,
    });

    return res.redirect(authUrl);
};

export const googleAuthCallback = async (req: Request, res: Response) => {
    const code = String(req.query.code ?? "");
    const stateRaw = String(req.query.state ?? "");
    const googleError = req.query.error ? String(req.query.error) : "";

    // Recover the return target from the signed state before anything else, so
    // even errors can be reported back inside the app.
    let returnUrl = "";
    try {
        const decoded = jwt.verify(stateRaw, process.env.JWT_SECRET as string) as { returnUrl?: string };
        returnUrl = decoded.returnUrl ?? "";
    } catch {
        return res.status(400).send("Sign-in session expired or invalid. Please try again.");
    }
    if (!isAllowedReturnUrl(returnUrl)) {
        return res.status(400).send("Invalid return target.");
    }

    if (googleError) {
        return redirectToApp(res, appendOAuthReturnParams(returnUrl, { error: googleError }));
    }
    if (!code) {
        return redirectToApp(res, appendOAuthReturnParams(returnUrl, { error: "missing_code" }));
    }

    try {
        const client = new OAuth2Client({
            clientId: GOOGLE_OAUTH_CLIENT_ID,
            clientSecret: GOOGLE_OAUTH_CLIENT_SECRET,
            redirectUri: GOOGLE_OAUTH_REDIRECT_URI,
        });
        const { tokens } = await client.getToken(code);
        if (!tokens.id_token) {
            return redirectToApp(res, appendOAuthReturnParams(returnUrl, { error: "no_id_token" }));
        }

        const ticket = await client.verifyIdToken({
            idToken: tokens.id_token,
            audience: GOOGLE_OAUTH_CLIENT_ID,
        });
        const payload = ticket.getPayload();
        if (!payload?.sub || !payload.email) {
            return redirectToApp(res, appendOAuthReturnParams(returnUrl, { error: "invalid_profile" }));
        }

        const user = await upsertGoogleUser({ sub: payload.sub, email: payload.email, name: payload.name });
        const loginCode = randomBytes(32).toString("base64url");
        await db.insert(oauthLoginCodes).values({
            userId: user.id,
            codeHash: hashLoginCode(loginCode),
            expiresAt: new Date(Date.now() + 2 * 60 * 1000),
        });

        return redirectToApp(res, appendOAuthReturnParams(returnUrl, { code: loginCode }));
    } catch (error) {
        console.error("Google callback error:", error);
        return redirectToApp(res, appendOAuthReturnParams(returnUrl, { error: "google_auth_failed" }));
    }
};

export const exchangeGoogleLoginCode = async (req: Request, res: Response) => {
    const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
    if (!/^[A-Za-z0-9_-]{43}$/.test(code)) {
        return res.status(400).json({ success: false, message: "Invalid login code" });
    }

    try {
        const userId = await db.transaction(async (tx) => {
            const [consumed] = await tx
                .update(oauthLoginCodes)
                .set({ consumedAt: new Date() })
                .where(and(
                    eq(oauthLoginCodes.codeHash, hashLoginCode(code)),
                    isNull(oauthLoginCodes.consumedAt),
                    gt(oauthLoginCodes.expiresAt, new Date())
                ))
                .returning({ userId: oauthLoginCodes.userId });
            return consumed?.userId ?? null;
        });

        if (!userId) {
            return res.status(400).json({ success: false, message: "Invalid or expired login code" });
        }

        const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
        if (!user) {
            return res.status(400).json({ success: false, message: "Invalid login code" });
        }

        const publicUser = {
            id: user.id,
            username: user.username,
            email: user.email,
            role: user.role,
            onboardingCompleted: user.onboardingCompleted,
        };
        return res.status(200).json({
            success: true,
            ...issueAuthTokens(user),
            user: publicUser,
            onboardingCompleted: user.onboardingCompleted,
        });
    } catch (error) {
        console.error("Google login code exchange error:", error);
        return res.status(500).json({ success: false, message: "Login exchange failed" });
    }
};

export const facebookLogin = async (req: Request, res: Response) => {
    try {
        const { accessToken } = req.body;
        if (!accessToken) {
            return res.status(400).json({ success: false, message: "accessToken is required" });
        }

        const url = "https://graph.facebook.com/me?fields=id,name,email";
        const fbRes = await fetch(url, {
            headers: { Authorization: `Bearer ${String(accessToken)}` },
            signal: AbortSignal.timeout(8000),
        });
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
                    lastActiveAt: new Date(),
                }).returning();
                const created = inserted[0];
                if (!created) throw new Error("Failed to create user");
                user = created;
            }
        }

        await db.update(users).set({ lastLoginAt: new Date(), lastActiveAt: new Date() }).where(eq(users.id, user.id));
        const responseUser = {
            id: user.id,
            username: user.username,
            email: user.email,
            role: user.role,
            onboardingCompleted: user.onboardingCompleted,
        };
        const authTokens = issueAuthTokens(responseUser);

        return res.status(200).json({
            success: true,
            ...authTokens,
            user: responseUser,
            onboardingCompleted: user.onboardingCompleted,
            message: "Login successful",
        });
    } catch (error) {
        console.error("Facebook login error:", error);
        return res.status(500).json({ success: false, message: "Facebook login failed" });
    }
};
