import express from "express";
import "dotenv/config";
import * as Sentry from "@sentry/node";
import cors from "cors";
import swaggerUi from "swagger-ui-express";
import swaggerSpec from "./swagger.js";
import { sql } from "drizzle-orm";
import { db } from "./db/index.js";
import { runDatabaseMigrations } from "./db/migrate.js";
import { login, refreshAuth, signup, completeOnboarding } from "./controllers/auth.controller.js";
import { forgotPassword, verifyOtp, resetPassword } from "./controllers/auth-reset.controller.js";
import { sendSignupOtp } from "./controllers/auth-signup-otp.controller.js";
import { googleLogin, facebookLogin, googleAuthStart, googleAuthCallback, googleWebAuthStart, exchangeGoogleLoginCode } from "./controllers/auth-social.controller.js";
import {
    deleteUser,
    getAdminDashboard,
    updateUserRole,
} from "./controllers/web/admin.controller.js";
import { getDashboardStats } from "./controllers/dashboard.controller.js";
import { getStartupSync } from "./controllers/app.controller.js";
import { getHomeSummary } from "./controllers/home.controller.js";
import { getLeaderboard } from "./controllers/leaderboard.controller.js";
import {
    broadcastPushNotification,
    registerPushNotificationToken,
    unregisterPushNotificationToken,
} from "./controllers/notification.controller.js";
import { authmiddleware } from "./middleware/auth.middleware.js";
import { requireAdmin } from "./middleware/role.middleware.js";
import { ProfileRouter } from "./controllers/profile.controller.js";
import { FollowRouter } from "./controllers/follow.controller.js";
import { workoutRouter } from "./controllers/workout/workout.controller.js";
import { activityRouter } from "./controllers/activity/activity.controller.js";
import { foodRouter } from "./controllers/food/food.controller.js";
import { diaryRouter } from "./controllers/food/diary.controller.js";
import { adminFoodRouter } from "./controllers/food/admin.controller.js";
import { searchAddFoodRouter } from "./controllers/food/search-add.controller.js";
import { mealScanRouter } from "./controllers/food/meal-scan.controller.js";
import { textFoodScanRouter } from "./controllers/food/text-food-scan.controller.js";
import { usageCreditsRouter } from "./controllers/food/usage-credits.controller.js";
import { handleAdmobSsvCallback, handlePaddleWebhook, membershipCheckoutRouter, shopRouter } from "./controllers/shop/shop.controller.js";
import { validatePaddlePriceIdsOnStartup } from "./services/paddle.service.js";
import { adminProfileCustomizationRouter } from "./controllers/admin/profile-customization.controller.js";
import { adminShopBannerRouter } from "./controllers/admin/shop-banner.controller.js";
import { adminExerciseGifRouter } from "./controllers/admin/exercise-gif.controller.js";
import { activityRateLimiter, admobSsvRateLimiter, adminRateLimiter, apiRateLimiter, authRateLimiter, dashboardRateLimiter, foodDiaryRateLimiter, foodRateLimiter, foodSearchRateLimiter, foodSubmissionRateLimiter, globalRateLimiter, loginRateLimiter, mealScanRateLimiter, profileRateLimiter, readRateLimiter, sendOtpRateLimiter, shopRateLimiter, signupRateLimiter, strictWriteRateLimiter, workoutRateLimiter, writeRateLimiter } from "./middleware/rateLimiter.js";
import {
    listSafetyReports,
    SafetyRouter,
    updateSafetyReportStatus,
} from "./controllers/safety.controller.js";

import { handleRevenueCatWebhook } from './controllers/revenuecat.controller.js';
import { validateRevenueCatWebhookConfigOnStartup } from './services/revenuecat.service.js';
import { subscriptionRouter } from "./controllers/subscription.controller.js";
import { challengeRouter } from "./controllers/challenge.controller.js";
import {
    adminAccessCodeRouter,
    subscriptionAccessCodeRouter,
} from "./controllers/access-code.routes.js";
import {
    adminAppVersionRouter,
    appVersionCheckRouter,
} from "./controllers/app-version.routes.js";
import { requirePaidAccess } from "./middleware/subscription-access.middleware.js";
import { validateAccessOverrideConfigOnStartup } from "./services/free-access.utils.js";

const app = express();

const trustProxy = process.env.TRUST_PROXY?.trim();
if (trustProxy) {
    const proxyHops = Number(trustProxy);
    const trustProxySetting = trustProxy === "true"
        ? true
        : trustProxy === "false"
            ? false
            : Number.isInteger(proxyHops) && proxyHops >= 0
                ? proxyHops
                : trustProxy;

    app.set("trust proxy", trustProxySetting);
}

const configuredCorsOrigins = process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(",")
    : [process.env.FRONTEND_URL, process.env.DASHBOARD_URL];

const allowedCorsOrigins = new Set(
    configuredCorsOrigins
        .map((origin) => origin?.trim() ?? "")
        .filter(Boolean)
);

const corsOrigin: cors.CorsOptions["origin"] = allowedCorsOrigins.size > 0
    ? (origin, callback) => {
        if (!origin || allowedCorsOrigins.has(origin)) {
            callback(null, true);
            return;
        }

        callback(new Error("Not allowed by CORS"));
    }
    : "*";

app.use(cors({
    origin: corsOrigin,
    credentials: false,
}));
app.use("/docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.get("/shop/rewards/ads/ssv", admobSsvRateLimiter, handleAdmobSsvCallback);
app.get("/payments/paddle/webhook", (_req, res) => {
    res.status(200).json({
        success: true,
        message: "Paddle webhook endpoint is live. Paddle must call this URL with POST.",
    });
});
app.post("/payments/paddle/webhook", express.raw({ type: "application/json" }), handlePaddleWebhook);
app.post(
    '/payments/revenuecat/webhook',
    express.raw({ type: 'application/json', limit: '256kb' }),
    handleRevenueCatWebhook
);
app.use(globalRateLimiter);
// Meal scan accepts a base64-encoded meal photo, which exceeds the default 100kb
// JSON limit; parse its body with a larger cap before the global parser runs.
app.use("/food/meal-scan", express.json({ limit: "10mb" }));
app.use(["/profile/avatar", "/profile/banner"], express.json({ limit: "10mb" }));
app.use(["/admin/profile-frames", "/admin/shop-banners"], express.json({ limit: "10mb" }));
// An 18mb GIF is ~25mb once base64-encoded, so the cap needs headroom above
// that or the parser aborts mid-upload and the browser reports it as a
// network failure rather than a 413.
app.use("/admin/exercises", express.json({ limit: "32mb" }));
app.use(express.json());

// Authentication endpoints use both a shared auth budget and endpoint-specific limits.
app.post("/auth/signup/send-otp", authRateLimiter, sendOtpRateLimiter, sendSignupOtp);
app.post("/signup", authRateLimiter, signupRateLimiter, signup);
app.post("/login", authRateLimiter, loginRateLimiter, login);
app.post("/auth/refresh", authRateLimiter, refreshAuth);
app.post("/auth/forgot-password", authRateLimiter, sendOtpRateLimiter, forgotPassword);
app.post("/auth/verify-otp", authRateLimiter, verifyOtp);
app.post("/auth/reset-password", authRateLimiter, resetPassword);
app.post("/auth/google", authRateLimiter, googleLogin);
app.post("/auth/complete-onboarding", authmiddleware, authRateLimiter, writeRateLimiter, completeOnboarding);
// Browser-based Google sign-in (server-side OAuth code flow, used by the web dashboard)
app.get("/auth/google", authRateLimiter, googleWebAuthStart);
// Browser-based Google sign-in (server-side OAuth code flow, used by the mobile app)
app.get("/auth/google/start", authRateLimiter, googleAuthStart);
app.get("/auth/google/callback", authRateLimiter, googleAuthCallback);
app.post("/auth/google/exchange", authRateLimiter, exchangeGoogleLoginCode);
app.post("/auth/facebook", authRateLimiter, facebookLogin);

// Force-update check. Runs on every cold launch, before login exists, so it
// must stay reachable without auth or a paid entitlement.
app.use(appVersionCheckRouter);

// Subscription access must stay reachable without a paid entitlement: it is the
// endpoint the client uses to discover whether it has one, and to redeem a code.
app.use("/subscription", subscriptionRouter);
app.use("/subscription", subscriptionAccessCodeRouter);

// Hard paywall. Every prefix in HARD_PAYWALL_PROTECTED_PREFIXES is gated on the
// server-resolved entitlement (Starter or Premium; admins always pass). This
// also populates req.subscriptionAccess, which requirePremiumOrAdmin reads so
// premium-only routes stop trusting the stale users.role column.
app.use("/workouts", authmiddleware, apiRateLimiter, workoutRateLimiter, requirePaidAccess, readRateLimiter, writeRateLimiter, workoutRouter);
// GPS runs and rides. Same gate as workouts: an activity is training history,
// and the history screens that read it sit behind the paywall too.
app.use("/activities", authmiddleware, apiRateLimiter, activityRateLimiter, requirePaidAccess, readRateLimiter, writeRateLimiter, activityRouter);
app.use("/profile", authmiddleware, apiRateLimiter, profileRateLimiter, requirePaidAccess, readRateLimiter, writeRateLimiter, ProfileRouter);
app.use("/follows", authmiddleware, apiRateLimiter, profileRateLimiter, requirePaidAccess, readRateLimiter, writeRateLimiter, FollowRouter);
app.use("/safety", authmiddleware, apiRateLimiter, profileRateLimiter, requirePaidAccess, readRateLimiter, writeRateLimiter, SafetyRouter);
// Mounted before the paywalled /shop so an unsubscribed user can still reach
// the plans and open a Paddle checkout. Authenticated and rate-limited, just
// not entitlement-gated: paying is how you get past the paywall, so it cannot
// itself sit behind it. Everything else under /shop stays gated below.
app.use("/shop", authmiddleware, apiRateLimiter, shopRateLimiter, writeRateLimiter, membershipCheckoutRouter);
app.use("/shop", authmiddleware, apiRateLimiter, shopRateLimiter, requirePaidAccess, readRateLimiter, writeRateLimiter, shopRouter);
app.use("/food", authmiddleware, apiRateLimiter, foodRateLimiter);
app.get("/food/diary/search", foodSearchRateLimiter);
app.post("/food/diary/add-selected", foodDiaryRateLimiter);
app.post("/food/diary/search-add", foodSearchRateLimiter, foodDiaryRateLimiter, strictWriteRateLimiter);
app.use("/food", requirePaidAccess);
app.use("/food", readRateLimiter, writeRateLimiter, searchAddFoodRouter);
// AI meal scan: all authenticated users are capped per day by role (see meal-scan.service).
// Shared read/write limiters already ran via the "/food" mount above.
app.use("/food/meal-scan", mealScanRateLimiter);
app.use("/food", mealScanRouter);
// Text-based nutrition lookup ("1 roti wheat" -> estimated nutrition). Shares
// the read/write limiters already applied to "/food" above; the model call is
// cheap enough not to need its own daily quota like photo scanning does.
app.use("/food", textFoodScanRouter);
// Daily allowances for the three capped food-logging features, and buying one
// more use of any of them with coins. Behind the same "/food" gate and limiters
// as the features it reports on.
app.use("/food", usageCreditsRouter);
app.use("/foods", authmiddleware, apiRateLimiter);
app.use("/foods/admin", adminRateLimiter, requireAdmin, strictWriteRateLimiter, readRateLimiter, writeRateLimiter, adminFoodRouter);
app.use(["/foods/diary", "/foods/nutrition-summary", "/foods/nutrition-goal", "/foods/custom-meals"], foodDiaryRateLimiter);
app.post("/foods/add-food-data", foodSubmissionRateLimiter, strictWriteRateLimiter);
// Gated after /foods/admin so admin catalog tooling keeps its own requireAdmin gate.
app.use("/foods", foodRateLimiter, requirePaidAccess, readRateLimiter, writeRateLimiter, diaryRouter, foodRouter);

// POST because startup sync awards the daily-login XP, which writes. GET stays
// registered so already-shipped clients keep working; it is served by the same
// handler and the daily unique constraint makes the award idempotent either way.
app.post("/app/startup-sync", authmiddleware, apiRateLimiter, requirePaidAccess, writeRateLimiter, getStartupSync);
app.get("/app/startup-sync", authmiddleware, apiRateLimiter, requirePaidAccess, readRateLimiter, getStartupSync);
app.get("/home/summary", authmiddleware, apiRateLimiter, requirePaidAccess, readRateLimiter, getHomeSummary);
app.get("/leaderboard", authmiddleware, apiRateLimiter, requirePaidAccess, readRateLimiter, getLeaderboard);
// Daily and weekly challenges. The router applies its own auth, paid-access
// and rate-limit chain.
app.use("/challenges", challengeRouter);

// Push notification devices
app.post("/notifications/register", authmiddleware, apiRateLimiter, requirePaidAccess, writeRateLimiter, registerPushNotificationToken);
app.delete("/notifications/register", authmiddleware, apiRateLimiter, requirePaidAccess, writeRateLimiter, unregisterPushNotificationToken);

// Web
app.get("/dashboard/stats", authmiddleware, apiRateLimiter, dashboardRateLimiter, requirePaidAccess, readRateLimiter, getDashboardStats);
app.get("/admin/dashboard", authmiddleware, requireAdmin, apiRateLimiter, adminRateLimiter, readRateLimiter, getAdminDashboard);
app.post("/admin/notifications/broadcast", authmiddleware, requireAdmin, apiRateLimiter, adminRateLimiter, strictWriteRateLimiter, broadcastPushNotification);
app.patch("/admin/users/:id/role", authmiddleware, requireAdmin, apiRateLimiter, adminRateLimiter, strictWriteRateLimiter, updateUserRole);
app.delete("/admin/users/:id", authmiddleware, requireAdmin, apiRateLimiter, adminRateLimiter, strictWriteRateLimiter, deleteUser);
app.get("/admin/safety/reports", authmiddleware, requireAdmin, apiRateLimiter, adminRateLimiter, readRateLimiter, listSafetyReports);
app.patch("/admin/safety/reports/:id", authmiddleware, requireAdmin, apiRateLimiter, adminRateLimiter, strictWriteRateLimiter, updateSafetyReportStatus);
app.use("/admin", authmiddleware, requireAdmin, apiRateLimiter, adminRateLimiter, strictWriteRateLimiter, readRateLimiter, writeRateLimiter, adminProfileCustomizationRouter);
app.use("/admin", authmiddleware, requireAdmin, apiRateLimiter, adminRateLimiter, strictWriteRateLimiter, readRateLimiter, writeRateLimiter, adminShopBannerRouter);
app.use("/admin", authmiddleware, requireAdmin, apiRateLimiter, adminRateLimiter, strictWriteRateLimiter, readRateLimiter, writeRateLimiter, adminExerciseGifRouter);
// Access-code administration applies its own authmiddleware + requireAdmin chain.
app.use("/admin", adminAccessCodeRouter);
// Force-update config administration applies its own authmiddleware +
// requireAdmin chain.
app.use("/admin", adminAppVersionRouter);

app.get("/health", async (_req, res) => {
    try {
        await db.execute(sql`select 1`);

        res.status(200).json({
            success: true,
            status: "ok",
            database: "ok",
            uptimeSeconds: Math.round(process.uptime()),
            timestamp: new Date().toISOString(),
        });
    } catch (error) {
        res.status(503).json({
            success: false,
            status: "degraded",
            database: "unavailable",
            uptimeSeconds: Math.round(process.uptime()),
            timestamp: new Date().toISOString(),
        });
    }
});

app.get("/", (req, res) => {
    res.send("Server is Running");
});

// Sentry Express error handler Ã¢â‚¬â€ must be registered AFTER all routes.
// Captures unhandled errors thrown in route handlers (5xx by default).
Sentry.setupExpressErrorHandler(app);

// Body-parser failures reach here. Express' default handler answers with an
// HTML error page, which clients surface as an unhelpful generic failure;
// answer in the JSON shape every endpoint already uses.
app.use((
    error: (Error & { type?: string; status?: number; statusCode?: number }) | undefined,
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction
) => {
    if (!error || res.headersSent) {
        return next(error);
    }

    if (error.type === "entity.too.large") {
        return res.status(413).json({
            success: false,
            message: "File is too large for this endpoint.",
        });
    }

    if (error.type === "entity.parse.failed") {
        return res.status(400).json({
            success: false,
            message: "Malformed request body.",
        });
    }

    const status = error.status ?? error.statusCode ?? 500;
    return res.status(status).json({
        success: false,
        message: status >= 500 ? "Something went wrong" : error.message,
    });
});

const startServer = async () => {
    await runDatabaseMigrations();
    validateRevenueCatWebhookConfigOnStartup();
    // Access-override config is read on every access resolution. Fail fast at
    // boot instead of turning every paywalled request into a 503.
    validateAccessOverrideConfigOnStartup();
    await validatePaddlePriceIdsOnStartup();
    app.listen(process.env.PORT || 5000, () => {});
};

void startServer().catch((error) => {
    console.error("Server startup validation failed", error);
    process.exitCode = 1;
});
